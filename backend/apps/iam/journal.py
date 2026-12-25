"""
Journaux du Super Admin : connexions et activité.

1. Journal des connexions (ConnexionLog)
   journaliser_connexion / journaliser_echec / journaliser_deconnexion sont
   appelées par les vues de login et de logout (dashboard et application).

2. Journal d'activité (AuditLog)
   Les actions métier (bus, lignes, horaires, trajets, tarifs, billets,
   incidents, rapports, réclamations SAV) sont enregistrées automatiquement
   grâce aux signaux Django : à chaque création, modification ou suppression
   d'un de ces objets, Django appelle les fonctions ci-dessous. Aucune vue
   n'a besoin d'être modifiée, y compris celles ajoutées plus tard.

   Pour savoir QUI a fait l'action, RequeteCouranteMiddleware garde la
   requête en cours. Sans requête authentifiée (commandes de seed, shell,
   migrations), rien n'est journalisé.

   Les modèles IAM (utilisateurs, rôles, compagnies, gares) ne sont pas
   suivis ici : leurs vues écrivent déjà elles-mêmes dans AuditLog.
"""
import contextvars
import logging

from django.apps import apps
from django.contrib.auth import get_user_model
from django.db.models.fields.files import FieldFile
from django.db.models.signals import post_delete, post_save, pre_save

logger = logging.getLogger(__name__)

_requete_courante = contextvars.ContextVar('requete_courante', default=None)


# ---------------------------------------------------------------------------
# Requête courante
# ---------------------------------------------------------------------------

class RequeteCouranteMiddleware:
    """Garde la requête HTTP en cours pour que les signaux connaissent l'auteur."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        jeton = _requete_courante.set(request)
        try:
            return self.get_response(request)
        finally:
            _requete_courante.reset(jeton)


def adresse_ip(request):
    """IP du client (gère un éventuel proxy qui pose X-Forwarded-For)."""
    if request is None:
        return None
    transmis = request.META.get('HTTP_X_FORWARDED_FOR')
    if transmis:
        return transmis.split(',')[0].strip() or None
    return request.META.get('REMOTE_ADDR') or None


def _user_agent(request):
    if request is None:
        return ''
    return (request.META.get('HTTP_USER_AGENT') or '')[:500]


# ---------------------------------------------------------------------------
# 1. Journal des connexions
# ---------------------------------------------------------------------------

def _trouver_compte(identifiant):
    """Retrouve un compte par e-mail ou par nom d'utilisateur (comme le login)."""
    User = get_user_model()
    identifiant = (identifiant or '').strip()
    if not identifiant:
        return None
    champ = 'email__iexact' if '@' in identifiant else 'username__iexact'
    return User.objects.filter(**{champ: identifiant}).select_related('company').first()


def motif_echec(identifiant, mot_de_passe):
    """
    Raison d'un échec de connexion. Django ne la donne pas (il refuse un
    compte désactivé comme un mauvais mot de passe), on la recalcule ici.
    """
    compte = _trouver_compte(identifiant)
    if compte is None:
        return 'compte_inconnu', None
    if not compte.check_password(mot_de_passe or ''):
        return 'mot_de_passe', compte
    if not compte.is_active:
        return 'compte_desactive', compte
    # Identifiants corrects mais refus pour une autre raison : on reste prudent.
    return 'mot_de_passe', compte


def _enregistrer(**champs):
    from .models import ConnexionLog
    try:
        ConnexionLog.objects.create(**champs)
    except Exception:  # le journal ne doit jamais bloquer une connexion
        logger.exception("Impossible d'écrire dans le journal des connexions")


def journaliser_connexion(request, user, source):
    _enregistrer(
        user=user,
        company=user.company,
        identifiant=user.email or user.username,
        evenement='connexion',
        source=source,
        ip_address=adresse_ip(request),
        user_agent=_user_agent(request),
    )


def journaliser_echec(request, identifiant, mot_de_passe, source):
    motif, compte = motif_echec(identifiant, mot_de_passe)
    _enregistrer(
        user=compte,
        company=compte.company if compte else None,
        identifiant=(identifiant or '')[:255],
        evenement='echec',
        motif_echec=motif,
        source=source,
        ip_address=adresse_ip(request),
        user_agent=_user_agent(request),
    )


def journaliser_deconnexion(request, user, source):
    _enregistrer(
        user=user,
        company=user.company,
        identifiant=user.email or user.username,
        evenement='deconnexion',
        source=source,
        ip_address=adresse_ip(request),
        user_agent=_user_agent(request),
    )


# ---------------------------------------------------------------------------
# 2. Journal d'activité (signaux)
# ---------------------------------------------------------------------------

# Modèle suivi -> libellé affiché dans le journal
MODELES_SUIVIS = {
    'transport.Bus': 'Bus',
    'transport.Ligne': 'Ligne',
    'transport.HoraireLigne': 'Horaire',
    'transport.Trajet': 'Trajet',
    'transport.Tarif': 'Tarif',
    'reservation_billets.Billet': 'Billet',
    'reservation_billets.Incident': 'Incident',
    'reservation_billets.RapportTrajet': 'Rapport de trajet',
    'sav_aavis.TicketSAV': 'Réclamation SAV',
}

# Champs techniques qui changent tout seuls : ignorés dans les différences.
CHAMPS_IGNORES = {'created_at', 'updated_at', 'date_creation', 'date_modification'}


def _auteur():
    """(requête, utilisateur) si l'action vient d'un utilisateur connecté, sinon (None, None)."""
    request = _requete_courante.get()
    user = getattr(request, 'user', None) if request is not None else None
    if user is None or not getattr(user, 'is_authenticated', False):
        return None, None
    return request, user


def _valeurs(instance):
    """Valeurs des champs simples d'un objet, prêtes à être stockées en JSON."""
    valeurs = {}
    for champ in instance._meta.concrete_fields:
        if champ.name in CHAMPS_IGNORES:
            continue
        valeur = getattr(instance, champ.attname)
        if isinstance(valeur, FieldFile):
            valeur = valeur.name or None
        valeurs[champ.attname] = valeur
    return valeurs


def _compagnie_id(instance, user):
    if getattr(instance, 'company_id', None):
        return instance.company_id
    trajet = getattr(instance, 'trajet', None)
    if trajet is not None and getattr(trajet, 'company_id', None):
        return trajet.company_id
    return getattr(user, 'company_id', None)


def _ecrire(instance, action, user, request, anciennes=None, nouvelles=None, description=''):
    from .models import AuditLog
    try:
        AuditLog.objects.create(
            user=user,
            company_id=_compagnie_id(instance, user),
            action=action,
            resource_type=MODELES_SUIVIS[instance._meta.label],
            resource_id=str(instance.pk),
            resource_name=str(instance)[:255],
            old_values=anciennes,
            new_values=nouvelles,
            description=description,
            ip_address=adresse_ip(request),
        )
    except Exception:  # le journal ne doit jamais bloquer une action métier
        logger.exception("Impossible d'écrire dans le journal d'activité")


def _avant_enregistrement(sender, instance, raw=False, **kwargs):
    """Mémorise l'état en base avant une modification, pour calculer la différence."""
    if raw or instance.pk is None or _auteur()[1] is None:
        return
    ancien = sender._default_manager.filter(pk=instance.pk).first()
    instance._journal_avant = _valeurs(ancien) if ancien is not None else None


def _apres_enregistrement(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    request, user = _auteur()
    if user is None:
        return
    libelle = MODELES_SUIVIS[instance._meta.label]

    if created:
        # Les départs générés automatiquement depuis un horaire ne sont pas
        # journalisés un par un : seule la création de l'horaire compte.
        if instance._meta.label == 'transport.Trajet' and getattr(instance, 'horaire_id', None):
            return
        _ecrire(instance, 'create', user, request, nouvelles=_valeurs(instance),
                description=f'{libelle} créé(e) : {instance}')
        return

    avant = getattr(instance, '_journal_avant', None) or {}
    apres = _valeurs(instance)
    anciennes = {k: avant.get(k) for k in apres if avant.get(k) != apres[k]}
    if not anciennes:
        return  # enregistrement sans changement réel
    nouvelles = {k: apres[k] for k in anciennes}
    _ecrire(instance, 'update', user, request, anciennes=anciennes, nouvelles=nouvelles,
            description=f'{libelle} modifié(e) : {instance} ({", ".join(anciennes)})')


def _apres_suppression(sender, instance, **kwargs):
    request, user = _auteur()
    if user is None:
        return
    libelle = MODELES_SUIVIS[instance._meta.label]
    _ecrire(instance, 'delete', user, request, anciennes=_valeurs(instance),
            description=f'{libelle} supprimé(e) : {instance}')


def brancher_signaux():
    """Appelée au démarrage (IamConfig.ready)."""
    for label in MODELES_SUIVIS:
        modele = apps.get_model(label)
        uid = f'journal_{label}'
        pre_save.connect(_avant_enregistrement, sender=modele, dispatch_uid=f'{uid}_pre')
        post_save.connect(_apres_enregistrement, sender=modele, dispatch_uid=f'{uid}_post')
        post_delete.connect(_apres_suppression, sender=modele, dispatch_uid=f'{uid}_del')
