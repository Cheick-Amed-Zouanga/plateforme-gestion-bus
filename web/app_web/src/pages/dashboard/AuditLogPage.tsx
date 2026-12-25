import { Fragment, useEffect, useState } from 'react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { Pager, champFiltre } from '@/components/shared/Pager'
import { Badge } from '@/components/ui/badge'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import apiFetch from '@/shared/services/api'
import { dateHeure } from '@/lib/affichage'

type Valeurs = Record<string, unknown> | null

interface Action {
  id: string
  user_email: string | null
  company_name: string | null
  action: string
  resource_type: string
  resource_name: string
  description: string
  old_values: Valeurs
  new_values: Valeurs
  created_at: string
}

const TAILLE = 25

const ACTIONS: Record<string, { label: string; className: string }> = {
  create: { label: 'Création', className: 'border-emerald-300 text-emerald-700' },
  update: { label: 'Modification', className: 'border-amber-300 text-amber-800' },
  delete: { label: 'Suppression', className: 'border-red-300 text-red-700' },
  permission_change: { label: 'Droits modifiés', className: 'border-amber-300 text-amber-800' },
  role_change: { label: 'Rôle modifié', className: 'border-amber-300 text-amber-800' },
  login: { label: 'Connexion', className: 'border-slate-300 text-slate-600' },
  logout: { label: 'Déconnexion', className: 'border-slate-300 text-slate-600' },
}

/** Types d'éléments : valeur enregistrée -> libellé affiché. */
const ELEMENTS: Record<string, string> = {
  User: 'Utilisateur',
  Role: 'Rôle',
  Company: 'Compagnie',
  Gare: 'Gare',
  Bus: 'Bus',
  Ligne: 'Ligne',
  Horaire: 'Horaire',
  Trajet: 'Départ',
  Tarif: 'Prix de billet',
  Billet: 'Billet',
  Incident: 'Incident',
  'Rapport de trajet': 'Rapport de trajet',
  'Réclamation SAV': 'Réclamation client',
}

/** Noms de champs techniques -> mots simples (les autres sont mis en forme automatiquement). */
const CHAMPS: Record<string, string> = {
  capacite: 'Capacité', prix: 'Prix', statut: 'Statut', statut_billet: 'État du billet',
  statut_paiement: 'Paiement', mode_paiement: 'Moyen de paiement', actif: 'Actif', active: 'Active',
  is_active: 'Actif', immatriculation: 'Immatriculation', type_bus: 'Type de bus', heure_depart: 'Heure de départ',
  heure_arrivee: "Heure d'arrivée", date_depart: 'Date de départ', nom: 'Nom', name: 'Nom', code: 'Code',
  bus_id: 'Bus', ligne_id: 'Ligne', controleur_id: 'Contrôleur', email: 'E-mail', phone: 'Téléphone',
  first_name: 'Prénom', last_name: 'Nom', city: 'Ville', address: 'Adresse', jours: 'Jours',
}

function nomChamp(cle: string): string {
  if (CHAMPS[cle]) return CHAMPS[cle]
  const texte = cle.replace(/_id$/, '').replace(/_/g, ' ')
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

function valeur(v: unknown): string {
  if (v === null || v === undefined || v === '') return '(vide)'
  if (v === true) return 'Oui'
  if (v === false) return 'Non'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** Liste « champ : avant → après » pour une modification. */
function Changements({ avant, apres }: { avant: Valeurs; apres: Valeurs }) {
  const cles = Object.keys(apres || avant || {}).filter(k => !['id', 'password'].includes(k))
  if (cles.length === 0) return <p className="text-xs text-slate-500">Aucun détail enregistré.</p>
  return (
    <ul className="grid gap-1 text-xs sm:grid-cols-2">
      {cles.map(k => (
        <li key={k}>
          <span className="font-medium text-brand-ink">{nomChamp(k)}</span> :{' '}
          {avant && apres ? (
            <>
              <span className="text-red-700 line-through">{valeur(avant[k])}</span>
              {' → '}
              <span className="text-emerald-700">{valeur(apres[k])}</span>
            </>
          ) : (
            <span className="text-slate-700">{valeur((apres || avant)?.[k])}</span>
          )}
        </li>
      ))}
    </ul>
  )
}

export default function AuditLogPage() {
  const { isSuperAdmin } = useDashboardUser()
  const [action, setAction] = useState('')
  const [element, setElement] = useState('')
  const [compagnie, setCompagnie] = useState('')
  const [recherche, setRecherche] = useState('')
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [page, setPage] = useState(1)
  const [ouvert, setOuvert] = useState<string | null>(null)

  const [compagnies, setCompagnies] = useState<{ id: string; name: string }[]>([])
  const [lignes, setLignes] = useState<Action[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    if (!isSuperAdmin) return
    apiFetch('/iam/companies/')
      .then(d => setCompagnies(Array.isArray(d) ? d : d.results || []))
      .catch(() => setCompagnies([]))
  }, [isSuperAdmin])

  useEffect(() => {
    const minuteur = setTimeout(() => {
      const q = new URLSearchParams({ page: String(page), taille: String(TAILLE) })
      if (action) q.set('action', action)
      if (element) q.set('resource_type', element)
      if (compagnie) q.set('company', compagnie)
      if (recherche.trim()) q.set('search', recherche.trim())
      if (debut) q.set('date_debut', debut)
      if (fin) q.set('date_fin', fin)
      setLoading(true)
      apiFetch(`/iam/audit-logs/?${q}`)
        .then(d => {
          setLignes(d.results || [])
          setTotal(d.count || 0)
          setErreur(null)
        })
        .catch(e => setErreur(e.message))
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(minuteur)
  }, [action, element, compagnie, recherche, debut, fin, page])

  const filtre = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Historique des actions</h1>
          <p className="mt-1 text-sm text-slate-600">
            Qui a créé, modifié ou supprimé quoi, et quand.
            {isSuperAdmin ? ' Toutes les compagnies sont visibles.' : ' Seules les actions de votre compagnie sont visibles.'}
            {' '}Cliquez sur une ligne pour voir le détail des changements.
          </p>
        </div>

        <Panel
          title="Toutes les actions"
          bodyClassName="p-0"
          action={loading ? <span className="text-xs text-slate-400">Chargement…</span> : undefined}
        >
          <div className="flex flex-wrap items-end gap-3 border-b border-[#EFE7DE] px-5 py-4">
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Action
              <select className={champFiltre} value={action} onChange={e => filtre(setAction)(e.target.value)}>
                <option value="">Toutes</option>
                <option value="create">Créations</option>
                <option value="update">Modifications</option>
                <option value="delete">Suppressions</option>
                <option value="permission_change">Droits modifiés</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Élément
              <select className={champFiltre} value={element} onChange={e => filtre(setElement)(e.target.value)}>
                <option value="">Tous</option>
                {Object.entries(ELEMENTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            {isSuperAdmin && (
              <label className="flex flex-col gap-1 text-xs text-slate-600">
                Compagnie
                <select className={champFiltre} value={compagnie} onChange={e => filtre(setCompagnie)(e.target.value)}>
                  <option value="">Toutes</option>
                  {compagnies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Rechercher
              <input
                className={`${champFiltre} w-64`}
                placeholder="Nom, e-mail, description…"
                value={recherche}
                onChange={e => filtre(setRecherche)(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Du
              <input type="date" className={champFiltre} value={debut} onChange={e => filtre(setDebut)(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Au
              <input type="date" className={champFiltre} value={fin} onChange={e => filtre(setFin)(e.target.value)} />
            </label>
          </div>

          {erreur && <p className="px-5 py-4 text-sm text-red-700">{erreur}</p>}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-brand-cream text-left text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Qui</th>
                  {isSuperAdmin && <th className="px-3 py-2 font-medium">Compagnie</th>}
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-3 py-2 font-medium">Élément</th>
                  <th className="px-5 py-2 font-medium">Détail</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map(a => {
                  const act = ACTIONS[a.action] || { label: a.action, className: '' }
                  const estOuvert = ouvert === a.id
                  return (
                    <Fragment key={a.id}>
                      <tr
                        className="cursor-pointer border-t border-[#EFE7DE] align-top hover:bg-brand-cream/60"
                        onClick={() => setOuvert(estOuvert ? null : a.id)}
                      >
                        <td className="whitespace-nowrap px-5 py-2.5 text-slate-600">{dateHeure(a.created_at)}</td>
                        <td className="px-3 py-2.5">{a.user_email || <span className="text-slate-400">Système</span>}</td>
                        {isSuperAdmin && (
                          <td className="px-3 py-2.5">{a.company_name || <span className="text-slate-400">Plateforme</span>}</td>
                        )}
                        <td className="px-3 py-2.5">
                          <Badge variant="outline" className={act.className}>{act.label}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-brand-ink">{ELEMENTS[a.resource_type] || a.resource_type}</p>
                          <p className="text-xs text-slate-500">{a.resource_name}</p>
                        </td>
                        <td className="px-5 py-2.5 text-slate-700">{a.description}</td>
                      </tr>
                      {estOuvert && (
                        <tr className="bg-brand-cream/40">
                          <td colSpan={isSuperAdmin ? 6 : 5} className="px-5 py-3">
                            <Changements avant={a.old_values} apres={a.new_values} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {!loading && lignes.length === 0 && <PanelEmpty>Aucune action ne correspond à ces filtres.</PanelEmpty>}
          </div>

          <Pager page={page} total={total} taille={TAILLE} onChange={setPage} />
        </Panel>
      </div>
    </AdminLayout>
  )
}
