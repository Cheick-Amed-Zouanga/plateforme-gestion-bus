import { Dashboard } from "@/features/admin/pages/Dashboard"
import { SuperAdminDashboard } from "@/features/admin/pages/SuperAdminDashboard"
import { useDashboardUser } from "@/shared/hooks/useDashboardUser"

/**
 * Page d'accueil du tableau de bord : affiche la version adaptée au rôle.
 * Super Admin : vue plateforme. Les autres rôles auront chacun la leur ;
 * en attendant, ils gardent le tableau de bord général.
 */
export default function DashboardHome() {
  const { isSuperAdmin, userRole, userEmail, handleLogout } = useDashboardUser()

  if (isSuperAdmin) {
    return <SuperAdminDashboard />
  }

  return <Dashboard userRole={userRole} userEmail={userEmail} onLogout={handleLogout} />
}
