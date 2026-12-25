"""Tests de la messagerie interne (SAV <-> managers / réceptionnistes)."""
from rest_framework.test import APITestCase

from apps.iam.models import Company, CustomUser, Permission, Role

BASE = '/api/sav/messagerie'


class MessagerieTests(APITestCase):
    def setUp(self):
        perm = Permission.objects.create(resource='messagerie', action='read', name='messagerie.read', description='')
        self.rakieta = Company.objects.create(name='Rakieta', email='r@r.bf', slug='rakieta')
        self.tsr = Company.objects.create(name='TSR', email='t@t.bf', slug='tsr')

        def employe(email, role_nom, company, avec_droit=True):
            role, _ = Role.objects.get_or_create(company=None, name=role_nom, defaults={'description': ''})
            if avec_droit:
                role.permissions.add(perm)
            u = CustomUser.objects.create_user(email=email, username=email.split('@')[0] + company.slug,
                                               password='x', company=company)
            u.roles.add(role)
            return u

        self.sav = employe('sav@rakieta.bf', 'SAV', self.rakieta)
        self.manager = employe('manager@rakieta.bf', 'Manager', self.rakieta)
        self.reception = employe('reception@rakieta.bf', 'Réceptionniste', self.rakieta)
        self.controleur = employe('controleur@rakieta.bf', 'Contrôleur', self.rakieta, avec_droit=False)
        self.manager_tsr = employe('manager@tsr.bf', 'Manager', self.tsr)

    def ouvrir(self, auteur, destinataire, texte='Bonjour'):
        self.client.force_authenticate(auteur)
        return self.client.post(f'{BASE}/conversations/', {
            'destinataire_id': destinataire.id, 'sujet': 'Remboursement', 'texte': texte, 'numero_billet': 'BF-1',
        })

    def test_contacts_du_sav(self):
        self.client.force_authenticate(self.sav)
        noms = {c['role'] for c in self.client.get(f'{BASE}/contacts/').json()}
        self.assertEqual(noms, {'Manager', 'Réceptionniste'})  # ni contrôleur, ni autre compagnie

    def test_regles(self):
        self.assertEqual(self.ouvrir(self.sav, self.manager).status_code, 201)
        self.assertEqual(self.ouvrir(self.reception, self.sav).status_code, 201)
        self.assertEqual(self.ouvrir(self.sav, self.controleur).status_code, 403)
        self.assertEqual(self.ouvrir(self.sav, self.manager_tsr).status_code, 403)   # autre compagnie
        self.assertEqual(self.ouvrir(self.manager, self.reception).status_code, 403)  # pas de SAV dans l'échange
        self.assertEqual(self.ouvrir(self.controleur, self.sav).status_code, 403)    # pas le droit messagerie

    def test_echange_et_non_lus(self):
        conv = self.ouvrir(self.sav, self.manager, 'Le client du billet BF-1 demande un remboursement').json()
        self.assertEqual(conv['dossier']['numero_billet'], 'BF-1')

        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.get(f'{BASE}/non-lus/').json()['non_lus'], 1)
        messages = self.client.get(f"{BASE}/conversations/{conv['id']}/messages/").json()
        self.assertEqual([m['de_moi'] for m in messages], [False])
        self.assertEqual(self.client.get(f'{BASE}/non-lus/').json()['non_lus'], 0)  # lu
        self.client.post(f"{BASE}/conversations/{conv['id']}/messages/", {'texte': 'Je m’en occupe.'})

        self.client.force_authenticate(self.sav)
        self.assertEqual(self.client.get(f'{BASE}/non-lus/').json()['non_lus'], 1)
        liste = self.client.get(f'{BASE}/conversations/').json()
        self.assertEqual(liste[0]['interlocuteurs'][0]['role'], 'Manager')
        self.assertEqual(liste[0]['non_lus'], 1)

    def test_conversation_privee(self):
        conv = self.ouvrir(self.sav, self.manager).json()
        self.client.force_authenticate(self.reception)  # pas participant
        self.assertEqual(self.client.get(f"{BASE}/conversations/{conv['id']}/messages/").status_code, 403)
        self.assertEqual(self.client.post(f"{BASE}/conversations/{conv['id']}/messages/", {'texte': 'x'}).status_code, 403)
