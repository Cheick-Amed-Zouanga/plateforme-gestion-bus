import { Star } from 'lucide-react'

/** Note sur 5 en étoiles, avec la moyenne et le nombre d'avis. */
export function Etoiles({ note, nombre, taille = 14 }: { note: number | null; nombre?: number; taille?: number }) {
  if (note == null) {
    return <span className="text-xs text-slate-400">Pas encore d'avis</span>
  }
  return (
    <span className="inline-flex items-center gap-1" title={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          width={taille}
          height={taille}
          className={i <= Math.round(note) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}
        />
      ))}
      <span className="ml-1 text-sm font-medium text-slate-700">{note.toFixed(1)}</span>
      {nombre != null && <span className="text-xs text-slate-500">({nombre} avis)</span>}
    </span>
  )
}
