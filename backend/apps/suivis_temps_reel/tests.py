"""Tests du suivi GPS en direct et des escales."""
from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import ProfilEmploye
from apps.iam.models import Company, CustomUser
from apps.transport.models import ArretLigne, Bus, Ligne, Trajet

from .models import EscalePassee, PositionTrajet


class SuiviGpsTests(APITestCase):
    def setUp(self):
        self.company = Company.objects.create(name='Rakieta', email='r@r.bf', slug='rakieta')
        bus = Bus.objects.create(company=self.company, immatriculation='11-AA-1111', capacite=30)
        ligne = Ligne.objects.create(company=self.company, nom='Ouaga-Bobo', code='RK-01')
        self.ouaga = ArretLigne.objects.create(ligne=ligne, ordre=1, ville='Ouagadougou', latitude=12.37, longitude=-1.52, est_depart=True)
        self.koudougou = ArretLigne.objects.create(ligne=ligne, ordre=2, ville='Koudougou', latitude=12.25, longitude=-2.36, temps_depuis_depart=90)
        ArretLigne.objects.create(ligne=ligne, ordre=3, ville='Bobo-Dioulasso', latitude=11.18, longitude=-4.29, temps_depuis_depart=300, est_arrivee=True)

        def employe(email, role):
            u = CustomUser.objects.create_user(email=email, username=email, password='x', company=self.company)
            return u, ProfilEmploye.objects.create(utilisateur=u, company=self.company, role=role)

        self.controleur, profil = employe('controleur@r.bf', ProfilEmploye.Role.CONTROLEUR)
        self.autre_controleur, _ = employe('autre@r.bf', ProfilEmploye.Role.CONTROLEUR)
        self.trajet = Trajet.objects.create(
            company=self.company, ligne=ligne, bus=bus, controleur=profil,
            depart_prevu=timezone.now() - timedelta(hours=1), statut=Trajet.Statut.EN_COURS,
        )

    def envoyer(self, user, **donnees):
        self.client.force_authenticate(user)
        return self.client.post('/api/suivi/positions/', {'trajet_id': self.trajet.id, **donnees})

    def test_position_du_controleur(self):
        r = self.envoyer(self.controleur, latitude=12.3, longitude=-1.9, vitesse_kmh=72)
        self.assertEqual(r.status_code, 201)
        p = PositionTrajet.objects.get()
        self.assertEqual((float(p.latitude), float(p.vitesse_kmh)), (12.3, 72.0))

    def test_refus(self):
        self.assertEqual(self.envoyer(self.autre_controleur, latitude=1, longitude=1).status_code, 403)
        self.assertEqual(self.envoyer(self.controleur, latitude=200, longitude=1).status_code, 400)
        self.trajet.statut = Trajet.Statut.TERMINE
        self.trajet.save()
        self.assertEqual(self.envoyer(self.controleur, latitude=1, longitude=1).status_code, 409)
        self.assertFalse(PositionTrajet.objects.exists())

    def test_envois_trop_rapproches_ignores(self):
        self.envoyer(self.controleur, latitude=12.3, longitude=-1.9)
        self.envoyer(self.controleur, latitude=12.31, longitude=-1.91)
        self.assertEqual(PositionTrajet.objects.count(), 1)

    def test_escale_enregistree_et_visible(self):
        self.client.force_authenticate(self.controleur)
        r = self.client.post(f'/api/billets/controleur/{self.trajet.id}/escale-passee/', {'arret_id': self.koudougou.id})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(EscalePassee.objects.filter(trajet=self.trajet, arret=self.koudougou).exists())

        mon_trajet = self.client.get('/api/billets/controleur/mon-trajet/').json()
        passees = [a['ville'] for a in mon_trajet['arrets'] if a['est_passee']]
        self.assertEqual(passees, ['Koudougou'])
