import { useSearchParams } from 'react-router'
import type { TodayView } from '@/data/today'

// Fletat e Sot hapen me një parametër në adresë, që butoni mbrapa i Android-it t'i mbyllë (`onClose` = navigate(-1)).

export const SHEET = 'fleta'
export const DAY_PARAM = 'dita'
/** "Përshtate për sot" (V181). */
export const ADAPT_SHEET = 'pershtate'

// Kardio (V112): fleta e shënimit (`fleta=kardio`) dhe lista e ditës (`fleta=kardio-lista`), me datën dhe, për ndryshim, shënimin.
export const CARDIO_SHEET = 'kardio'
export const CARDIO_LIST_SHEET = 'kardio-lista'
export const CARDIO_DATE_PARAM = 'data'
export const CARDIO_ID_PARAM = 'shenimi'

/** Hap një fletë të Sot me parametrin e adresës; `replace` kur vjen nga një fletë tjetër (Ndrysho gjendjen). */
export function useOpenSheet() {
  const [, setParams] = useSearchParams()
  return (name: string, extra: Record<string, string> = {}, replace = false) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set(SHEET, name)
        for (const [key, value] of Object.entries(extra)) next.set(key, value)
        return next
      },
      { replace },
    )
}

/**
 * Sa stërvitje të planifikuara ka para `date` nga sot: vendi i stërvitjes te programi. Sot numërohet kur stërvitja e
 * programit pret ende (`pending`), jo sipas rripit: një e lirë e bën ditën "e bërë" pa e zënë vendin e saj (V266b).
 */
export function trainingsAhead(week: TodayView['week'], today: string, date: string, pending: boolean): number {
  return week.filter((day) => day.date > today && day.date < date && day.state === 'planned').length + (pending && today < date ? 1 : 0)
}

// Zakonet (V122): fleta e ditës (`fleta=zakonet&data=…`) dhe fleta e ndryshimit (`fleta=zakoni`, me `zakoni=<id>` për një ekzistues).
export const HABITS_SHEET = 'zakonet'
export const HABIT_SHEET = 'zakoni'
export const HABIT_DATE_PARAM = 'data'
export const HABIT_ID_PARAM = 'zakoni'
