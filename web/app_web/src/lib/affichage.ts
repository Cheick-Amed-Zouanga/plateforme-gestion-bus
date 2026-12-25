/**
 * Mise en forme des données pour l'affichage, en langage courant.
 */

/** « 25/12/2026 à 14:32 » */
export function dateHeure(iso: string): string {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », sinon la date. */
export function ilYA(iso: string): string {
  const secondes = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (secondes < 60) return "à l'instant"
  const minutes = Math.round(secondes / 60)
  if (minutes < 60) return `il y a ${minutes} min`
  const heures = Math.round(minutes / 60)
  if (heures < 24) return `il y a ${heures} h`
  return dateHeure(iso)
}

/** « 1 250 000 F CFA » */
export function montant(valeur: number): string {
  return `${Math.round(valeur).toLocaleString('fr-FR')} F CFA`
}

/** Décrit le navigateur et l'appareil à partir du « user agent » envoyé par le navigateur. */
export function appareil(userAgent: string | null | undefined): string {
  const ua = userAgent || ''
  if (!ua) return 'Inconnu'
  if (/^Dart\//.test(ua) || /okhttp/i.test(ua)) return 'Application mobile'

  const navigateur =
    /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Navigateur'
  const systeme =
    /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iPhone'
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux'
    : ''
  return systeme ? `${navigateur} sur ${systeme}` : navigateur
}
