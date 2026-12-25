import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LogIn, UserCheck, ShieldAlert } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { StatCard } from '@/components/shared/StatCard'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { Pager, champFiltre } from '@/components/shared/Pager'
import { Badge } from '@/components/ui/badge'
import apiFetch from '@/shared/services/api'
import { appareil, dateHeure } from '@/lib/affichage'

interface Connexion {
  id: string
  identifiant: string
  user_nom: string | null
  user_email: string | null
  company_name: string | null
  evenement: 'connexion' | 'echec' | 'deconnexion'
  motif_echec_label: string
  source: 'dashboard' | 'application'
  ip_address: string | null
  user_agent: string
  created_at: string
}

interface Stats {
  connexions_aujourdhui: number
  utilisateurs_actifs_aujourdhui: number
  echecs_24h: number
  alertes: { identifiant: string; tentatives: number; ips: string[] }[]
  seuil_alerte: number
  fenetre_alerte_minutes: number
}

const TAILLE = 25

const SOURCES: Record<string, string> = {
  dashboard: 'Site web',
  application: 'Application mobile',
}

function Evenement({ c }: { c: Connexion }) {
  if (c.evenement === 'connexion') {
    return <Badge variant="outline" className="border-emerald-300 text-emerald-700">Connexion réussie</Badge>
  }
  if (c.evenement === 'deconnexion') {
    return <Badge variant="secondary">Déconnexion</Badge>
  }
  return (
    <span className="flex flex-col gap-0.5">
      <Badge variant="outline" className="w-fit border-red-300 text-red-700">Échec</Badge>
      <span className="text-xs text-red-700">{c.motif_echec_label}</span>
    </span>
  )
}

export default function ConnexionsPage() {
  const [params] = useSearchParams()
  const [evenement, setEvenement] = useState(params.get('evenement') || '')
  const [compagnie, setCompagnie] = useState('')
  const [recherche, setRecherche] = useState('')
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const [page, setPage] = useState(1)

  const [stats, setStats] = useState<Stats | null>(null)
  const [compagnies, setCompagnies] = useState<{ id: string; name: string }[]>([])
  const [lignes, setLignes] = useState<Connexion[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    apiFetch('/iam/connexion-logs/stats/').then(setStats).catch(() => setStats(null))
    apiFetch('/iam/companies/')
      .then(d => setCompagnies(Array.isArray(d) ? d : d.results || []))
      .catch(() => setCompagnies([]))
  }, [])

  // La recherche attend une courte pause dans la frappe avant d'interroger le serveur.
  useEffect(() => {
    const minuteur = setTimeout(() => {
      const q = new URLSearchParams({ page: String(page), taille: String(TAILLE) })
      if (evenement) q.set('evenement', evenement)
      if (compagnie) q.set('company', compagnie)
      if (recherche.trim()) q.set('search', recherche.trim())
      if (debut) q.set('date_debut', debut)
      if (fin) q.set('date_fin', fin)
      setLoading(true)
      apiFetch(`/iam/connexion-logs/?${q}`)
        .then(d => {
          setLignes(d.results || [])
          setTotal(d.count || 0)
          setErreur(null)
        })
        .catch(e => setErreur(e.message))
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(minuteur)
  }, [evenement, compagnie, recherche, debut, fin, page])

  // Tout changement de filtre ramène à la première page.
  const filtre = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Historique des connexions</h1>
          <p className="mt-1 text-sm text-slate-600">
            Qui s'est connecté, quand, depuis quel appareil, et les tentatives qui ont échoué.
            Les données sont conservées 12 mois.
          </p>
        </div>

        {stats && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard title="Connexions aujourd'hui" value={stats.connexions_aujourdhui} icon={<LogIn />} />
            <StatCard title="Personnes connectées aujourd'hui" value={stats.utilisateurs_actifs_aujourdhui} icon={<UserCheck />} />
            <StatCard
              title="Échecs (24 dernières heures)"
              value={stats.echecs_24h}
              icon={<ShieldAlert />}
              color={stats.alertes.length ? 'red' : 'blue'}
            />
          </div>
        )}

        {stats && stats.alertes.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-semibold">Tentatives suspectes</p>
            <p className="mb-2 text-xs">
              Au moins {stats.seuil_alerte} échecs en {stats.fenetre_alerte_minutes} minutes sur le même compte :
              quelqu'un essaie peut-être de deviner le mot de passe.
            </p>
            <ul className="space-y-1">
              {stats.alertes.map(a => (
                <li key={a.identifiant}>
                  <strong>{a.identifiant}</strong> : {a.tentatives} essais
                  {a.ips.length > 0 && <> depuis {a.ips.join(', ')}</>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Panel
          title="Toutes les connexions"
          bodyClassName="p-0"
          action={loading ? <span className="text-xs text-slate-400">Chargement…</span> : undefined}
        >
          <div className="flex flex-wrap items-end gap-3 border-b border-[#EFE7DE] px-5 py-4">
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Type
              <select className={champFiltre} value={evenement} onChange={e => filtre(setEvenement)(e.target.value)}>
                <option value="">Tous</option>
                <option value="connexion">Connexions réussies</option>
                <option value="echec">Échecs</option>
                <option value="deconnexion">Déconnexions</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Compagnie
              <select className={champFiltre} value={compagnie} onChange={e => filtre(setCompagnie)(e.target.value)}>
                <option value="">Toutes</option>
                {compagnies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Rechercher
              <input
                className={`${champFiltre} w-64`}
                placeholder="E-mail ou adresse IP"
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
                  <th className="px-3 py-2 font-medium">Personne</th>
                  <th className="px-3 py-2 font-medium">Compagnie</th>
                  <th className="px-3 py-2 font-medium">Résultat</th>
                  <th className="px-3 py-2 font-medium">Depuis</th>
                  <th className="px-3 py-2 font-medium">Appareil</th>
                  <th className="px-5 py-2 font-medium" title="Adresse réseau de l'appareil">Adresse IP</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map(c => (
                  <tr key={c.id} className="border-t border-[#EFE7DE] align-top">
                    <td className="whitespace-nowrap px-5 py-2.5 text-slate-600">{dateHeure(c.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-brand-ink">{c.user_nom || c.identifiant || '(vide)'}</p>
                      {c.user_nom && <p className="text-xs text-slate-500">{c.user_email || c.identifiant}</p>}
                      {!c.user_nom && c.evenement === 'echec' && <p className="text-xs text-slate-500">Compte introuvable</p>}
                    </td>
                    <td className="px-3 py-2.5">{c.company_name || <span className="text-slate-400">Plateforme</span>}</td>
                    <td className="px-3 py-2.5"><Evenement c={c} /></td>
                    <td className="px-3 py-2.5">{SOURCES[c.source] || c.source}</td>
                    <td className="px-3 py-2.5">{appareil(c.user_agent)}</td>
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600">{c.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && lignes.length === 0 && <PanelEmpty>Aucune connexion ne correspond à ces filtres.</PanelEmpty>}
          </div>

          <Pager page={page} total={total} taille={TAILLE} onChange={setPage} />
        </Panel>
      </div>
    </AdminLayout>
  )
}
