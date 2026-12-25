"""
Clients d'une compagnie, pour le service client (SAV), le Manager et l'Administrateur.

Lecture seule. Une compagnie ne voit que les clients qui ont réservé chez elle,
et seulement leurs réservations chez elle (jamais celles faites ailleurs).
Droit requis : client.read.
"""
from django.db.models import Count, Max, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ProfilClient
from apps.reservation_billets.models import Reservation

from .models import TicketSAV

TAILLE_PAGE = 25


def _compagnie_lecture_clients(request):
    user = request.user
    company = getattr(user, 'company', None)
    if company is not None and user.has_permission('client.read'):
        return company
    return None


def _refus():
    return Response(
        {'message': 'Droit « voir les clients » requis.'},
        status=status.HTTP_403_FORBIDDEN,
    )


def _nom_client(profil):
    u = profil.utilisateur
    return u.get_full_name() or u.username


class ClientsCompagnieView(APIView):
    """
    GET /api/sav/clients/?search=&page=
    Clients ayant au moins une réservation dans la compagnie.
    Recherche : nom, prénom, e-mail, téléphone ou numéro de billet.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _compagnie_lecture_clients(request)
        if company is None:
            return _refus()

        chez_nous = Q(reservations__trajet__company=company)
        clients = (
            ProfilClient.objects.filter(chez_nous)
            .select_related('utilisateur')
            .annotate(
                nb_reservations=Count('reservations', filter=chez_nous, distinct=True),
                derniere_reservation=Max('reservations__cree_le', filter=chez_nous),
            )
            .order_by('-derniere_reservation')
        )

        recherche = (request.query_params.get('search') or '').strip()
        if recherche:
            clients = clients.filter(
                Q(utilisateur__first_name__icontains=recherche)
                | Q(utilisateur__last_name__icontains=recherche)
                | Q(utilisateur__email__icontains=recherche)
                | Q(telephone__icontains=recherche)
                | Q(reservations__billet__numero_billet__iexact=recherche, reservations__trajet__company=company)
            ).distinct()

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except ValueError:
            page = 1
        total = clients.count()
        debut = (page - 1) * TAILLE_PAGE

        return Response({
            'count': total,
            'results': [
                {
                    'id': c.id,
                    'nom': _nom_client(c),
                    'email': c.utilisateur.email,
                    'telephone': c.telephone,
                    'nb_reservations': c.nb_reservations,
                    'derniere_reservation': c.derniere_reservation,
                }
                for c in clients[debut:debut + TAILLE_PAGE]
            ],
        })


class ClientDetailView(APIView):
    """
    GET /api/sav/clients/<id>/
    Fiche d'un client : ses réservations chez la compagnie (avec le billet,
    le départ, le bus, le siège, le paiement) et ses réclamations.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, client_id):
        company = _compagnie_lecture_clients(request)
        if company is None:
            return _refus()

        # 404 si la personne n'a jamais réservé dans cette compagnie
        client = get_object_or_404(
            ProfilClient.objects.select_related('utilisateur')
            .filter(reservations__trajet__company=company).distinct(),
            id=client_id,
        )

        reservations = (
            Reservation.objects.filter(profil_client=client, trajet__company=company)
            .select_related(
                'trajet__ligne', 'trajet__bus', 'billet__siege',
                'billet__arret_depart', 'billet__arret_arrivee',
            )
            .order_by('-cree_le')
        )

        lignes = []
        for r in reservations:
            billet = getattr(r, 'billet', None)
            t = r.trajet
            lignes.append({
                'id': r.id,
                'reservee_le': r.cree_le,
                'statut': r.statut,
                'statut_label': r.get_statut_display(),
                'montant': r.montant_total,
                'depart': {
                    'id': t.id,
                    'depart_prevu': t.depart_prevu,
                    'statut_label': t.get_statut_display(),
                    'ligne': f'{t.ligne.code} — {t.ligne.nom}',
                    'bus': t.bus.immatriculation,
                },
                'billet': None if billet is None else {
                    'numero': billet.numero_billet,
                    'etat': billet.get_statut_billet_display(),
                    'paiement': billet.get_statut_paiement_display(),
                    'moyen_paiement': billet.get_mode_paiement_display(),
                    'siege': billet.siege.numero if billet.siege else None,
                    'de': billet.arret_depart.ville if billet.arret_depart else None,
                    'a': billet.arret_arrivee.ville if billet.arret_arrivee else None,
                    'embarque_le': billet.scanne_le,
                    'source': billet.get_source_display(),
                },
            })

        reclamations = TicketSAV.objects.filter(company=company, profil_client=client).order_by('-cree_le')

        return Response({
            'id': client.id,
            'nom': _nom_client(client),
            'email': client.utilisateur.email,
            'telephone': client.telephone,
            'inscrit_le': client.utilisateur.date_joined,
            'resume': {
                'reservations': len(lignes),
                'confirmees': sum(1 for l in lignes if l['statut'] == Reservation.Statut.CONFIRMEE),
                'annulees': sum(1 for l in lignes if l['statut'] == Reservation.Statut.ANNULEE),
                'montant_total': sum(l['montant'] for l in lignes if l['statut'] == Reservation.Statut.CONFIRMEE),
            },
            'reservations': lignes,
            'reclamations': [
                {
                    'id': t.id,
                    'sujet': t.sujet,
                    'statut': t.get_statut_display(),
                    'cree_le': t.cree_le,
                }
                for t in reclamations
            ],
        })
