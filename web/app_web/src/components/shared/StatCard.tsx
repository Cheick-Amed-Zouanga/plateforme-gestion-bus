import React from 'react'
import { cn } from '@/lib/utils'
import { TrendingUp, TrendingDown } from 'lucide-react'

export interface StatCardProps {
  title: string
  value: string | number
  icon?: React.ReactNode
  trend?: number // percentage change
  trendLabel?: string
  description?: string
  /**
   * Conservé pour compatibilité : toutes les cartes prennent la couleur de la
   * marque, sauf « red » réservé aux alertes.
   */
  color?: 'blue' | 'green' | 'red' | 'orange' | 'purple'
}

/** Carte de statistique pleine : titre, gros chiffre, icône blanche à droite. */
export function StatCard({
  title,
  value,
  icon,
  trend,
  description,
  color = 'blue',
}: StatCardProps) {
  const isPositive = trend !== undefined && trend > 0

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 rounded-lg p-5 text-white shadow-sm',
        color === 'red' ? 'bg-red-700' : 'bg-brand'
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-white/85">{title}</p>
        <p className="mt-2 text-3xl font-bold tracking-wide">{value}</p>

        {(trend !== undefined || description) && (
          <div className="mt-2 flex items-center gap-2 text-xs text-white/80">
            {trend !== undefined && (
              <span className="flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 font-medium">
                {isPositive ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                {Math.abs(trend)}%
              </span>
            )}
            {description && <span className="truncate">{description}</span>}
          </div>
        )}
      </div>

      {icon && (
        <div className="shrink-0 text-white/90 [&>svg]:h-11 [&>svg]:w-11">
          {icon}
        </div>
      )}
    </div>
  )
}
