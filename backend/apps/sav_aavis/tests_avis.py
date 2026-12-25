"""Tests des avis voyageurs (voyage + conduite du chauffeur) et des critères de recherche."""
from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import ProfilClient
from apps.iam.models import Company, CustomUser
from apps.reservation_billets.models import Billet, Reservation
from apps.transport.models import ArretLigne, Bus, Chauffeur, Ligne, Trajet

from .models import Avis


class AvisEtCriteresTests(APITestCase):
    def setUp(self):
        self.company = Company.objects.create(name='Rakieta', email='r@r.bf', slug='rakieta')
        self.chauffeur = Chauffeur.objects.create(company=self.company, prenom='Issa', nom='Ouedraogo', annees_experience=12)
        self.bus = Bus.objects.create(
            company=self.company, immatriculation='11-AA-1111', capacite=30,
            etat=Bus.Etat.TRES_BON, climatisation=True, wifi=True, chauffeur_habituel=self.chauffeur,
        )
        self.ligne = Ligne.objects.create(company=self.company, nom='Ouaga-Bobo', code='RK-01')
        self.ouaga = ArretLigne.objects.create(ligne=self.ligne, ordre=1, ville='Ouagadougou', latitude=12.37, longitude=-1.52, est_depart=True)
        ArretLigne.objects.create(ligne=self.ligne, ordre=2, ville='Koudougou', latitude=12.25, longitude=-2.36)
        self.bobo = ArretLigne.objects.create(ligne=self.ligne, ordre=3, ville='Bobo-Dioulasso', latitude=11.18, longitude=-4.29, est_arrivee=True)

        self.user = CustomUser.objects.create_user(email='client@x.bf', username='client', password='x')
        self.profil = ProfilClient.objects.create(utilisateur=self.user)

    def billet(self, depart, statut=Trajet.Statut.TERMINE):
        trajet = Trajet.objects.create(
            company=self.company, ligne=self.ligne, bus=self.bus,
            depart_prevu=depart, arrivee_prevue=depart + timedelta(hours=5), statut=statut,
        )
        resa = Reservation.objects.create(profil_client=self.profil, trajet=trajet)
        return Billet.objects.create(
            reservation=resa, trajet=trajet, arret_depart=self.ouaga, arret_arrivee=self.bobo,
        )

    def noter(self, billet, **donnees):
        self.client.force_authenticate(self.user)
        return self.client.post(f'/api/client/mes-billets/{billet.numero_billet}/avis/', donnees, format='json')

    def test_avis_apres_voyage(self):
        b = self.billet(timezone.now() - timedelta(days=1))
        r = self.noter(b, note=4, note_conduite=5, commentaire='Chauffeur prudent')
        self.assertEqual(r.status_code, 201, r.content)
        avis = Avis.objects.get()
        self.assertEqual((avis.note, avis.note_conduite, avis.chauffeur, avis.compagnie), (4, 5, self.chauffeur, self.company))
        # Un seul avis par billet
        self.assertEqual(self.noter(b, note=1, note_conduite=1).status_code, 409)

    def test_refus_avant_voyage_et_notes_invalides(self):
        futur = self.billet(timezone.now() + timedelta(days=2), statut=Trajet.Statut.PLANIFIE)
        self.assertEqual(self.noter(futur, note=5, note_conduite=5).status_code, 400)
        passe = self.billet(timezone.now() - timedelta(days=3))
        self.assertEqual(self.noter(passe, note=6, note_conduite=5).status_code, 400)
        self.assertEqual(self.noter(passe, note=5).status_code, 400)  # conduite obligatoire si chauffeur connu
        self.assertFalse(Avis.objects.exists())

    def test_billet_detail_indique_si_on_peut_noter(self):
        b = self.billet(timezone.now() - timedelta(days=1))
        self.client.force_authenticate(self.user)
        d = self.client.get(f'/api/client/mes-billets/{b.numero_billet}/').json()
        self.assertTrue(d['peut_noter'])
        self.assertIsNone(d['avis'])
        self.noter(b, note=5, note_conduite=4)
        d = self.client.get(f'/api/client/mes-billets/{b.numero_billet}/').json()
        self.assertFalse(d['peut_noter'])
        self.assertEqual(d['avis']['note_conduite'], 4)

    def test_recherche_renvoie_criteres_et_notes(self):
        self.noter(self.billet(timezone.now() - timedelta(days=1)), note=4, note_conduite=5)
        self.noter(self.billet(timezone.now() - timedelta(days=2)), note=2, note_conduite=4)
        self.billet(timezone.now() + timedelta(days=1), statut=Trajet.Statut.PLANIFIE)

        self.client.force_authenticate(None)
        r = self.client.get('/api/client/trajets/', {'depart': 'Ouagadougou', 'arrivee': 'Bobo-Dioulasso'})
        self.assertEqual(r.status_code, 200, r.content)
        t = r.json()['trajets'][0]
        self.assertEqual(t['nb_arrets'], 1)
        self.assertEqual(t['duree_min'], 300)
        self.assertEqual((t['etat_bus'], t['rang_etat']), ('TRES_BON', 3))
        self.assertEqual(t['equipements'], ['Climatisation', 'Wifi'])
        self.assertEqual((t['note_compagnie'], t['nb_avis_compagnie']), (3.0, 2))
        self.assertEqual(t['chauffeur']['nom'], 'Issa O.')
        self.assertEqual((t['chauffeur']['note'], t['chauffeur']['nb_avis']), (4.5, 2))
        self.assertNotIn('telephone', t['chauffeur'])
