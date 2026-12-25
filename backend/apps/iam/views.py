from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny, BasePermission
from rest_framework.pagination import PageNumberPagination
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.exceptions import TokenError, InvalidToken
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import timedelta
from django.db.models import Count, Max, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.contrib.auth import authenticate
from django.db import models
from django_filters.rest_framework import DjangoFilterBackend
from .models import Company, Gare, Permission, Role, CustomUser, AuditLog, ConnexionLog
from .journal import journaliser_connexion, journaliser_echec, journaliser_deconnexion
from .serializers import (
    CompanySerializer, GareSerializer, PermissionSerializer,
    RoleSerializer, CustomUserSerializer, AuditLogSerializer, ConnexionLogSerializer
)
from .managers import TenantManager


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Custom JWT serializer que include tenant_id - Multi-tenant support"""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        # Ajouter tenant_id au token (NULL pour Super Admin Central)
        token['tenant_id'] = str(user.company_id) if user.company_id else None
        token['company_name'] = user.company.name if user.company else 'Platform Admin'
        token['user_email'] = user.email
        token['is_super_admin'] = user.is_superuser and user.company_id is None
        token['user_role'] = ', '.join([r.name for r in user.roles.all()])
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        user = self.user
        data['user'] = CustomUserSerializer(user).data
        # Seulement ajouter company si l'utilisateur en a une
        data['company'] = CompanySerializer(user.company).data if user.company else None
        data['is_super_admin'] = user.is_superuser and user.company_id is None
        data['role'] = user.get_primary_role()
        data['permissions'] = [p.name for p in user.get_permissions()]
        return data


class CustomTokenObtainPairView(TokenObtainPairView):
    """Login du dashboard web (tenant_id dans le token). Chaque tentative est journalisée."""
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as e:
            raise InvalidToken(e.args[0])
        except Exception:
            journaliser_echec(request, request.data.get('email'), request.data.get('password'), 'dashboard')
            raise
        journaliser_connexion(request, serializer.user, 'dashboard')
        return Response(serializer.validated_data, status=status.HTTP_200_OK)


class LogoutView(viewsets.ViewSet):
    """Déconnexion du dashboard : invalide le refresh token et l'inscrit au journal."""
    permission_classes = [IsAuthenticated]

    def create(self, request):
        refresh = request.data.get('refresh')
        if refresh:
            try:
                RefreshToken(refresh).blacklist()
            except TokenError:
                pass  # déjà invalide : la déconnexion continue
        journaliser_deconnexion(request, request.user, 'dashboard')
        return Response({'detail': 'Déconnexion réussie.'})


class EstSuperAdmin(BasePermission):
    """Super Admin Central : superutilisateur sans compagnie."""
    message = 'Réservé au Super Admin de la plateforme.'

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_superuser and u.company_id is None)


class PaginationJournal(PageNumberPagination):
    """Pagination des journaux, active seulement si ?page= est fourni (compatibilité)."""
    page_size = 50
    page_size_query_param = 'taille'
    max_page_size = 200

    def paginate_queryset(self, queryset, request, view=None):
        if 'page' not in request.query_params:
            return None
        return super().paginate_queryset(queryset, request, view)


def filtrer_par_dates(queryset, params):
    """?date_debut=AAAA-MM-JJ&date_fin=AAAA-MM-JJ (bornes incluses)."""
    debut = parse_date(params.get('date_debut') or '')
    fin = parse_date(params.get('date_fin') or '')
    if debut:
        queryset = queryset.filter(created_at__date__gte=debut)
    if fin:
        queryset = queryset.filter(created_at__date__lte=fin)
    return queryset


class CurrentUserView(viewsets.ViewSet):
    """Récupérer les infos de l'utilisateur courant"""
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=['get'])
    def retrieve_current_user(self, request):
        user = request.user
        serializer = CustomUserSerializer(user)
        return Response(serializer.data)

    def list(self, request):
        """GET /api/users/me/ - Multi-tenant aware"""
        user = request.user
        serializer = CustomUserSerializer(user)

        # Super Admin Central n'a pas de company et d'accessible gares
        if user.company_id is None:
            accessible_gares = []
            company_data = None
        else:
            accessible_gares = GareSerializer(
                user.get_accessible_gares(),
                many=True
            ).data
            company_data = CompanySerializer(user.company).data

        return Response({
            'user': serializer.data,
            'company': company_data,
            'is_super_admin': user.is_superuser and user.company_id is None,
            'permissions': [p.name for p in user.get_permissions()],
            'accessible_gares': accessible_gares,
            'role': user.get_primary_role(),
        })


class UserViewSet(viewsets.ModelViewSet):
    """CRUD Users avec filtrage par company"""
    serializer_class = CustomUserSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['company', 'is_active', 'roles']
    search_fields = ['email', 'username', 'first_name', 'last_name']
    ordering_fields = ['created_at', 'email']
    ordering = ['-created_at']

    def get_queryset(self):
        """Retourner les users - Super Admin voit tout, autres voient que leur company"""
        user = self.request.user
        # Super Admin Central (is_superuser + company_id=NULL) peut voir TOUS les users
        if user.is_superuser and user.company_id is None:
            return CustomUser.objects.all()
        # Utilisateurs avec company ne voient que leur company
        if user.company_id is not None:
            return CustomUser.objects.filter(company=user.company)
        # Utilisateurs sans company et sans superuser: accès refusé
        return CustomUser.objects.none()

    def create(self, request, *args, **kwargs):
        """Créer un user - Super Admin peut créer pour n'importe quelle company"""
        # Vérifier la permission
        if not request.user.has_permission('iam.create'):
            return Response(
                {'detail': 'Permission "iam.create" required'},
                status=status.HTTP_403_FORBIDDEN
            )

        data = request.data.copy()

        # Super Admin Central peut spécifier la company_id
        if request.user.is_superuser and request.user.company_id is None:
            # Super Admin - company_id peut être spécifié ou NULL
            if 'company' not in data:
                return Response(
                    {'detail': 'Super Admin must specify company'},
                    status=status.HTTP_400_BAD_REQUEST
                )
        else:
            # Utilisateurs réguliers: forcer leur company
            if request.user.company_id is None:
                return Response(
                    {'detail': 'User must have a company assigned'},
                    status=status.HTTP_403_FORBIDDEN
                )
            data['company'] = str(request.user.company_id)

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)

        # Log l'action (Audit log doit aussi avoir une company)
        audit_company = serializer.instance.company
        if audit_company is None and request.user.is_superuser:
            # Super Admin logging - pas de company
            pass
        elif audit_company is None:
            # Erreur: utilisateur sans company ne devrait pas créer
            return Response(
                {'detail': 'Invalid state'},
                status=status.HTTP_400_BAD_REQUEST
            )

        AuditLog.objects.create(
            user=request.user,
            company=audit_company or request.user.company,
            action='create',
            resource_type='User',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.email,
            new_values=serializer.data,
            description=f'Utilisateur créé : {serializer.instance.email}'
        )

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_update(self, serializer):
        """Update avec audit log"""
        old_data = CustomUserSerializer(serializer.instance).data
        serializer.save()
        new_data = CustomUserSerializer(serializer.instance).data

        AuditLog.objects.create(
            user=self.request.user,
            company=self.request.user.company,
            action='update',
            resource_type='User',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.email,
            old_values=old_data,
            new_values=new_data,
            description=f'Utilisateur modifié : {serializer.instance.email}'
        )

    def perform_destroy(self, instance):
        """Delete avec audit log"""
        email = instance.email
        instance.delete()

        AuditLog.objects.create(
            user=self.request.user,
            company=self.request.user.company,
            action='delete',
            resource_type='User',
            resource_id=instance.id,
            resource_name=email,
            description=f'Utilisateur supprimé : {email}'
        )

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def change_password(self, request, pk=None):
        """Changer le password d'un user"""
        user = self.get_object()

        # Vérifier si c'est son propre compte ou admin
        if user.id != request.user.id and not request.user.is_superuser:
            return Response(
                {'detail': 'You can only change your own password'},
                status=status.HTTP_403_FORBIDDEN
            )

        password = request.data.get('password')
        if not password:
            return Response(
                {'detail': 'Password field is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(password)
        user.save()

        AuditLog.objects.create(
            user=request.user,
            company=request.user.company,
            action='update',
            resource_type='User',
            resource_id=user.id,
            resource_name=user.email,
            description=f'Mot de passe changé : {user.email}'
        )

        return Response({'detail': 'Password changed successfully'})


class RoleViewSet(viewsets.ModelViewSet):
    """CRUD Roles avec permissions"""
    serializer_class = RoleSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['company', 'is_active']
    search_fields = ['name', 'description']
    ordering = ['company', 'name']

    def get_queryset(self):
        """Retourner les roles de la company de l'utilisateur courant"""
        user = self.request.user
        if user.is_superuser:
            return Role.objects.all()
        # Rôles de la company de l'user + rôles globaux (company=None)
        return Role.objects.filter(
            models.Q(company=user.company) | models.Q(company=None)
        )

    def create(self, request, *args, **kwargs):
        """
        Créer un rôle. Super Admin (company=None) : rôle global, ou pour une
        compagnie précise s'il la spécifie. Utilisateur d'une compagnie : rôle
        toujours rattaché à sa propre compagnie (non modifiable côté client).
        """
        if not request.user.has_permission('iam.create'):
            return Response(
                {'detail': 'Permission "iam.create" required'},
                status=status.HTTP_403_FORBIDDEN
            )

        data = request.data.copy()
        if not (request.user.is_superuser and request.user.company_id is None):
            data['company'] = str(request.user.company_id)
        elif not data.get('company'):
            data['company'] = None

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)

        AuditLog.objects.create(
            user=request.user,
            company=request.user.company,
            action='create',
            resource_type='Role',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.name,
            new_values=serializer.data,
            description=f'Rôle créé : {serializer.instance.name}'
        )

        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        """Update avec audit log"""
        old_data = RoleSerializer(serializer.instance).data
        serializer.save()
        new_data = RoleSerializer(serializer.instance).data

        AuditLog.objects.create(
            user=self.request.user,
            company=self.request.user.company,
            action='permission_change',
            resource_type='Role',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.name,
            old_values=old_data,
            new_values=new_data,
            description=f'Droits du rôle modifiés : {serializer.instance.name}'
        )

    def perform_destroy(self, instance):
        """Delete avec audit log"""
        name = instance.name
        instance.delete()

        AuditLog.objects.create(
            user=self.request.user,
            company=self.request.user.company,
            action='delete',
            resource_type='Role',
            resource_id=instance.id,
            resource_name=name,
            description=f'Rôle supprimé : {name}'
        )


class PermissionViewSet(viewsets.ReadOnlyModelViewSet):
    """Lister les permissions (ReadOnly)"""
    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ['resource', 'action']
    search_fields = ['name', 'description', 'resource']
    ordering = ['resource', 'action']

    @action(detail=False, methods=['get'])
    def by_resource(self, request):
        """Grouper les permissions par ressource"""
        resource = request.query_params.get('resource')
        if resource:
            perms = Permission.objects.filter(resource=resource)
        else:
            perms = Permission.objects.all()

        # Grouper par ressource
        grouped = {}
        for perm in perms:
            if perm.resource not in grouped:
                grouped[perm.resource] = []
            grouped[perm.resource].append(PermissionSerializer(perm).data)

        return Response(grouped)


class CompanyViewSet(viewsets.ModelViewSet):
    """
    CRUD Companies (tenants).
    Seul le Super Admin Central (is_superuser + company=None) peut créer,
    modifier ou supprimer des compagnies : ce sont les tenants de la
    plateforme. Un utilisateur d'une compagnie ne voit/modifie que la sienne.
    """
    serializer_class = CompanySerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['is_active', 'subscription']
    search_fields = ['name', 'email', 'slug']
    ordering_fields = ['created_at', 'name']
    ordering = ['name']

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser and user.company_id is None:
            return Company.objects.all()
        if user.company_id:
            return Company.objects.filter(id=user.company_id)
        return Company.objects.none()

    def _require_super_admin(self, request):
        return request.user.is_superuser and request.user.company_id is None

    def create(self, request, *args, **kwargs):
        """Créer une nouvelle compagnie (tenant) - Super Admin uniquement"""
        if not self._require_super_admin(request):
            return Response(
                {'detail': 'Seul le Super Admin peut créer une compagnie.'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)

        AuditLog.objects.create(
            user=request.user,
            company=serializer.instance,
            action='create',
            resource_type='Company',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.name,
            new_values=serializer.data,
            description=f'Compagnie créée : {serializer.instance.name}'
        )

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def update(self, request, *args, **kwargs):
        if not self._require_super_admin(request):
            return Response(
                {'detail': 'Seul le Super Admin peut modifier une compagnie.'},
                status=status.HTTP_403_FORBIDDEN
            )
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not self._require_super_admin(request):
            return Response(
                {'detail': 'Seul le Super Admin peut supprimer une compagnie.'},
                status=status.HTTP_403_FORBIDDEN
            )
        instance = self.get_object()
        try:
            return super().destroy(request, *args, **kwargs)
        except models.ProtectedError:
            return Response(
                {
                    'message': (
                        f'Impossible de supprimer « {instance.name} » : '
                        'des employés, gares ou trajets y sont encore liés. '
                        'Désactivez-la plutôt (is_active=false).'
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

    @action(detail=False, methods=['get'])
    def me(self, request):
        """GET /api/iam/companies/me/ - Compagnie de l'utilisateur courant"""
        company = request.user.company
        if company is None:
            return Response(None)
        return Response(CompanySerializer(company).data)

    @action(detail=False, methods=['get'])
    def gares(self, request):
        """GET /api/iam/companies/gares/ - Gares de la compagnie courante"""
        gares = Gare.objects.filter(company=request.user.company)
        serializer = GareSerializer(gares, many=True)
        return Response(serializer.data)


class GareViewSet(viewsets.ModelViewSet):
    """CRUD Gares dans la company de l'user"""
    serializer_class = GareSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['company', 'city', 'is_active']
    search_fields = ['name', 'city', 'manager_name']
    ordering = ['company', 'name']

    def get_queryset(self):
        """Retourner les gares de la company de l'utilisateur courant"""
        user = self.request.user
        if user.is_superuser:
            return Gare.objects.all()
        return Gare.objects.filter(company=user.company)

    def create(self, request, *args, **kwargs):
        """Créer une gare dans la company de l'utilisateur courant"""
        if not request.user.has_permission('gare.create'):
            return Response(
                {'detail': 'Permission "gare.create" required'},
                status=status.HTTP_403_FORBIDDEN
            )

        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)

        # Super Admin peut provisionner une gare pour un tenant explicite
        if request.user.is_superuser and request.user.company_id is None:
            company_id = data.get('company')
            if not company_id:
                return Response(
                    {'detail': 'Indiquez "company" (UUID du tenant) pour créer une gare.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            if not request.user.company_id:
                return Response(
                    {'detail': 'Aucune compagnie associée à cet utilisateur.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            data['company'] = str(request.user.company_id)

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)

        AuditLog.objects.create(
            user=request.user,
            company=serializer.instance.company,
            action='create',
            resource_type='Gare',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.name,
            new_values=serializer.data,
            description=f'Gare créée : {serializer.instance.name}'
        )

        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        if not request.user.has_permission('gare.update'):
            return Response(
                {'detail': 'Permission "gare.update" required'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not request.user.has_permission('gare.delete'):
            return Response(
                {'detail': 'Permission "gare.delete" required'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    def perform_update(self, serializer):
        """Update avec audit log"""
        old_data = GareSerializer(serializer.instance).data
        serializer.save()
        new_data = GareSerializer(serializer.instance).data

        AuditLog.objects.create(
            user=self.request.user,
            company=serializer.instance.company,
            action='update',
            resource_type='Gare',
            resource_id=serializer.instance.id,
            resource_name=serializer.instance.name,
            old_values=old_data,
            new_values=new_data,
            description=f'Gare modifiée : {serializer.instance.name}'
        )

    def perform_destroy(self, instance):
        """Delete avec audit log"""
        name = instance.name
        company = instance.company
        resource_id = instance.id
        instance.delete()

        AuditLog.objects.create(
            user=self.request.user,
            company=company,
            action='delete',
            resource_type='Gare',
            resource_id=resource_id,
            resource_name=name,
            description=f'Gare supprimée : {name}'
        )


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Journal d'activité (lecture seule). Filtres, recherche, dates, pagination optionnelle."""
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = PaginationJournal
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['action', 'resource_type', 'user', 'company']
    search_fields = ['resource_name', 'description', 'user__email']
    ordering = ['-created_at']

    def get_queryset(self):
        """Retourner les audit logs de la company de l'utilisateur courant"""
        user = self.request.user
        qs = AuditLog.objects.select_related('user', 'company')
        if not user.is_superuser:
            qs = qs.filter(company=user.company)
        return filtrer_par_dates(qs, self.request.query_params)

    @action(detail=False, methods=['get'])
    def by_user(self, request):
        """Filtrer les logs par utilisateur"""
        user_id = request.query_params.get('user_id')
        if not user_id:
            return Response(
                {'detail': 'user_id parameter required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        logs = self.get_queryset().filter(user_id=user_id)
        serializer = self.get_serializer(logs, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def by_action(self, request):
        """Filtrer les logs par action"""
        action = request.query_params.get('action')
        if not action:
            return Response(
                {'detail': 'action parameter required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        logs = self.get_queryset().filter(action=action)
        serializer = self.get_serializer(logs, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def by_resource(self, request):
        """Filtrer les logs par ressource"""
        resource_type = request.query_params.get('resource_type')
        if not resource_type:
            return Response(
                {'detail': 'resource_type parameter required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        logs = self.get_queryset().filter(resource_type=resource_type)
        serializer = self.get_serializer(logs, many=True)
        return Response(serializer.data)


class ConnexionLogViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Journal des connexions, réservé au Super Admin.
    Filtres : evenement, motif_echec, source, company, user, date_debut, date_fin.
    Recherche (?search=) : identifiant, IP, e-mail.
    """
    serializer_class = ConnexionLogSerializer
    permission_classes = [IsAuthenticated, EstSuperAdmin]
    pagination_class = PaginationJournal
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['evenement', 'motif_echec', 'source', 'company', 'user']
    search_fields = ['identifiant', 'ip_address', 'user__email']
    ordering = ['-created_at']

    # Alerte : au moins SEUIL_ALERTE échecs sur un même identifiant en FENETRE_ALERTE
    SEUIL_ALERTE = 5
    FENETRE_ALERTE = timedelta(minutes=15)

    def get_queryset(self):
        qs = ConnexionLog.objects.select_related('user', 'company')
        return filtrer_par_dates(qs, self.request.query_params)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """Chiffres du jour et alertes de tentatives d'intrusion."""
        maintenant = timezone.now()
        minuit = timezone.localtime(maintenant).replace(hour=0, minute=0, second=0, microsecond=0)
        logs = ConnexionLog.objects.all()
        connexions_jour = logs.filter(evenement='connexion', created_at__gte=minuit)

        alertes = (
            logs.filter(evenement='echec', created_at__gte=maintenant - self.FENETRE_ALERTE)
            .values('identifiant')
            .annotate(tentatives=Count('id'), derniere=Max('created_at'))
            .filter(tentatives__gte=self.SEUIL_ALERTE)
            .order_by('-tentatives')
        )
        return Response({
            'connexions_aujourdhui': connexions_jour.count(),
            'utilisateurs_actifs_aujourdhui': connexions_jour.exclude(user=None).values('user').distinct().count(),
            'echecs_24h': logs.filter(evenement='echec', created_at__gte=maintenant - timedelta(hours=24)).count(),
            'alertes': [
                {**a, 'ips': sorted(set(
                    logs.filter(evenement='echec', identifiant=a['identifiant'],
                                created_at__gte=maintenant - self.FENETRE_ALERTE)
                    .exclude(ip_address=None).values_list('ip_address', flat=True)
                ))}
                for a in alertes
            ],
            'seuil_alerte': self.SEUIL_ALERTE,
            'fenetre_alerte_minutes': int(self.FENETRE_ALERTE.total_seconds() // 60),
        })


class PlateformeStatsView(viewsets.ViewSet):
    """
    Chiffres de toute la plateforme pour le tableau de bord du Super Admin :
    totaux, une ligne par compagnie, et les compagnies à configurer.
    """
    permission_classes = [IsAuthenticated, EstSuperAdmin]
    ROLES_RESPONSABLES = ['Administrateur', 'Manager']

    def list(self, request):
        from apps.accounts.models import ProfilClient
        from apps.reservation_billets.models import Billet

        depuis = timezone.now() - timedelta(days=30)
        billets = (
            Billet.objects.filter(emis_le__gte=depuis)
            .exclude(statut_billet=Billet.StatutBillet.ANNULE)
        )
        ventes = {
            v['trajet__company']: v
            for v in billets.values('trajet__company').annotate(
                nb=Count('id'),
                recettes=Sum('prix', filter=Q(statut_paiement=Billet.StatutPaiement.PAYE)),
            )
        }

        employe_actif = Q(users__is_active=True)
        responsable = employe_actif & (Q(users__is_staff=True) | Q(users__roles__name__in=self.ROLES_RESPONSABLES))
        compagnies = Company.objects.annotate(
            nb_gares=Count('gares', filter=Q(gares__is_active=True), distinct=True),
            nb_employes=Count('users', filter=employe_actif, distinct=True),
            nb_responsables=Count('users', filter=responsable, distinct=True),
        ).order_by('name')

        lignes = []
        for c in compagnies:
            v = ventes.get(c.id, {})
            manque = []
            if c.nb_gares == 0:
                manque.append('Aucune gare')
            if c.nb_responsables == 0:
                manque.append('Aucun responsable')
            lignes.append({
                'id': str(c.id),
                'nom': c.name,
                'active': c.is_active,
                'creee_le': c.created_at,
                'gares': c.nb_gares,
                'employes': c.nb_employes,
                'billets_30j': v.get('nb', 0),
                'recettes_30j': v.get('recettes') or 0,
                'a_configurer': manque,
            })

        return Response({
            'totaux': {
                'compagnies': len(lignes),
                'compagnies_actives': sum(1 for l in lignes if l['active']),
                'gares': Gare.objects.filter(is_active=True).count(),
                'employes': CustomUser.objects.filter(company__isnull=False, is_active=True).count(),
                'clients': ProfilClient.objects.count(),
                'billets_30j': sum(l['billets_30j'] for l in lignes),
                'recettes_30j': sum(l['recettes_30j'] for l in lignes),
            },
            'compagnies': lignes,
            'a_configurer': [l for l in lignes if l['a_configurer'] and l['active']],
        })
