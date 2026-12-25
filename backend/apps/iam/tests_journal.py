"""Tests des journaux du Super Admin : connexions et activité."""
from rest_framework import status
from rest_framework.test import APITestCase

from apps.transport.models import Bus

from .models import AuditLog, Company, ConnexionLog, CustomUser, Permission, Role


class JournalTestBase(APITestCase):
    def setUp(self):
        self.company = Company.objects.create(name='Rakieta', email='c@rakieta.bf', slug='rakieta')
        perms = [
            Permission.objects.create(resource='bus', action=a, name=f'bus.{a}', description=a)
            for a in ('create', 'read', 'update')
        ]
        role = Role.objects.create(company=self.company, name='Manager', description='')
        role.permissions.add(*perms)

        self.manager = CustomUser.objects.create_user(
            email='manager@rakieta.bf', username='manager', password='secret123', company=self.company,
        )
        self.manager.roles.add(role)
        self.inactif = CustomUser.objects.create_user(
            email='ancien@rakieta.bf', username='ancien', password='secret123',
            company=self.company, is_active=False,
        )
        self.super_admin = CustomUser.objects.create_superuser(
            email='superadmin@platform.com', username='superadmin', password='secret123',
        )


class JournalConnexionsTests(JournalTestBase):
    def login(self, email, password):
        return self.client.post('/api/iam/auth/login/', {'email': email, 'password': password},
                                HTTP_USER_AGENT='Mozilla/5.0 Test', REMOTE_ADDR='10.1.2.3')

    def test_connexion_reussie_journalisee(self):
        self.assertEqual(self.login('manager@rakieta.bf', 'secret123').status_code, 200)
        log = ConnexionLog.objects.get()
        self.assertEqual(log.evenement, 'connexion')
        self.assertEqual(log.user, self.manager)
        self.assertEqual(log.company, self.company)
        self.assertEqual(log.source, 'dashboard')
        self.assertEqual(log.ip_address, '10.1.2.3')
        self.assertEqual(log.user_agent, 'Mozilla/5.0 Test')

    def test_motifs_echec(self):
        self.login('manager@rakieta.bf', 'mauvais')
        self.login('ancien@rakieta.bf', 'secret123')
        self.login('personne@nulle-part.bf', 'x')
        motifs = dict(ConnexionLog.objects.values_list('identifiant', 'motif_echec'))
        self.assertEqual(motifs, {
            'manager@rakieta.bf': 'mot_de_passe',
            'ancien@rakieta.bf': 'compte_desactive',
            'personne@nulle-part.bf': 'compte_inconnu',
        })
        self.assertFalse(ConnexionLog.objects.exclude(evenement='echec').exists())

    def test_connexion_application_journalisee(self):
        r = self.client.post('/api/accounts/connexion/', {'username': 'manager', 'password': 'secret123'})
        self.assertEqual(r.status_code, 200)
        log = ConnexionLog.objects.get()
        self.assertEqual((log.evenement, log.source), ('connexion', 'application'))

    def test_deconnexion_journalisee(self):
        tokens = self.login('manager@rakieta.bf', 'secret123').json()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        r = self.client.post('/api/iam/auth/logout/', {'refresh': tokens['refresh']})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(ConnexionLog.objects.filter(evenement='deconnexion', user=self.manager).exists())

    def test_journal_reserve_au_super_admin(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get('/api/iam/connexion-logs/').status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(self.super_admin)
        self.assertEqual(self.client.get('/api/iam/connexion-logs/').status_code, 200)

    def test_alerte_apres_cinq_echecs(self):
        for _ in range(5):
            self.login('manager@rakieta.bf', 'mauvais')
        self.client.force_authenticate(self.super_admin)
        stats = self.client.get('/api/iam/connexion-logs/stats/').json()
        self.assertEqual(stats['echecs_24h'], 5)
        self.assertEqual(len(stats['alertes']), 1)
        self.assertEqual(stats['alertes'][0]['identifiant'], 'manager@rakieta.bf')
        self.assertEqual(stats['alertes'][0]['ips'], ['10.1.2.3'])


class JournalActiviteTests(JournalTestBase):
    def test_creation_et_modification_bus(self):
        self.client.force_authenticate(self.manager)
        r = self.client.post('/api/transport/bus/', {'immatriculation': '11-AA-2222', 'capacite': 30})
        self.assertEqual(r.status_code, 201, r.content)

        creation = AuditLog.objects.get(action='create')
        self.assertEqual((creation.resource_type, creation.user, creation.company),
                         ('Bus', self.manager, self.company))

        bus = Bus.objects.get()
        r = self.client.patch(f'/api/transport/bus/{bus.id}/', {'capacite': 35}, format='json')
        self.assertIn(r.status_code, (200, 204), r.content)
        modif = AuditLog.objects.get(action='update')
        self.assertEqual(modif.old_values, {'capacite': 30})
        self.assertEqual(modif.new_values, {'capacite': 35})

    def test_rien_sans_utilisateur_connecte(self):
        """Seeds, shell, migrations : aucune entrée dans le journal."""
        Bus.objects.create(company=self.company, immatriculation='99-ZZ-0000', capacite=10)
        self.assertFalse(AuditLog.objects.exists())
