import { useEffect, useState } from 'react'
import apiFetch from '@/shared/services/api'

/** Événement déclenché par la page Messages après lecture, pour rafraîchir le compteur. */
export const EVENEMENT_MESSAGES_LUS = 'messagerie:lu'
const INTERVALLE_MS = 30_000

/** Nombre de messages internes non lus (0 si la messagerie n'est pas accessible). */
export function useMessagesNonLus(actif: boolean): number {
  const [nonLus, setNonLus] = useState(0)

  useEffect(() => {
    if (!actif) return undefined
    const charger = () => {
      apiFetch('/sav/messagerie/non-lus/')
        .then((d: { non_lus?: number }) => setNonLus(d.non_lus || 0))
        .catch(() => { /* compteur facultatif */ })
    }
    charger()
    const minuteur = setInterval(charger, INTERVALLE_MS)
    window.addEventListener(EVENEMENT_MESSAGES_LUS, charger)
    return () => {
      clearInterval(minuteur)
      window.removeEventListener(EVENEMENT_MESSAGES_LUS, charger)
    }
  }, [actif])

  return nonLus
}
