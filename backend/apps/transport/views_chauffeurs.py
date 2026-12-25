"""Fiches chauffeurs d'une compagnie (droits : mêmes que les bus).

GET/POST          /api/transport/chauffeurs/
GET/PATCH/DELETE  /api/transport/chauffeurs/<id>/
La photo s'envoie en multipart (champ « photo ») ; « supprimer_photo=1 » la retire.
"""
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.sav_aavis.notes import notes_chauffeurs
from .models import Chauffeur, Trajet
from .views import _bus_acces_refuse, get_company_for_bus

TAILLE_MAX_PHOTO = 3 * 1024 * 1024  # 3 Mo


class ChauffeurSerializer(serializers.ModelSerializer):
    photo = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = Chauffeur
        fields = ['id', 'prenom', 'nom', 'photo', 'telephone', 'annees_experience', 'actif']

    def validate_photo(self, value):
        if value and value.size > TAILLE_MAX_PHOTO:
            raise serializers.ValidationError('La photo ne doit pas dépasser 3 Mo.')
        return value


def _donnees(chauffeurs, request):
    notes = notes_chauffeurs([c.id for c in chauffeurs])
    sortie = []
    for c in chauffeurs:
        d = ChauffeurSerializer(c, context={'request': request}).data
        n = notes.get(c.id) or {'moyenne': None, 'nombre': 0}
        d['note'] = n['moyenne']
        d['nb_avis'] = n['nombre']
        d['bus'] = [b.immatriculation for b in c.bus_habituels.all()]
        sortie.append(d)
    return sortie


class ChauffeurListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        compagnie = get_company_for_bus(request, 'bus.read')
        if not compagnie:
            return _bus_acces_refuse('bus.read')
        chauffeurs = list(Chauffeur.objects.filter(company=compagnie).prefetch_related('bus_habituels'))
        return Response(_donnees(chauffeurs, request))

    def post(self, request):
        compagnie = get_company_for_bus(request, 'bus.create')
        if not compagnie:
            return _bus_acces_refuse('bus.create')
        ser = ChauffeurSerializer(data=request.data)
        if not ser.is_valid():
            return Response(ser.errors, status=status.HTTP_400_BAD_REQUEST)
        chauffeur = ser.save(company=compagnie)
        return Response(
            {'message': f'Chauffeur {chauffeur.nom_complet} ajouté.', 'id': chauffeur.id},
            status=status.HTTP_201_CREATED,
        )


class ChauffeurDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get(self, request, chauffeur_id, permission):
        compagnie = get_company_for_bus(request, permission)
        if not compagnie:
            return None, _bus_acces_refuse(permission)
        try:
            return Chauffeur.objects.get(id=chauffeur_id, company=compagnie), None
        except Chauffeur.DoesNotExist:
            return None, Response({'message': 'Chauffeur introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    def get(self, request, chauffeur_id):
        chauffeur, err = self._get(request, chauffeur_id, 'bus.read')
        if err:
            return err
        return Response(_donnees([chauffeur], request)[0])

    def patch(self, request, chauffeur_id):
        chauffeur, err = self._get(request, chauffeur_id, 'bus.update')
        if err:
            return err
        ser = ChauffeurSerializer(chauffeur, data=request.data, partial=True)
        if not ser.is_valid():
            return Response(ser.errors, status=status.HTTP_400_BAD_REQUEST)
        ser.save()
        if str(request.data.get('supprimer_photo', '')).lower() in ('1', 'true') and chauffeur.photo:
            chauffeur.photo.delete(save=True)
        return Response({'message': 'Chauffeur modifié.'})

    def delete(self, request, chauffeur_id):
        """Désactive la fiche (les avis passés restent rattachés au chauffeur)."""
        chauffeur, err = self._get(request, chauffeur_id, 'bus.delete')
        if err:
            return err
        if Trajet.objects.filter(chauffeur=chauffeur, statut__in=['PLANIFIE', 'EN_COURS']).exists():
            return Response(
                {'message': 'Ce chauffeur est affecté à des départs prévus ou en cours.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        chauffeur.actif = False
        chauffeur.save(update_fields=['actif'])
        chauffeur.bus_habituels.update(chauffeur_habituel=None)
        return Response({'message': 'Chauffeur désactivé.'})
