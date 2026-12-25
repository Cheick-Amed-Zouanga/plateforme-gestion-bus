import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Users, Ticket, LogIn, ShieldAlert } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { StatCard } from '@/components/shared/StatCard'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { Badge } from '@/components/ui/badge'
import apiFetch from '@/shared/services/api'
import { appareil, ilYA, montant } from '@/lib/affichage'

interface LigneCompagnie {
  id: string
  nom: string
  active: boolean
  gares: number
  employes: number
  billets_30j: number
  recettes_30j: number
  a_configurer: string[]
}

interface StatsPlateforme {
  totaux: {
    compagnies: number
    compagnies_actives: number
    gares: number
    employes: number
    clients: number
    billets_30j: number
    recettes_30j: number
  }
  compagnies: LigneCompagnie[]
  a_configurer: LigneCompagnie[]
}

interface StatsConnexions {
  connexions_aujourdhui: number
  utilisateurs_actifs_aujourdhui: number
  echecs_24h: number
  alertes: { identifiant: string; tentatives: number }[]
}

interface Connexion {
  id: string
  identifiant: string
  user_nom: string | null
  company_name: string | null
  motif_echec_label: string
  ip_address: string | null
  user_agent: string
  created_at: string
}

interface Action {
  id: string
  user_email: string | null
  company_name: string | null
  description: string
  resource_type: string
  resource_name: string
  created_at: string
}

function liste<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  return ((data as { results?: T[] })?.results) ?? []
}

export function SuperAdminDashboard() {
  const [plateforme, setPlateforme] = useState<StatsPlateforme | null>(null)
  const [connexions, setConnexions] = useState<StatsConnexions | null>(null)
  const [recentes, setRecentes] = useState<Connexion[]>([])
  const [echecs, setEchecs] = useState<Connexion[]>([])
  const [actions, setActions] = useState<Action[]>([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      apiFetch('/iam/plateforme/stats/'),
      apiFetch('/iam/connexion-logs/stats/').catch(() => null),
      apiFetch('/iam/connexion-logs/?evenement=connexion&page=1&taille=6').catch(() => null),
      apiFetch('/iam/connexion-logs/?evenement=echec&page=1&taille=6').catch(() => null),
      apiFetch('/iam/audit-logs/?page=1&taille=6').catch(() => null),
    ])
      .then(([p, c, r, e, a]) => {
        setPlateforme(p)
        setConnexions(c)
        setRecentes(liste<Connexion>(r))
        setEchecs(liste<Connexion>(e))
        setActions(liste<Action>(a))
      })
      .catch(err => setErreur(err.message))
      .finally(() => setLoading(false))
  }, [])

  const aujourdhui = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Tableau de bord de la plateforme</h1>
          <p className="mt-1 text-sm capitalize text-slate-600">{aujourdhui}</p>
        </div>

        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</div>
        )}

        {connexions && connexions.alertes.length > 0 && (
          <Link
            to="/dashboard/iam/connexions?evenement=echec"
            className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 hover:bg-red-100"
          >
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>
              <strong>Tentatives de connexion suspectes</strong> sur{' '}
              {connexions.alertes.map(a => `${a.identifiant} (${a.tentatives} essais)`).join(', ')}.
              Cliquez pour voir le détail.
            </span>
          </Link>
        )}

        {loading || !plateforme ? (
          <p className="py-16 text-center text-slate-500">Chargement…</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Compagnies"
                value={plateforme.totaux.compagnies}
                description={`${plateforme.totaux.compagnies_actives} actives · ${plateforme.totaux.gares} gares`}
                icon={<Building2 />}
              />
              <StatCard
                title="Employés"
                value={plateforme.totaux.employes}
                description={`${plateforme.totaux.clients} clients inscrits`}
                icon={<Users />}
              />
              <StatCard
                title="Billets vendus (30 jours)"
                value={plateforme.totaux.billets_30j}
                description={montant(plateforme.totaux.recettes_30j)}
                icon={<Ticket />}
              />
              <StatCard
                title="Connexions aujourd'hui"
                value={connexions?.connexions_aujourdhui ?? '—'}
                description={connexions ? `${connexions.echecs_24h} échec(s) en 24 h` : undefined}
                icon={<LogIn />}
              />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Panel title="Compagnies" moreHref="/dashboard/settings/company" className="xl:col-span-2" bodyClassName="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-brand-cream text-left text-xs text-slate-600">
                      <tr>
                        <th className="px-5 py-2 font-medium">Compagnie</th>
                        <th className="px-3 py-2 text-right font-medium">Gares</th>
                        <th className="px-3 py-2 text-right font-medium">Employés</th>
                        <th className="px-3 py-2 text-right font-medium">Billets (30 j)</th>
                        <th className="px-3 py-2 text-right font-medium">Recettes (30 j)</th>
                        <th className="px-5 py-2 font-medium">État</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plateforme.compagnies.map(c => (
                        <tr key={c.id} className="border-t border-[#EFE7DE]">
                          <td className="px-5 py-2.5 font-medium text-brand-ink">{c.nom}</td>
                          <td className="px-3 py-2.5 text-right">{c.gares}</td>
                          <td className="px-3 py-2.5 text-right">{c.employes}</td>
                          <td className="px-3 py-2.5 text-right">{c.billets_30j}</td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">{montant(c.recettes_30j)}</td>
                          <td className="px-5 py-2.5">
                            {!c.active ? (
                              <Badge variant="secondary">Suspendue</Badge>
                            ) : c.a_configurer.length ? (
                              <Badge variant="outline" className="border-amber-300 text-amber-800">À configurer</Badge>
                            ) : (
                              <Badge variant="outline" className="border-emerald-300 text-emerald-700">Active</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {plateforme.compagnies.length === 0 && <PanelEmpty>Aucune compagnie pour le moment.</PanelEmpty>}
                </div>
              </Panel>

              <Panel title="Compagnies à configurer" moreHref="/dashboard/settings/company">
                {plateforme.a_configurer.length === 0 ? (
                  <PanelEmpty>Toutes les compagnies sont prêtes à fonctionner.</PanelEmpty>
                ) : (
                  <ul className="space-y-3">
                    {plateforme.a_configurer.map(c => (
                      <li key={c.id} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                        <p className="text-sm font-medium text-brand-ink">{c.nom}</p>
                        <p className="text-xs text-amber-800">{c.a_configurer.join(' · ')}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Panel title="Connexions récentes" moreHref="/dashboard/iam/connexions?evenement=connexion" bodyClassName="py-2">
                {recentes.length === 0 ? (
                  <PanelEmpty>Aucune connexion enregistrée.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[#EFE7DE]">
                    {recentes.map(c => (
                      <li key={c.id} className="py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium text-brand-ink">{c.user_nom || c.identifiant}</span>
                          <span className="shrink-0 text-xs text-slate-500">{ilYA(c.created_at)}</span>
                        </div>
                        <p className="truncate text-xs text-slate-500">
                          {c.company_name || 'Plateforme'} · {appareil(c.user_agent)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Tentatives échouées" moreHref="/dashboard/iam/connexions?evenement=echec" bodyClassName="py-2">
                {echecs.length === 0 ? (
                  <PanelEmpty>Aucune tentative échouée.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[#EFE7DE]">
                    {echecs.map(c => (
                      <li key={c.id} className="py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium text-brand-ink">{c.identifiant || '(vide)'}</span>
                          <span className="shrink-0 text-xs text-slate-500">{ilYA(c.created_at)}</span>
                        </div>
                        <p className="truncate text-xs text-red-700">
                          {c.motif_echec_label}
                          {c.ip_address && <span className="text-slate-500"> · adresse {c.ip_address}</span>}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Dernières actions" moreHref="/dashboard/iam/audit-logs" bodyClassName="py-2">
                {actions.length === 0 ? (
                  <PanelEmpty>Aucune action enregistrée.</PanelEmpty>
                ) : (
                  <ul className="divide-y divide-[#EFE7DE]">
                    {actions.map(a => (
                      <li key={a.id} className="py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm text-brand-ink">{a.description || `${a.resource_type} : ${a.resource_name}`}</span>
                          <span className="shrink-0 text-xs text-slate-500">{ilYA(a.created_at)}</span>
                        </div>
                        <p className="truncate text-xs text-slate-500">
                          {a.user_email || 'Système'} · {a.company_name || 'Plateforme'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  )
}
