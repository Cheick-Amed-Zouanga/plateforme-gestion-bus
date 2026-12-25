from django.urls import path
from .views import (
    BusListCreateView, BusDetailView,
    LigneListCreateView, LigneDetailModifierView, LigneDesactiverView,
    ArretsPotentielsView, ArretAjouterView, ArretDetailView,
    CalculerSegmentView,
    TrajetListCreateView, TrajetDetailView,
    HoraireListCreateView, HoraireDetailView, HoraireGenererView,
    HistoriqueTrajetsView, TableauDeBordView,
    TarifListCreateView, TarifDetailView,
)

from .views_suivi import SuiviBusView
from .views_chauffeurs import ChauffeurDetailView, ChauffeurListCreateView

urlpatterns = [
    # ── Bus ──────────────────────────────────────────────────────────────
    path('bus/',                      BusListCreateView.as_view(),   name='bus-list-create'),
    path('bus/<int:bus_id>/',         BusDetailView.as_view(),       name='bus-detail'),

    # ── Chauffeurs ───────────────────────────────────────────────────────
    path('chauffeurs/',                     ChauffeurListCreateView.as_view(), name='chauffeur-list-create'),
    path('chauffeurs/<int:chauffeur_id>/',  ChauffeurDetailView.as_view(),     name='chauffeur-detail'),

    # ── Lignes & arrêts ──────────────────────────────────────────────────
    path('lignes/arrets-potentiels/', ArretsPotentielsView.as_view(), name='arrets-potentiels'),
    path('lignes/',                   LigneListCreateView.as_view(),  name='ligne-list-create'),
    path('lignes/<int:ligne_id>/',    LigneDetailModifierView.as_view(), name='ligne-detail'),
    path('lignes/<int:ligne_id>/desactiver/', LigneDesactiverView.as_view(), name='ligne-desactiver'),
    path('lignes/<int:ligne_id>/arrets/',     ArretAjouterView.as_view(),    name='arret-ajouter'),
    path('lignes/<int:ligne_id>/arrets/<int:ordre>/', ArretDetailView.as_view(), name='arret-detail'),

    # ── Segment (prévisualisation) ───────────────────────────────────────
    path('calculer-segment/', CalculerSegmentView.as_view(), name='calculer-segment'),

    # ── Horaires récurrents ──────────────────────────────────────────────
    path('horaires/',                          HoraireListCreateView.as_view(), name='horaire-list-create'),
    path('horaires/<int:horaire_id>/',         HoraireDetailView.as_view(),     name='horaire-detail'),
    path('horaires/<int:horaire_id>/generer/', HoraireGenererView.as_view(),    name='horaire-generer'),

    # ── Trajets ──────────────────────────────────────────────────────────
    path('trajets/',                  TrajetListCreateView.as_view(), name='trajet-list-create'),
    path('trajets/<int:trajet_id>/',  TrajetDetailView.as_view(),     name='trajet-detail'),

    # ── Historique & dashboard ───────────────────────────────────────────
    path('historique/',        HistoriqueTrajetsView.as_view(), name='historique-trajets'),
    path('tableau-de-bord/',   TableauDeBordView.as_view(),     name='tableau-de-bord'),
    path('suivi-bus/',         SuiviBusView.as_view(),          name='suivi-bus'),

    # ── Tarifs ───────────────────────────────────────────────────────────
    path('tarifs/',                   TarifListCreateView.as_view(), name='tarif-list-create'),
    path('tarifs/<int:tarif_id>/',    TarifDetailView.as_view(),     name='tarif-detail'),
]
