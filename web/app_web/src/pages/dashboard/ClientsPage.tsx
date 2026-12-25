import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { Pager, champFiltre } from '@/components/shared/Pager'
import apiFetch from '@/shared/services/api'
import { dateHeure } from '@/lib/affichage'

interface Client {
  id: number
  nom: string
  email: string
  telephone: string
  nb_reservations: number
  derniere_reservation: string | null
}

const TAILLE = 25

export default function ClientsPage() {
  const navigate = useNavigate()
  const [recherche, setRecherche] = useState('')
  const [page, setPage] = useState(1)
  const [clients, setClients] = useState<Client[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    const minuteur = setTimeout(() => {
      const q = new URLSearchParams({ page: String(page) })
      if (recherche.trim()) q.set('search', recherche.trim())
      setLoading(true)
      apiFetch(`/sav/clients/?${q}`)
        .then(d => {
          setClients(d.results || [])
          setTotal(d.count || 0)
          setErreur(null)
        })
        .catch(e => setErreur(e.message))
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(minuteur)
  }, [recherche, page])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Clients</h1>
          <p className="mt-1 text-sm text-slate-600">
            Les personnes qui ont réservé chez votre compagnie. Cliquez sur un client pour voir
            toutes ses réservations et leur état. Consultation uniquement.
          </p>
        </div>

        <Panel
          title={`${total} client${total > 1 ? 's' : ''}`}
          bodyClassName="p-0"
          action={loading ? <span className="text-xs text-slate-400">Chargement…</span> : undefined}
        >
          <div className="border-b border-[#EFE7DE] px-5 py-4">
            <label className="relative block max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className={`${champFiltre} w-full pl-9`}
                placeholder="Nom, téléphone, e-mail ou numéro de billet"
                value={recherche}
                onChange={e => {
                  setRecherche(e.target.value)
                  setPage(1)
                }}
              />
            </label>
          </div>

          {erreur && <p className="px-5 py-4 text-sm text-red-700">{erreur}</p>}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-brand-cream text-left text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-2 font-medium">Nom</th>
                  <th className="px-3 py-2 font-medium">Téléphone</th>
                  <th className="px-3 py-2 font-medium">E-mail</th>
                  <th className="px-3 py-2 text-right font-medium">Réservations</th>
                  <th className="px-5 py-2 font-medium">Dernière réservation</th>
                </tr>
              </thead>
              <tbody>
                {clients.map(c => (
                  <tr
                    key={c.id}
                    className="cursor-pointer border-t border-[#EFE7DE] hover:bg-brand-cream/60"
                    onClick={() => navigate(`/dashboard/service-client/clients/${c.id}`)}
                  >
                    <td className="px-5 py-2.5 font-medium text-brand-ink">{c.nom}</td>
                    <td className="px-3 py-2.5">{c.telephone || '—'}</td>
                    <td className="px-3 py-2.5">{c.email || '—'}</td>
                    <td className="px-3 py-2.5 text-right">{c.nb_reservations}</td>
                    <td className="px-5 py-2.5 text-slate-600">
                      {c.derniere_reservation ? dateHeure(c.derniere_reservation) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && clients.length === 0 && (
              <PanelEmpty>{recherche ? 'Aucun client ne correspond à cette recherche.' : 'Aucun client pour le moment.'}</PanelEmpty>
            )}
          </div>

          <Pager page={page} total={total} taille={TAILLE} onChange={setPage} />
        </Panel>
      </div>
    </AdminLayout>
  )
}
