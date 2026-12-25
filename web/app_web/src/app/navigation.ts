/**
 * Source unique de la navigation du dashboard IAM (/dashboard/...).
 *
 * Le menu (Sidebar), les routes (router.jsx, via RequirePermission) et les
 * raccourcis du Dashboard lisent tous cette liste : une page n'est visible
 * que si l'utilisateur peut l'ouvrir. Pour ajouter une page, l'ajouter ici
 * puis déclarer sa route avec iamPage("<href>", <Page />).
 */
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Users,
  DollarSign,
  Bus,
  Route,
  Settings,
  Shield,
  FileText,
  Headphones,
  MapPin,
  Tag,
  History,
  LogIn,
  Navigation,
  Contact,
  MessageSquareWarning,
  MessageCircle,
  IdCard,
} from 'lucide-react'

export interface NavItem {
  id: string
  label: string
  icon: LucideIcon
  /** Absent pour une section (qui ne contient que des enfants). */
  href?: string
  /** Au moins une de ces permissions IAM est requise. */
  perms?: string[]
  /**
   * Page qui ne fonctionne que dans le contexte d'une compagnie (tenant).
   * Le Super Admin n'appartient à aucune compagnie : elle lui est masquée.
   */
  tenantOnly?: boolean
  /** Page réservée au Super Admin de la plateforme (ex. historique des connexions). */
  platformOnly?: boolean
  /** Route existante mais page pas encore prête : aucun lien dans le menu. */
  hideInMenu?: boolean
  children?: NavItem[]
}

export interface Access {
  isSuperAdmin: boolean
  permissions: string[]
}

export const NAVIGATION: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Tableau de bord',
    icon: LayoutDashboard,
    href: '/dashboard',
    perms: ['dashboard.read'],
  },
  {
    id: 'messages',
    label: 'Messages',
    icon: MessageCircle,
    href: '/dashboard/messages',
    perms: ['messagerie.read'],
    tenantOnly: true,
  },
  {
    id: 'transport',
    label: 'Transport',
    icon: Bus,
    children: [
      { id: 'suivi', label: 'Suivi des bus', icon: Navigation, href: '/dashboard/transport/suivi', perms: ['trajet.read'], tenantOnly: true },
      { id: 'bus', label: 'Bus', icon: Bus, href: '/dashboard/transport/bus', perms: ['bus.read'], tenantOnly: true },
      { id: 'chauffeurs', label: 'Chauffeurs', icon: IdCard, href: '/dashboard/transport/chauffeurs', perms: ['bus.read'], tenantOnly: true },
      { id: 'lignes', label: 'Lignes', icon: Route, href: '/dashboard/transport/lignes', perms: ['ligne.read'], tenantOnly: true },
      { id: 'trajets', label: 'Horaires et départs', icon: MapPin, href: '/dashboard/transport/trajets', perms: ['trajet.read'], tenantOnly: true },
      { id: 'tarifs', label: 'Prix des billets', icon: Tag, href: '/dashboard/transport/tarifs', perms: ['tarif.read'], tenantOnly: true },
      { id: 'tickets', label: 'Billets', icon: FileText, href: '/dashboard/transport/tickets', perms: ['billet.read'], tenantOnly: true },
    ],
  },
  {
    id: 'rh',
    label: 'Personnel',
    icon: Users,
    children: [
      { id: 'employees', label: 'Employés', icon: Users, href: '/dashboard/rh/employees', perms: ['employe.read'], tenantOnly: true },
      { id: 'teams', label: 'Équipes', icon: Users, href: '/dashboard/rh/teams', perms: ['employe.read'], tenantOnly: true, hideInMenu: true },
    ],
  },
  {
    id: 'finances',
    label: 'Finances',
    icon: DollarSign,
    children: [
      { id: 'payments', label: 'Paiements', icon: DollarSign, href: '/dashboard/finances/payments', perms: ['paiement.read'], tenantOnly: true },
      { id: 'reports', label: 'Rapports', icon: FileText, href: '/dashboard/finances/reports', perms: ['rapport.read', 'paiement.read'], tenantOnly: true },
    ],
  },
  {
    id: 'service-client',
    label: 'Service client',
    icon: Headphones,
    children: [
      { id: 'support', label: 'Réclamations', icon: MessageSquareWarning, href: '/dashboard/support/tickets', perms: ['sav.read'], tenantOnly: true },
      { id: 'clients', label: 'Clients', icon: Contact, href: '/dashboard/service-client/clients', perms: ['client.read'], tenantOnly: true },
    ],
  },
  {
    id: 'iam',
    label: 'Utilisateurs et accès',
    icon: Shield,
    children: [
      { id: 'users', label: 'Utilisateurs', icon: Users, href: '/dashboard/iam/users', perms: ['iam.read'] },
      { id: 'roles', label: 'Rôles et postes', icon: Shield, href: '/dashboard/iam/roles', perms: ['role.read'] },
      { id: 'permissions', label: 'Liste des droits', icon: Shield, href: '/dashboard/iam/permissions', perms: ['role.read'] },
      { id: 'connexions', label: 'Historique des connexions', icon: LogIn, href: '/dashboard/iam/connexions', platformOnly: true },
      { id: 'audit-logs', label: 'Historique des actions', icon: History, href: '/dashboard/iam/audit-logs', perms: ['audit.read', 'iam.read'] },
    ],
  },
  {
    id: 'settings',
    label: 'Paramètres',
    icon: Settings,
    children: [
      { id: 'company', label: 'Compagnies', icon: Settings, href: '/dashboard/settings/company', perms: ['company.create', 'company.read'] },
      { id: 'gares', label: 'Gares', icon: MapPin, href: '/dashboard/settings/gares', perms: ['gare.read'] },
    ],
  },
]

function flatten(items: NavItem[]): NavItem[] {
  return items.flatMap(item => (item.children ? flatten(item.children) : [item]))
}

const PAGES = flatten(NAVIGATION)

/** Permissions qui ont un sens pour le Super Admin (pages hors compagnie). */
const PLATFORM_PERMS = new Set(PAGES.filter(p => !p.tenantOnly).flatMap(p => p.perms ?? []))

/** Une page est-elle accessible ? Super Admin : toute page non réservée aux compagnies. */
export function canAccess(item: NavItem, { isSuperAdmin, permissions }: Access): boolean {
  if (item.platformOnly) return isSuperAdmin
  if (isSuperAdmin) return !item.tenantOnly
  if (!item.perms || item.perms.length === 0) return true
  return item.perms.some(p => permissions.includes(p))
}

export function findPage(href: string): NavItem | undefined {
  return PAGES.find(p => p.href === href)
}

export function canAccessPath(href: string, access: Access): boolean {
  const page = findPage(href)
  return page ? canAccess(page, access) : false
}

/**
 * Permission utilisable dans l'interface (statistiques, actions) ?
 * Pour le Super Admin, seules les permissions des pages plateforme comptent.
 */
export function hasPermission(name: string, { isSuperAdmin, permissions }: Access): boolean {
  if (isSuperAdmin) return PLATFORM_PERMS.has(name)
  return permissions.includes(name)
}

/** Menu filtré : entrées accessibles uniquement, sections vides retirées. */
export function visibleMenu(access: Access, items: NavItem[] = NAVIGATION): NavItem[] {
  return items.flatMap(item => {
    if (item.children) {
      const children = visibleMenu(access, item.children)
      return children.length ? [{ ...item, children }] : []
    }
    return !item.hideInMenu && canAccess(item, access) ? [item] : []
  })
}

/** Première page accessible : sert de redirection quand une URL est refusée. */
export function firstAccessiblePath(access: Access): string | null {
  return PAGES.find(p => !p.hideInMenu && canAccess(p, access))?.href ?? null
}
