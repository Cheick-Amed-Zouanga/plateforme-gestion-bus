"""Notes des voyageurs : moyennes par compagnie et par chauffeur, et règles pour noter."""
from django.db.models import Avg, Count
from django.utils import timezone

from .models import Avis


def _arrondi(valeur):
    return round(float(valeur), 1) if valeur is not None else None


def notes_compagnies(company_ids):
    """{company_id: {'moyenne': 4.3, 'nombre': 12}} pour la note générale du voyage."""
    lignes = (
        Avis.objects.filter(compagnie_id__in=set(company_ids))
        .values('compagnie_id')
        .annotate(moyenne=Avg('note'), nombre=Count('id'))
    )
    return {l['compagnie_id']: {'moyenne': _arrondi(l['moyenne']), 'nombre': l['nombre']} for l in lignes}


def notes_chauffeurs(chauffeur_ids):
    """{chauffeur_id: {'moyenne': 4.6, 'nombre': 8}} pour la note de conduite."""
    lignes = (
        Avis.objects.filter(chauffeur_id__in=set(chauffeur_ids), note_conduite__isnull=False)
        .values('chauffeur_id')
        .annotate(moyenne=Avg('note_conduite'), nombre=Count('id'))
    )
    return {l['chauffeur_id']: {'moyenne': _arrondi(l['moyenne']), 'nombre': l['nombre']} for l in lignes}


def peut_noter(billet):
    """Un billet non annulé dont le voyage a eu lieu, sans avis déjà donné."""
    if billet.statut_billet == 'ANNULE' or not billet.trajet_id:
        return False
    if Avis.objects.filter(billet=billet).exists():
        return False
    trajet = billet.trajet
    if trajet.statut == 'TERMINE' or billet.statut_billet == 'UTILISE':
        return True
    fin = trajet.arrivee_prevue or trajet.depart_prevu
    return fin is not None and fin <= timezone.now()


def serialiser_avis(avis):
    if avis is None:
        return None
    return {
        'note': avis.note,
        'note_conduite': avis.note_conduite,
        'commentaire': avis.commentaire,
        'cree_le': avis.cree_le.isoformat(),
    }
