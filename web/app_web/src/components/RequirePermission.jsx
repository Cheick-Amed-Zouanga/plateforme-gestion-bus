import { Navigate } from 'react-router-dom'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import { canAccessPath, firstAccessiblePath } from '@/app/navigation'

/**
 * Garde de permissions IAM d'une page du dashboard.
 * Les règles (permissions, pages réservées aux compagnies) viennent de
 * src/app/navigation.ts, comme le menu : une page invisible dans le menu
 * n'est pas non plus ouvrable par URL. En cas de refus, on redirige
 * silencieusement vers la première page autorisée.
 */
function RequirePermission({ path, children }) {
  const { isSuperAdmin, permissions, handleLogout } = useDashboardUser()
  const access = { isSuperAdmin, permissions }

  if (canAccessPath(path, access)) {
    return children
  }

  const fallback = firstAccessiblePath(access)
  if (fallback && fallback !== path) {
    return <Navigate to={fallback} replace />
  }

  // Aucune page accessible : compte sans rôle ou sans permission.
  return (
    <AdminLayout>
      <Card className="flex flex-col items-center justify-center gap-4 p-16 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Aucun espace disponible</h2>
        <p className="max-w-md text-sm text-slate-500">
          Votre compte n&apos;a encore aucun rôle sur la plateforme.
          Contactez l&apos;administrateur de votre compagnie.
        </p>
        <Button variant="outline" onClick={handleLogout}>Se déconnecter</Button>
      </Card>
    </AdminLayout>
  )
}

export default RequirePermission
