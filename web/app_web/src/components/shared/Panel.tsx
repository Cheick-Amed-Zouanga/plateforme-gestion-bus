import React from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface PanelProps {
  title: string
  /** Lien « Voir tout » en haut à droite. */
  moreHref?: string
  moreLabel?: string
  /** Élément ajouté à droite du titre (badge, filtre...). */
  action?: React.ReactNode
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}

/** Bloc blanc avec un titre, utilisé sur les tableaux de bord. */
export function Panel({
  title,
  moreHref,
  moreLabel = 'Voir tout',
  action,
  className,
  bodyClassName,
  children,
}: PanelProps) {
  return (
    <section className={cn('flex flex-col rounded-lg border border-[#E8DFD5] bg-white shadow-sm', className)}>
      <header className="flex items-center justify-between gap-3 border-b border-[#EFE7DE] px-5 py-3">
        <h2 className="text-sm font-semibold text-brand-ink">{title}</h2>
        <div className="flex items-center gap-3">
          {action}
          {moreHref && (
            <Link to={moreHref} className="flex items-center text-xs font-medium text-brand hover:text-brand-strong">
              {moreLabel}
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </header>
      <div className={cn('flex-1 p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/** Message affiché quand une liste est vide. */
export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}
