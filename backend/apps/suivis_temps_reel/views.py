"""
Suivi GPS en direct : le téléphone du contrôleur envoie la position du bus.

POST /api/suivi/positions/  {trajet_id, latitude, longitude, vitesse_kmh?}
Seul le contrôleur assigné au départ peut envoyer, et seulement tant que le
départ n'est ni terminé ni annulé. Les positions sont lues par
/api/transport/suivi-bus/ (page « Suivi des bus »).
"""
from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import ProfilEmploye
from apps.transport.models import Trajet

from .models import PositionTrajet

# Ignore les envois trop rapprochés (téléphone qui envoie en rafale).
INTERVALLE_MINIMUM = timedelta(seconds=10)


def _nombre(valeur, minimum, maximum):
    try:
        n = float(valeur)
    except (TypeError, ValueError):
        return None
    return n if minimum <= n <= maximum else None


class PositionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            profil = request.user.profil_employe
        except ProfilEmploye.DoesNotExist:
            profil = None
        if profil is None or profil.role != ProfilEmploye.Role.CONTROLEUR:
            return Response({'message': 'Réservé au contrôleur du bus.'}, status=status.HTTP_403_FORBIDDEN)

        trajet = Trajet.objects.filter(pk=request.data.get('trajet_id'), controleur=profil).first()
        if trajet is None:
            return Response({'message': "Vous n'êtes pas le contrôleur de ce départ."}, status=status.HTTP_403_FORBIDDEN)
        if trajet.statut in (Trajet.Statut.TERMINE, Trajet.Statut.ANNULE):
            return Response({'message': 'Ce départ est terminé : la position n’est plus partagée.'},
                            status=status.HTTP_409_CONFLICT)

        latitude = _nombre(request.data.get('latitude'), -90, 90)
        longitude = _nombre(request.data.get('longitude'), -180, 180)
        if latitude is None or longitude is None:
            return Response({'message': 'Position invalide.'}, status=status.HTTP_400_BAD_REQUEST)
        vitesse = _nombre(request.data.get('vitesse_kmh'), 0, 250)

        maintenant = timezone.now()
        derniere = trajet.positions.order_by('-enregistre_le').first()
        if derniere and maintenant - derniere.enregistre_le < INTERVALLE_MINIMUM:
            return Response({'message': 'Position déjà reçue il y a quelques secondes.'}, status=status.HTTP_200_OK)

        PositionTrajet.objects.create(
            trajet=trajet,
            latitude=round(latitude, 6),
            longitude=round(longitude, 6),
            vitesse_kmh=round(vitesse, 2) if vitesse is not None else None,
            enregistre_le=maintenant,
        )
        return Response({'message': 'Position enregistrée.'}, status=status.HTTP_201_CREATED)
