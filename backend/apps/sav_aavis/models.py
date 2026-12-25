from django.conf import settings
from django.db import models
from django.utils import timezone


class TicketSAV(models.Model):
    class Statut(models.TextChoices):
        OUVERT = 'OUVERT', 'Ouvert'
        EN_COURS = 'EN_COURS', 'En cours'
        RESOLU = 'RESOLU', 'Résolu'
        FERME = 'FERME', 'Fermé'

    class Priorite(models.TextChoices):
        BASSE = 'BASSE', 'Basse'
        MOYENNE = 'MOYENNE', 'Moyenne'
        HAUTE = 'HAUTE', 'Haute'

    company = models.ForeignKey(
        'iam.Company',
        on_delete=models.CASCADE,
        related_name='tickets_sav',
        null=True,
        blank=True,
    )
    profil_client = models.ForeignKey(
        'accounts.ProfilClient',
        on_delete=models.SET_NULL,
        related_name='tickets_sav',
        null=True,
        blank=True,
    )
    # Contact libre (ticket créé par le SAV sans compte client)
    client_nom = models.CharField(max_length=120, blank=True)
    client_telephone = models.CharField(max_length=30, blank=True)
    client_email = models.EmailField(blank=True)

    sujet = models.CharField(max_length=200)
    description = models.TextField()
    priorite = models.CharField(
        max_length=10,
        choices=Priorite.choices,
        default=Priorite.MOYENNE,
    )
    statut = models.CharField(max_length=10, choices=Statut.choices, default=Statut.OUVERT)
    numero_billet = models.CharField(max_length=30, blank=True)
    cree_le = models.DateTimeField(default=timezone.now)
    mis_a_jour_le = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Ticket SAV'
        verbose_name_plural = 'Tickets SAV'
        ordering = ['-cree_le']

    def __str__(self) -> str:
        return f"TicketSAV({self.id}, {self.sujet})"

    def nom_client(self) -> str:
        if self.client_nom:
            return self.client_nom
        if self.profil_client_id:
            u = self.profil_client.utilisateur
            full = f"{u.first_name} {u.last_name}".strip()
            return full or u.email or u.username
        return '—'


class MessageSAV(models.Model):
    ticket = models.ForeignKey(
        'sav_aavis.TicketSAV',
        on_delete=models.CASCADE,
        related_name='messages',
    )
    auteur_client = models.BooleanField(default=True)
    contenu = models.TextField()
    cree_le = models.DateTimeField(default=timezone.now)

    class Meta:
        verbose_name = 'Message SAV'
        verbose_name_plural = 'Messages SAV'
        ordering = ['cree_le']

    def __str__(self) -> str:
        return f"MessageSAV({self.id})"


class Avis(models.Model):
    """Avis d'un voyageur après son voyage : une note pour le voyage en général
    (compagnie) et une note pour la conduite du chauffeur. Un avis par billet."""
    profil_client = models.ForeignKey(
        'accounts.ProfilClient',
        on_delete=models.PROTECT,
        related_name='avis',
    )
    compagnie = models.ForeignKey(
        'iam.Company',
        on_delete=models.CASCADE,
        related_name='avis',
        null=True,
        blank=True,
    )
    billet = models.OneToOneField(
        'reservation_billets.Billet',
        on_delete=models.CASCADE,
        related_name='avis',
        null=True,
        blank=True,
    )
    chauffeur = models.ForeignKey(
        'transport.Chauffeur',
        on_delete=models.SET_NULL,
        related_name='avis',
        null=True,
        blank=True,
    )
    note_conduite = models.PositiveSmallIntegerField(null=True, blank=True)
    trajet = models.ForeignKey(
        'transport.Trajet',
        on_delete=models.PROTECT,
        related_name='avis',
        null=True,
        blank=True,
    )
    note = models.PositiveSmallIntegerField()
    commentaire = models.TextField(blank=True)
    cree_le = models.DateTimeField(default=timezone.now)

    class Meta:
        verbose_name = 'Avis'
        verbose_name_plural = 'Avis'

    def __str__(self) -> str:
        return f"Avis({self.id})"


# ---------------------------------------------------------------------------
# Messagerie interne : conversations entre employés d'une même compagnie
# (le SAV avec les managers et les réceptionnistes, voir messagerie.py).
# ---------------------------------------------------------------------------

class Conversation(models.Model):
    company = models.ForeignKey('iam.Company', on_delete=models.CASCADE, related_name='conversations')
    sujet = models.CharField(max_length=200)
    cree_par = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='conversations_creees')
    cree_le = models.DateTimeField(default=timezone.now)
    dernier_message_le = models.DateTimeField(default=timezone.now, db_index=True)

    # Dossier concerné (facultatif) : pour savoir tout de suite de quoi on parle
    client = models.ForeignKey('accounts.ProfilClient', on_delete=models.SET_NULL, null=True, blank=True, related_name='conversations_internes')
    reclamation = models.ForeignKey(TicketSAV, on_delete=models.SET_NULL, null=True, blank=True, related_name='conversations_internes')
    numero_billet = models.CharField(max_length=30, blank=True)

    class Meta:
        ordering = ['-dernier_message_le']
        verbose_name = 'Conversation interne'
        verbose_name_plural = 'Conversations internes'

    def __str__(self):
        return f'Conversation({self.id}, {self.sujet})'


class ParticipantConversation(models.Model):
    """Membre d'une conversation, avec la date jusqu'à laquelle il a lu."""
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='participants')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='participations')
    lu_jusqua = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'user'], name='uniq_participant_conversation'),
        ]


class MessageInterne(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    auteur = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='messages_internes')
    texte = models.TextField()
    envoye_le = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ['envoye_le']

    def __str__(self):
        return f'MessageInterne({self.id})'
