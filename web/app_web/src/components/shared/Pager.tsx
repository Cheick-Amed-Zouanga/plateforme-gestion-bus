import { Button } from '@/components/ui/button'

interface PagerProps {
  page: number
  total: number
  taille: number
  onChange: (page: number) => void
}

/** Pagination simple : « Page 2 sur 7 (164 résultats) » + Précédent / Suivant. */
export function Pager({ page, total, taille, onChange }: PagerProps) {
  const pages = Math.max(1, Math.ceil(total / taille))
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#EFE7DE] px-5 py-3 text-sm text-slate-600">
      <span>
        Page {page} sur {pages} ({total} résultat{total > 1 ? 's' : ''})
      </span>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Précédent
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Suivant
        </Button>
      </div>
    </div>
  )
}

/** Style commun des champs de filtre (listes, recherche, dates). */
export const champFiltre =
  'h-9 rounded-md border border-[#E3D8CC] bg-white px-3 text-sm text-brand-ink outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30'
