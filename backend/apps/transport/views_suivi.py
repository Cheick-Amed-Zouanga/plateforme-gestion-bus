"""
Suivi des bus : les départs d'une journée avec leur position connue.

Lecture seule, droit trajet.read (SAV, Manager, Chef de gare...).
Position : dernière position GPS si le téléphone du contrôleur en envoie,
sinon dernière escale signalée par le contrôleur (position approximative).
"""
from datetime import timedelta

from django.db.models import Count, Prefetch, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.suivis_temps_reel.models import EscalePassee, PositionTrajet

from .models import Trajet
from .views import _ops_acces_refuse, get_company_for_ops

# Un départ « planifié » non parti après ce délai est signalé en retard.
TOLERANCE_RETARD = timedelta(minutes=10)


def _nom_controleur(trajet):
    if trajet.controleur is None:
        return None
    u = trajet.controleur.utilisateur
    return u.get_full_name() or u.username


class SuiviBusView(APIView):
    """GET /api/transport/suivi-bus/?date=AAAA-MM-JJ (aujourd'hui par défaut)."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = get_company_for_ops(request, 'trajet.read')
        if not company:
            return _ops_acces_refuse('trajet.read')

        maintenant = timezone.now()
        jour = parse_date(request.query_params.get('date') or '') or timezone.localdate()

        trajets = (
            Trajet.objects.filter(company=company, depart_prevu__date=jour)
            .select_related('ligne', 'bus', 'controleur__utilisateur')
            .annotate(
                nb_arrets=Count('ligne__arrets', distinct=True),
                passagers=Count('billets', filter=~Q(billets__statut_billet='ANNULE'), distinct=True),
                embarques=Count('billets', filter=Q(billets__scanne_le__isnull=False), distinct=True),
            )
            .prefetch_related(
                Prefetch('escales_passees', queryset=EscalePassee.objects.select_related('arret').order_by('-passee_le')),
                Prefetch('ligne__arrets'),
            )
            .order_by('depart_prevu')
        )

        # Dernière position GPS de chaque départ, en une seule requête
        positions = {}
        for p in PositionTrajet.objects.filter(trajet__in=trajets).order_by('trajet_id', '-enregistre_le'):
            positions.setdefault(p.trajet_id, p)

        resultats = []
        for t in trajets:
            escales = list(t.escales_passees.all())
            derniere = escales[0] if escales else None
            arrets = sorted(t.ligne.arrets.all(), key=lambda a: a.ordre)
            prochaine = None
            if t.statut == Trajet.Statut.EN_COURS:
                apres = [a for a in arrets if derniere is None or a.ordre > derniere.arret.ordre]
                prochaine = apres[0].ville if apres else None

            en_retard = (
                (t.statut == Trajet.Statut.PLANIFIE and maintenant > t.depart_prevu + TOLERANCE_RETARD)
                or (t.statut == Trajet.Statut.EN_COURS and t.arrivee_prevue is not None
                    and maintenant > t.arrivee_prevue + TOLERANCE_RETARD)
            )
            gps = positions.get(t.id)

            resultats.append({
                'id': t.id,
                'depart_prevu': t.depart_prevu,
                'arrivee_prevue': t.arrivee_prevue,
                'statut': t.statut,
                'statut_label': t.get_statut_display(),
                'en_retard': en_retard,
                'ligne': {'code': t.ligne.code, 'nom': t.ligne.nom},
                'trajet': f'{arrets[0].ville} → {arrets[-1].ville}' if arrets else t.ligne.nom,
                'bus': {
                    'immatriculation': t.bus.immatriculation,
                    'type': t.bus.get_type_bus_display(),
                    'capacite': t.bus.capacite,
                },
                'controleur': _nom_controleur(t),
                'passagers': t.passagers,
                'embarques': t.embarques,
                'arrets_total': t.nb_arrets,
                'escales_passees': len(escales),
                'derniere_escale': None if derniere is None else {
                    'ville': derniere.arret.ville,
                    'passee_le': derniere.passee_le,
                    'latitude': derniere.arret.latitude,
                    'longitude': derniere.arret.longitude,
                },
                'prochaine_escale': prochaine,
                # Tracé de la ligne pour la carte
                'arrets': [
                    {
                        'ville': a.ville,
                        'latitude': a.latitude,
                        'longitude': a.longitude,
                        'passee': any(e.arret_id == a.id for e in escales),
                    }
                    for a in arrets
                ],
                'position_gps': None if gps is None else {
                    'latitude': float(gps.latitude),
                    'longitude': float(gps.longitude),
                    'vitesse_kmh': float(gps.vitesse_kmh) if gps.vitesse_kmh is not None else None,
                    'enregistree_le': gps.enregistre_le,
                },
            })

        return Response({'date': jour, 'departs': resultats})
