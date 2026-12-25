import { useCallback, useRef } from 'react'
import { UNDO_MS } from '@/components/food/use-food-toast'
import { store } from '@/data/app-data'
import { addWater, undoWater, waterLogs, waterTime } from '@/data/water'
import { useI18n } from '@/i18n/use-i18n'
import { litres } from './litres'

// Shtimi i ujit me njoftimin e tij, i njëjti te Sot dhe te Ushqimi (V203): totali lexohet pas shkrimit, dhe prekjet
// e njëpasnjëshme (brenda kohës së njoftimit) mblidhen në një njoftim me një "Zhbëj" për të gjitha.

export interface AddedWater {
  text: string
  /** Heq ato që janë ende aty dhe kthen ml-të e hequra (një gotë mund të jetë hequr ndërkohë te fleta). */
  undo: () => Promise<number>
}

export function useAddWater(date: string) {
  const { t, fmt } = useI18n()
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const burst = useRef<{ date: string; ids: string[]; at: number } | null>(null)
  return useCallback(
    (ml: number): Promise<AddedWater> => {
      // Me radhë: dy prekje të shpejta nuk lexojnë të njëjtin total.
      const job = queue.current.then(async () => {
        const id = await addWater(store, date, await waterTime(store, date), ml)
        const logs = await waterLogs(store, date)
        const last = burst.current
        const joins = last !== null && last.date === date && Date.now() - last.at < UNDO_MS
        // Një gotë e hequr ndërkohë te fleta nuk numërohet më.
        const ids = [...(joins ? last.ids.filter((earlier) => logs.some((log) => log.id === earlier)) : []), id]
        burst.current = { date, ids, at: Date.now() }
        const total = logs.reduce((sum, log) => sum + log.ml, 0)
        return {
          text: t('sot.water.toast', { count: ids.length, total: litres(fmt, total) }),
          undo: async () => {
            burst.current = null
            const left = (await waterLogs(store, date)).filter((log) => ids.includes(log.id))
            for (const log of left) await undoWater(store, log.id)
            return left.reduce((sum, log) => sum + log.ml, 0)
          },
        }
      })
      queue.current = job.catch(() => {})
      return job
    },
    [date, t, fmt],
  )
}
