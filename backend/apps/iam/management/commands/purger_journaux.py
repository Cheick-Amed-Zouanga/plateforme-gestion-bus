from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.iam.models import AuditLog, ConnexionLog
from apps.suivis_temps_reel.models import PositionTrajet


class Command(BaseCommand):
    help = (
        "Supprime les entrées des journaux (connexions et activité) plus anciennes "
        "que la durée de conservation (365 jours par défaut), ainsi que les positions "
        "GPS des bus. Ces données (adresses IP, localisation) sont personnelles."
    )

    def add_arguments(self, parser):
        parser.add_argument('--jours', type=int, default=365,
                            help='Durée de conservation en jours (défaut : 365).')
        parser.add_argument('--simulation', action='store_true',
                            help='Affiche ce qui serait supprimé, sans rien supprimer.')

    def handle(self, *args, **options):
        limite = timezone.now() - timedelta(days=options['jours'])
        connexions = ConnexionLog.objects.filter(created_at__lt=limite)
        activites = AuditLog.objects.filter(created_at__lt=limite)
        positions = PositionTrajet.objects.filter(enregistre_le__lt=limite)
        nb_connexions, nb_activites, nb_positions = connexions.count(), activites.count(), positions.count()

        date = timezone.localtime(limite).strftime('%d/%m/%Y')
        if options['simulation']:
            self.stdout.write(
                f'Simulation : {nb_connexions} connexion(s), {nb_activites} activité(s) et '
                f'{nb_positions} position(s) GPS antérieures au {date} seraient supprimées.'
            )
            return

        connexions.delete()
        activites.delete()
        positions.delete()
        self.stdout.write(self.style.SUCCESS(
            f'{nb_connexions} connexion(s), {nb_activites} activité(s) et {nb_positions} position(s) GPS '
            f'antérieures au {date} supprimées.'
        ))
