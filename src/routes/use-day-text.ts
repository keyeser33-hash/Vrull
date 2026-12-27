import { useI18n } from '@/i18n/use-i18n'
import { useToday } from '@/lib/use-today'
import { dayText } from './history-format'

/** "22 dhjetor", me vitin kur s'është ai i sotëm (si te historiku). */
export function useDayText() {
  const { fmt } = useI18n()
  const today = useToday()
  return (date: string) => dayText(fmt, date, today)
}
