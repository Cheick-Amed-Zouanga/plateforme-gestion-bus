"""
Messagerie interne entre employés d'une même compagnie.

Règle (une seule fonction à changer pour l'élargir : peut_echanger) :
le SAV écrit à un administrateur, un manager ou un réceptionniste de sa
compagnie, et ceux-ci peuvent écrire au SAV. Jamais d'une compagnie à l'autre.
Droit requis pour utiliser la messagerie : messagerie.read.

Les nouveaux messages sont récupérés par le navigateur toutes les quelques
secondes (paramètre ?apres= pour ne recevoir que les nouveaux).
"""
from django.contrib.auth import get_user_model
from django.db.models import Count, F, OuterRef, Q, Subquery
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ProfilClient

from .models import Conversation, MessageInterne, ParticipantConversation, TicketSAV

ROLES_SAV = {'SAV'}
ROLES_INTERLOCUTEURS = {'Administrateur', 'Manager', 'Réceptionniste'}
ORDRE_ROLES = ['Administrateur', 'Manager', 'Chef de gare', 'SAV', 'Réceptionniste', 'Comptable', 'Contrôleur']
LONGUEUR_MAX = 4000


# ---------------------------------------------------------------------------
# Règles
# ---------------------------------------------------------------------------

def roles_de(user):
    noms = set(user.roles.filter(is_active=True).values_list('name', flat=True))
    if user.is_staff and user.company_id:  # chef de compagnie (ancien système)
        noms.add('Administrateur')
    return noms


def libelle_role(user):
    noms = roles_de(user)
    for nom in ORDRE_ROLES:
        if nom in noms:
            return nom
    return next(iter(noms), 'Employé')


def peut_echanger(a, b):
    """a et b peuvent-ils s'écrire ?"""
    if a.pk == b.pk or not a.company_id or a.company_id != b.company_id or not b.is_active:
        return False
    ra, rb = roles_de(a), roles_de(b)
    return bool((ra & ROLES_SAV and rb & ROLES_INTERLOCUTEURS) or (ra & ROLES_INTERLOCUTEURS and rb & ROLES_SAV))


def _acces(request):
    user = request.user
    return user.company_id is not None and user.has_permission('messagerie.read')


def _refus(message='Messagerie interne non disponible pour votre compte.'):
    return Response({'message': message}, status=status.HTTP_403_FORBIDDEN)


def _nom(user):
    if user is None:
        return 'Ancien employé'
    return user.get_full_name() or user.username


# ---------------------------------------------------------------------------
# Mise en forme
# ---------------------------------------------------------------------------

def _mes_conversations(user):
    mon_lu = ParticipantConversation.objects.filter(conversation=OuterRef('pk'), user=user).values('lu_jusqua')[:1]
    dernier = MessageInterne.objects.filter(conversation=OuterRef('pk')).order_by('-envoye_le')
    return (
        Conversation.objects.filter(company_id=user.company_id, participants__user=user)
        .annotate(mon_lu=Subquery(mon_lu))
        .annotate(
            non_lus=Count(
                'messages',
                filter=~Q(messages__auteur=user) & (Q(mon_lu__isnull=True) | Q(messages__envoye_le__gt=F('mon_lu'))),
                distinct=True,
            ),
            dernier_texte=Subquery(dernier.values('texte')[:1]),
        )
        .select_related('client__utilisateur', 'reclamation')
        .prefetch_related('participants__user__roles')
    )


def _conversation(c, moi):
    return {
        'id': c.id,
        'sujet': c.sujet,
        'interlocuteurs': [
            {'id': p.user_id, 'nom': _nom(p.user), 'role': libelle_role(p.user)}
            for p in c.participants.all() if p.user_id != moi.pk
        ],
        'dernier_message': (getattr(c, 'dernier_texte', None) or '')[:120],
        'dernier_message_le': c.dernier_message_le,
        'non_lus': getattr(c, 'non_lus', 0),
        'dossier': {
            'client_id': c.client_id,
            'client_nom': _nom(c.client.utilisateur) if c.client else None,
            'numero_billet': c.numero_billet or None,
            'reclamation_id': c.reclamation_id,
            'reclamation_sujet': c.reclamation.sujet if c.reclamation else None,
        },
    }


def _message(m, moi):
    return {
        'id': m.id,
        'texte': m.texte,
        'envoye_le': m.envoye_le,
        'auteur': _nom(m.auteur),
        'de_moi': m.auteur_id == moi.pk,
    }


# ---------------------------------------------------------------------------
# Vues
# ---------------------------------------------------------------------------

class ContactsView(APIView):
    """GET : les collègues à qui je peux écrire."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _acces(request):
            return _refus()
        moi = request.user
        collegues = (
            get_user_model().objects.filter(company_id=moi.company_id, is_active=True)
            .exclude(pk=moi.pk).prefetch_related('roles').order_by('first_name', 'last_name')
        )
        return Response([
            {'id': u.id, 'nom': _nom(u), 'role': libelle_role(u)}
            for u in collegues if peut_echanger(moi, u)
        ])


class ConversationsView(APIView):
    """GET : mes conversations. POST : en ouvrir une avec un premier message."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _acces(request):
            return _refus()
        return Response([_conversation(c, request.user) for c in _mes_conversations(request.user)])

    def post(self, request):
        if not _acces(request):
            return _refus()
        moi = request.user
        sujet = (request.data.get('sujet') or '').strip()[:200]
        texte = (request.data.get('texte') or '').strip()[:LONGUEUR_MAX]
        if not sujet or not texte:
            return Response({'message': 'Le sujet et le message sont obligatoires.'}, status=status.HTTP_400_BAD_REQUEST)

        destinataire = get_user_model().objects.filter(pk=request.data.get('destinataire_id')).first()
        if destinataire is None or not peut_echanger(moi, destinataire):
            return _refus("Vous ne pouvez pas écrire à cette personne.")

        client = None
        if request.data.get('client_id'):
            client = ProfilClient.objects.filter(
                pk=request.data['client_id'], reservations__trajet__company_id=moi.company_id,
            ).first()
        reclamation = None
        if request.data.get('reclamation_id'):
            reclamation = TicketSAV.objects.filter(pk=request.data['reclamation_id'], company_id=moi.company_id).first()

        maintenant = timezone.now()
        conversation = Conversation.objects.create(
            company_id=moi.company_id, sujet=sujet, cree_par=moi, dernier_message_le=maintenant,
            client=client, reclamation=reclamation,
            numero_billet=(request.data.get('numero_billet') or '').strip()[:30],
        )
        ParticipantConversation.objects.create(conversation=conversation, user=moi, lu_jusqua=maintenant)
        ParticipantConversation.objects.create(conversation=conversation, user=destinataire)
        MessageInterne.objects.create(conversation=conversation, auteur=moi, texte=texte, envoye_le=maintenant)

        c = _mes_conversations(moi).get(pk=conversation.pk)
        return Response(_conversation(c, moi), status=status.HTTP_201_CREATED)


class MessagesView(APIView):
    """
    GET  : messages d'une conversation (?apres=<date> pour les seuls nouveaux),
           et les marque comme lus.
    POST : envoyer un message {texte}.
    """
    permission_classes = [IsAuthenticated]

    def _participation(self, request, conversation_id):
        if not _acces(request):
            return None
        return (
            ParticipantConversation.objects.select_related('conversation')
            .filter(conversation_id=conversation_id, user=request.user,
                    conversation__company_id=request.user.company_id)
            .first()
        )

    def get(self, request, conversation_id):
        participation = self._participation(request, conversation_id)
        if participation is None:
            return _refus('Conversation introuvable.')
        messages = participation.conversation.messages.select_related('auteur')
        apres = parse_datetime(request.query_params.get('apres') or '')
        if apres:
            messages = messages.filter(envoye_le__gt=apres)
        participation.lu_jusqua = timezone.now()
        participation.save(update_fields=['lu_jusqua'])
        return Response([_message(m, request.user) for m in messages])

    def post(self, request, conversation_id):
        participation = self._participation(request, conversation_id)
        if participation is None:
            return _refus('Conversation introuvable.')
        texte = (request.data.get('texte') or '').strip()[:LONGUEUR_MAX]
        if not texte:
            return Response({'message': 'Le message est vide.'}, status=status.HTTP_400_BAD_REQUEST)
        maintenant = timezone.now()
        message = MessageInterne.objects.create(
            conversation=participation.conversation, auteur=request.user, texte=texte, envoye_le=maintenant,
        )
        Conversation.objects.filter(pk=participation.conversation_id).update(dernier_message_le=maintenant)
        participation.lu_jusqua = maintenant
        participation.save(update_fields=['lu_jusqua'])
        return Response(_message(message, request.user), status=status.HTTP_201_CREATED)


class NonLusView(APIView):
    """GET : nombre total de messages non lus (pour la cloche de la barre du haut)."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _acces(request):
            return Response({'non_lus': 0})
        total = sum(c.non_lus for c in _mes_conversations(request.user))
        return Response({'non_lus': total})
