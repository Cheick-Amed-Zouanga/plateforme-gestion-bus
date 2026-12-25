import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'

export interface DepartSurCarte {
  id: number
  trajet: string
  statut: 'PLANIFIE' | 'EN_COURS' | 'TERMINE' | 'ANNULE'
  en_retard: boolean
  bus: { immatriculation: string }
  arrets: { ville: string; latitude: number; longitude: number; passee: boolean }[]
  derniere_escale: null | { ville: string; passee_le: string; latitude: number; longitude: number }
  position_gps: null | { latitude: number; longitude: number; vitesse_kmh: number | null; enregistree_le: string }
}

type Point = [number, number]

/** Au-delà, la position GPS est considérée comme ancienne (signal perdu). */
const GPS_RECENT_MS = 5 * 60_000
const CENTRE_PAR_DEFAUT: Point = [12.37, -1.52] // Ouagadougou

/** Où placer le bus, et avec quelle précision. */
export function positionDuBus(d: DepartSurCarte): { point: Point; precision: 'gps' | 'ancien' | 'approx' } | null {
  if (d.position_gps) {
    const recent = Date.now() - new Date(d.position_gps.enregistree_le).getTime() < GPS_RECENT_MS
    return { point: [d.position_gps.latitude, d.position_gps.longitude], precision: recent ? 'gps' : 'ancien' }
  }
  if (d.statut === 'EN_COURS' && d.derniere_escale) {
    return { point: [d.derniere_escale.latitude, d.derniere_escale.longitude], precision: 'approx' }
  }
  const premier = d.arrets[0]
  const dernier = d.arrets[d.arrets.length - 1]
  if (d.statut === 'PLANIFIE' && premier) return { point: [premier.latitude, premier.longitude], precision: 'approx' }
  if (d.statut === 'TERMINE' && dernier) return { point: [dernier.latitude, dernier.longitude], precision: 'approx' }
  return null
}

function iconeBus(immatriculation: string, precision: 'gps' | 'ancien' | 'approx', retard: boolean, choisi: boolean) {
  const fond = retard ? '#B91C1C' : precision === 'gps' ? '#8B5A2B' : '#FFFFFF'
  const texte = precision === 'gps' || retard ? '#FFFFFF' : '#6B4226'
  const bordure = precision === 'approx' ? '2px dashed #8B5A2B' : `2px solid ${retard ? '#7F1D1D' : '#6B4226'}`
  const ombre = choisi ? '0 0 0 4px rgba(192,138,78,.45)' : '0 1px 4px rgba(0,0,0,.35)'
  return L.divIcon({
    className: '',
    iconSize: undefined,
    iconAnchor: [40, 14],
    html: `<div style="width:80px;text-align:center;padding:3px 4px;border-radius:999px;font:600 11px/1.2 sans-serif;
      background:${fond};color:${texte};border:${bordure};box-shadow:${ombre};white-space:nowrap;
      overflow:hidden;text-overflow:ellipsis">${immatriculation.replace(/[<>&"]/g, '')}</div>`,
  })
}

/** Cadre la carte sur tous les éléments au premier affichage, puis sur le bus choisi. */
function Cadrage({ points, focus }: { points: Point[]; focus: Point | null }) {
  const map = useMap()
  const cle = points.map(p => p.join(',')).join(';')
  useEffect(() => {
    if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [30, 30] })
    else if (points.length === 1) map.setView(points[0], 11)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recadrer seulement si les points changent
  }, [cle, map])
  useEffect(() => {
    if (focus) map.flyTo(focus, 11, { duration: 0.8 })
  }, [focus, map])
  return null
}

interface CarteBusProps {
  departs: DepartSurCarte[]
  /** Départ mis en avant (clic dans le tableau). */
  choisi?: number | null
  hauteur?: number
}

export function CarteBus({ departs, choisi = null, hauteur = 420 }: CarteBusProps) {
  const visibles = useMemo(() => departs.filter(d => d.statut !== 'ANNULE'), [departs])

  const { points, arrets } = useMemo(() => {
    const pts: Point[] = []
    const vus = new Map<string, { ville: string; point: Point }>()
    for (const d of visibles) {
      for (const a of d.arrets) {
        const point: Point = [a.latitude, a.longitude]
        pts.push(point)
        vus.set(`${a.latitude},${a.longitude}`, { ville: a.ville, point })
      }
      const pos = positionDuBus(d)
      if (pos) pts.push(pos.point)
    }
    return { points: pts, arrets: [...vus.values()] }
  }, [visibles])

  const focus = useMemo(() => {
    const d = visibles.find(x => x.id === choisi)
    return d ? positionDuBus(d)?.point ?? null : null
  }, [visibles, choisi])

  return (
    <div style={{ height: hauteur }} className="relative z-0 overflow-hidden rounded-b-lg">
      <MapContainer center={CENTRE_PAR_DEFAUT} zoom={7} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Cadrage points={points} focus={focus} />

        {visibles.map(d => (
          <Polyline
            key={`ligne-${d.id}`}
            positions={d.arrets.map(a => [a.latitude, a.longitude] as Point)}
            pathOptions={{ color: '#C08A4E', weight: 3, opacity: 0.7, dashArray: d.statut === 'PLANIFIE' ? '6 6' : undefined }}
          />
        ))}

        {arrets.map(a => (
          <CircleMarker
            key={`arret-${a.point.join(',')}`}
            center={a.point}
            radius={5}
            pathOptions={{ color: '#6B4226', fillColor: '#F7F3EE', fillOpacity: 1, weight: 2 }}
          >
            <Tooltip>{a.ville}</Tooltip>
          </CircleMarker>
        ))}

        {visibles.map(d => {
          const pos = positionDuBus(d)
          if (!pos) return null
          return (
            <Marker
              key={`bus-${d.id}`}
              position={pos.point}
              icon={iconeBus(d.bus.immatriculation, pos.precision, d.en_retard, d.id === choisi)}
              zIndexOffset={d.id === choisi ? 1000 : 0}
            >
              <Tooltip direction="top" offset={[0, -14]}>
                <strong>{d.bus.immatriculation}</strong> · {d.trajet}
                <br />
                {pos.precision === 'gps' && 'Position GPS en direct'}
                {pos.precision === 'ancien' && 'Dernière position GPS connue (signal perdu)'}
                {pos.precision === 'approx' && d.statut === 'EN_COURS' && `Position approximative : ${d.derniere_escale?.ville}`}
                {pos.precision === 'approx' && d.statut === 'PLANIFIE' && 'À la gare de départ'}
                {pos.precision === 'approx' && d.statut === 'TERMINE' && 'Arrivé'}
                {d.position_gps?.vitesse_kmh != null && pos.precision === 'gps' && ` · ${Math.round(d.position_gps.vitesse_kmh)} km/h`}
              </Tooltip>
            </Marker>
          )
        })}
      </MapContainer>
    </div>
  )
}
