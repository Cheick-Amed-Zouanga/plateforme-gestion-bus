import React, { useState } from 'react'
import { Sidebar } from './Sidebar'
import type { SidebarProps } from './Sidebar'
import { TopBar } from './TopBar'
import type { TopBarProps } from './TopBar'
import { useNavigate } from 'react-router-dom'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import { useMessagesNonLus } from '@/shared/hooks/useMessagesNonLus'

export interface AdminLayoutProps extends SidebarProps, Omit<TopBarProps, 'onToggleSidebar'> {
  children?: React.ReactNode
}

export function AdminLayout({
  children,
  userRole: userRoleProp,
  userPermissions: userPermissionsProp,
  onLogout: onLogoutProp,
  userEmail: userEmailProp,
  selectedGare,
  gares,
  onGareChange,
  notifications,
}: AdminLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const dash = useDashboardUser()
  const navigate = useNavigate()

  const userRole = userRoleProp ?? dash.userRole
  const userPermissions = userPermissionsProp ?? dash.permissions
  const onLogout = onLogoutProp ?? dash.handleLogout
  const userEmail = userEmailProp ?? dash.userEmail
  let storedUser: { first_name?: string; last_name?: string; roles?: { name?: string }[] } = {}
  try {
    storedUser = JSON.parse(localStorage.getItem('user') || '{}')
  } catch { /* localStorage corrompu */ }

  const userLabel =
    userRole === 'super_admin' ? 'Super Admin' : storedUser.roles?.[0]?.name || 'Manager'
  const userName =
    [storedUser.first_name, storedUser.last_name].filter(Boolean).join(' ') ||
    (userEmail || '').split('@')[0]

  // Messages internes non lus : affichés sur la cloche et dans le menu
  const messagerie = !dash.isSuperAdmin && userPermissions.includes('messagerie.read')
  const nonLus = useMessagesNonLus(messagerie)

  return (
    <div className="min-h-screen bg-brand-cream">
      <Sidebar
        userRole={userRole}
        userPermissions={userPermissions}
        userName={userName}
        userLabel={userLabel}
        onLogout={onLogout}
        isCollapsed={sidebarCollapsed}
        badges={{ messages: nonLus }}
      />

      <TopBar
        userEmail={userEmail}
        userLabel={userLabel}
        selectedGare={selectedGare}
        gares={gares}
        onGareChange={onGareChange}
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        notifications={notifications ?? nonLus}
        onNotificationsClick={messagerie ? () => navigate('/dashboard/messages') : undefined}
        sidebarCollapsed={sidebarCollapsed}
      />

      <main
        className={`transition-all duration-300 ${
          sidebarCollapsed ? 'ml-20' : 'ml-64'
        } mt-16 p-6`}
      >
        {children}
      </main>
    </div>
  )
}
