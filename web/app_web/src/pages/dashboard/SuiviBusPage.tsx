import { useCallback, useEffect, useState } from 'react'
import { Bus, Navigation, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { StatCard } from '@/components/shared/StatCard'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { champFiltre } from '@/components/shared/Pager'
import { Badge } from '@/components/ui/badge'
import { CarteBus, positionDuBus } from '@/components/shared/CarteBus'
import type { DepartSurCarte } from '@/components/shared/CarteBus'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import apiFetch from '@/shared/services/api'
import { ilYA } from '@/lib/affichage'

interface Depart extends DepartSurCarte {
  id: number
  depart_prevu: string
  arrivee_prevue: string | null
  statut: 'PLANIFIE' | 'EN_COURS' | 'TERMINE' | 'ANNULE'
  en_retard: boolean
  ligne: { code: string; nom: string }
  trajet: string
  bus: { immatriculation: string; type: string; capacite: number }
  controleur: string | null
  passagers: number
  embarques: number
  arrets_total: number
  escales_passees: number
  prochaine_escale: string | null
}

const RAFRAICHISSEMENT_MS = 60_000

function heure(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function Etat({ d }: { d: Depart }) {
  if (d.statut === 'ANNULE') return <Badge variant="secondary">Annulé</Badge>
  if (d.statut === 'TERMINE') return <Badge variant="outline" className="border-slate-300 text-slate-600">Arrivé</Badge>
  if (d.en_retard) return <Badge variant="outline" className="border-red-300 text-red-700">En retard</Badge>
  if (d.statut === 'EN_COURS') return <Badge variant="outline" className="border-emerald-300 text-emerald-700">En route</Badge>
  return <Badge variant="outline" className="border-amber-300 text-amber-800">Prévu</Badge>
}

/** Où est le bus, en une phrase. */
function Position({ d }: { d: Depart }) {
  if (d.position_gps) {
    const { vitesse_kmh, enregistree_le } = d.position_gps
    const recent = positionDuBus(d)?.precision === 'gps'
    return (
      <div>
        <p className={recent ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
          {recent ? 'En direct (GPS)' : 'Signal GPS perdu'}
        </p>
        <p className="text-xs text-slate-500">
          {recent ? 'Position reçue' : 'Dernière position'} {ilYA(enregistree_le)}
          {recent && vitesse_kmh !== null && ` · ${Math.round(vitesse_kmh)} km/h`}
          {d.derniere_escale && ` · passé à ${d.derniere_escale.ville}`}
        </p>
      </div>
    )
  }
  if (d.statut === 'PLANIFIE') return <span className="text-slate-500">À la gare de départ</span>
  if (d.statut === 'TERMINE') return <span className="text-slate-500">Arrivé à destination</span>
  if (d.statut === 'ANNULE') return <span className="text-slate-400">—</span>
  if (d.derniere_escale) {
    return (
      <div>
        <p className="text-brand-ink">Passé à {d.derniere_escale.ville} {ilYA(d.derniere_escale.passee_le)}</p>
        <p className="text-xs text-slate-500">
          {d.prochaine_escale ? `Prochain arrêt : ${d.prochaine_escale}` : 'Dernier arrêt atteint'}
          {' · '}position approximative
        </p>
      </div>
    )
  }
  return <span className="text-slate-500">Parti, aucune escale signalée</span>
}

export default function SuiviBusPage() {
  const [jour, setJour] = useState(() => new Date().toLocaleDateString('en-CA')) // AAAA-MM-JJ local
  const [departs, setDeparts] = useState<Depart[]>([])
  const [majLe, setMajLe] = useState<Date | null>(null)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [choisi, setChoisi] = useState<number | null>(null)

  const charger = useCallback(() => {
    setLoading(true)
    apiFetch(`/transport/suivi-bus/?date=${jour}`)
      .then(d => {
        setDeparts(d.departs || [])
        setMajLe(new Date())
        setErreur(null)
      })
      .catch(e => setErreur(e.message))
      .finally(() => setLoading(false))
  }, [jour])

  useEffect(() => {
    charger()
    const minuteur = setInterval(charger, RAFRAICHISSEMENT_MS)
    return () => clearInterval(minuteur)
  }, [charger])

  const actifs = departs.filter(d => d.statut !== 'ANNULE')
  const enRoute = actifs.filter(d => d.statut === 'EN_COURS').length
  const enRetard = actifs.filter(d => d.en_retard).length
  const arrives = actifs.filter(d => d.statut === 'TERMINE').length

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-brand-ink">Suivi des bus</h1>
            <p className="mt-1 text-sm text-slate-600">
              Où en est chaque départ de la journée. Mise à jour automatique toutes les minutes. Cliquez sur un départ pour le voir sur la carte.
            </p>
          </div>
          <div className="flex items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              Jour
              <input type="date" className={champFiltre} value={jour} onChange={e => setJour(e.target.value)} />
            </label>
            <Button type="button" variant="outline" onClick={charger} disabled={loading}>
              <RefreshCw className={loading ? 'animate-spin' : ''} />
              Actualiser
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Départs prévus" value={actifs.length} icon={<Bus />} />
          <StatCard title="En route" value={enRoute} icon={<Navigation />} />
          <StatCard title="En retard" value={enRetard} icon={<AlertTriangle />} color={enRetard ? 'red' : 'blue'} />
          <StatCard title="Arrivés" value={arrives} icon={<CheckCircle2 />} />
        </div>

        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</div>
        )}

        <Panel title="Carte des bus" bodyClassName="p-0" action={<span className="text-xs text-slate-500">Pastille pleine : GPS en direct · pointillés : position approximative · rouge : en retard</span>}>
          <CarteBus departs={departs} choisi={choisi} />
        </Panel>

        <Panel
          title="Départs de la journée"
          bodyClassName="p-0"
          action={majLe && <span className="text-xs text-slate-400">Mis à jour à {majLe.toLocaleTimeString('fr-FR')}</span>}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-brand-cream text-left text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-2 font-medium">Départ</th>
                  <th className="px-3 py-2 font-medium">Trajet</th>
                  <th className="px-3 py-2 font-medium">Bus</th>
                  <th className="px-3 py-2 font-medium">Contrôleur</th>
                  <th className="px-3 py-2 font-medium">Passagers</th>
                  <th className="px-3 py-2 font-medium">Où est le bus</th>
                  <th className="px-5 py-2 font-medium">État</th>
                </tr>
              </thead>
              <tbody>
                {departs.map(d => (
                  <tr
                    key={d.id}
                    onClick={() => setChoisi(d.id)}
                    title="Afficher ce bus sur la carte"
                    className={cn('cursor-pointer border-t border-[#EFE7DE] align-top hover:bg-brand-cream/60', choisi === d.id && 'bg-brand-cream')}
                  >
                    <td className="whitespace-nowrap px-5 py-3">
                      <p className="font-semibold text-brand-ink">{heure(d.depart_prevu)}</p>
                      {d.arrivee_prevue && <p className="text-xs text-slate-500">arrivée {heure(d.arrivee_prevue)}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-brand-ink">{d.trajet}</p>
                      <p className="text-xs text-slate-500">Ligne {d.ligne.code}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono font-medium text-brand-ink">{d.bus.immatriculation}</p>
                      <p className="text-xs text-slate-500">{d.bus.type} · {d.bus.capacite} places</p>
                    </td>
                    <td className="px-3 py-3">{d.controleur || <span className="text-slate-400">Non assigné</span>}</td>
                    <td className="px-3 py-3">
                      <p className="text-brand-ink">{d.passagers} / {d.bus.capacite}</p>
                      {d.statut !== 'PLANIFIE' && <p className="text-xs text-slate-500">{d.embarques} à bord</p>}
                    </td>
                    <td className="px-3 py-3"><Position d={d} /></td>
                    <td className="px-5 py-3"><Etat d={d} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && departs.length === 0 && <PanelEmpty>Aucun départ prévu ce jour-là.</PanelEmpty>}
          </div>
        </Panel>
      </div>
    </AdminLayout>
  )
}
