import React, { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { LogOut, ChevronRight } from 'lucide-react'
import { visibleMenu } from '@/app/navigation'
import type { NavItem } from '@/app/navigation'

export interface SidebarProps {
  userRole?: string
  userPermissions?: string[]
  /** Nom affiché sous l'avatar. */
  userName?: string
  /** Rôle affiché sous le nom (ex. « Chef de gare »). */
  userLabel?: string
  onLogout?: () => void
  isCollapsed?: boolean
  /** Compteurs affichés à côté d'une entrée du menu, par id (ex. { messages: 3 }). */
  badges?: Record<string, number>
}

function initiales(nom: string): string {
  const parts = nom.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function isPathActive(pathname: string, href?: string): boolean {
  if (!href) return false
  if (href === '/dashboard') return pathname === '/dashboard'
  return pathname === href || pathname.startsWith(href + '/')
}

export function Sidebar({
  userRole = 'admin',
  userPermissions = [],
  userName = '',
  userLabel = '',
  onLogout,
  isCollapsed = false,
  badges = {},
}: SidebarProps) {
  const location = useLocation()
  const isSuperAdmin = userRole === 'super_admin'

  // Menu filtré selon les permissions : on n'affiche que ce que l'utilisateur peut ouvrir.
  const menuItems = useMemo(
    () => visibleMenu({ isSuperAdmin, permissions: userPermissions }),
    [isSuperAdmin, userPermissions]
  )

  // Sections ouvertes : celle de la page courante s'ouvre automatiquement.
  const [expanded, setExpanded] = React.useState<string[]>([])
  React.useEffect(() => {
    const courante = menuItems.find(s => s.children?.some(c => isPathActive(location.pathname, c.href)))
    if (courante) {
      setExpanded(prev => (prev.includes(courante.id) ? prev : [...prev, courante.id]))
    }
  }, [location.pathname, menuItems])

  const toggle = (id: string) =>
    setExpanded(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))

  const rowClass = (active: boolean) =>
    cn(
      'flex w-full items-center gap-3 px-5 py-2.5 text-sm transition-colors border-l-4',
      isCollapsed && 'justify-center px-0',
      active
        ? 'border-brand-light bg-brand-strong text-white'
        : 'border-transparent text-brand-cream/75 hover:bg-white/5 hover:text-white'
    )

  const renderItem = (item: NavItem) => {
    const Icon = item.icon

    if (item.children?.length) {
      const open = expanded.includes(item.id) && !isCollapsed
      const childActive = item.children.some(c => isPathActive(location.pathname, c.href))
      return (
        <div key={item.id}>
          <button
            type="button"
            title={isCollapsed ? item.label : undefined}
            onClick={() => toggle(item.id)}
            className={cn(rowClass(false), childActive && 'text-white')}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!isCollapsed && <span className="flex-1 text-left">{item.label}</span>}
            {!isCollapsed && (
              <ChevronRight className={cn('h-4 w-4 transition-transform', open && 'rotate-90')} />
            )}
          </button>
          {open && (
            <div className="bg-black/20 py-1">
              {item.children.map(child => {
                const ChildIcon = child.icon
                const active = isPathActive(location.pathname, child.href)
                return (
                  <Link
                    key={child.id}
                    to={child.href ?? '#'}
                    className={cn(rowClass(active), 'pl-12 py-2 text-[13px]')}
                  >
                    <ChildIcon className="h-4 w-4 shrink-0" />
                    <span>{child.label}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )
    }

    return (
      <Link
        key={item.id}
        to={item.href ?? '#'}
        title={isCollapsed ? item.label : undefined}
        className={rowClass(isPathActive(location.pathname, item.href))}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        {!isCollapsed && <span className="flex-1">{item.label}</span>}
        {!isCollapsed && (badges[item.id] ?? 0) > 0 && (
          <span className="rounded-full bg-brand-light px-2 py-0.5 text-xs font-semibold text-brand-dark">
            {badges[item.id]}
          </span>
        )}
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-50 flex h-screen flex-col bg-brand-dark text-brand-cream transition-all duration-300',
        isCollapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Nom de l'application, aligné sur la hauteur de la barre du haut */}
      <div className="flex h-16 shrink-0 items-center justify-center border-b border-white/10">
        <span className="text-lg font-bold tracking-[0.2em] text-white">
          {isCollapsed ? 'T' : 'TERRASO'}
        </span>
      </div>

      {/* Profil de l'utilisateur connecté */}
      <div className="flex shrink-0 flex-col items-center gap-2 border-b border-white/10 px-4 py-5">
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-brand-light font-semibold text-brand-dark',
            isCollapsed ? 'h-10 w-10 text-sm' : 'h-16 w-16 text-xl'
          )}
        >
          {initiales(userName)}
        </div>
        {!isCollapsed && (
          <div className="text-center">
            <p className="text-sm font-semibold text-white">{userName}</p>
            {userLabel && <p className="text-xs text-brand-cream/60">{userLabel}</p>}
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-3">
        {menuItems.map(renderItem)}
      </nav>

      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          title={isCollapsed ? 'Déconnexion' : undefined}
          className={cn(
            'flex shrink-0 items-center gap-3 bg-brand-strong px-5 py-4 text-sm font-medium text-white transition-colors hover:bg-brand',
            isCollapsed && 'justify-center px-0'
          )}
        >
          <LogOut className="h-[18px] w-[18px]" />
          {!isCollapsed && <span>Déconnexion</span>}
        </button>
      )}
    </aside>
  )
}
