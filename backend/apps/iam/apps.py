from django.apps import AppConfig


class IamConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.iam'
    verbose_name = 'Utilisateurs et accès'

    def ready(self):
        # Journal d'activité : suivi automatique des actions métier (voir journal.py)
        from .journal import brancher_signaux
        brancher_signaux()
