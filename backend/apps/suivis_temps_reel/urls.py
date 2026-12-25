from django.urls import path

from .views import PositionView

urlpatterns = [
    path('positions/', PositionView.as_view(), name='suivi-positions'),
]
