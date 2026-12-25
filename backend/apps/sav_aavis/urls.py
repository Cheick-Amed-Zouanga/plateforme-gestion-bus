from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import TicketSAVViewSet
from .views_clients import ClientsCompagnieView, ClientDetailView
from .messagerie import ContactsView, ConversationsView, MessagesView, NonLusView

router = DefaultRouter()
router.register('tickets', TicketSAVViewSet, basename='sav-tickets')

urlpatterns = [
    # Messagerie interne entre employés
    path('messagerie/contacts/', ContactsView.as_view(), name='messagerie-contacts'),
    path('messagerie/conversations/', ConversationsView.as_view(), name='messagerie-conversations'),
    path('messagerie/conversations/<int:conversation_id>/messages/', MessagesView.as_view(), name='messagerie-messages'),
    path('messagerie/non-lus/', NonLusView.as_view(), name='messagerie-non-lus'),
    # Clients de la compagnie (lecture seule)
    path('clients/', ClientsCompagnieView.as_view(), name='sav-clients'),
    path('clients/<int:client_id>/', ClientDetailView.as_view(), name='sav-client-detail'),
    path('', include(router.urls)),
]
