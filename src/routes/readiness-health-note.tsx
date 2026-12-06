import { heartNoteText } from '@/health/format'
import { useHealthDays } from '@/health/store'
import { restingHeartNote } from '@/health/summary'
import { useI18n } from '@/i18n/use-i18n'

// Shënimi i zemrës në qetësi te gatishmëria (V126): vetëm teksti ("Zemra në qetësi 58 bpm, 4 më shumë se zakonisht");
// pikët e gatishmërisë nuk ndryshojnë. Del vetëm kur ka vlerë për sot dhe të paktën 5 ditë bazë.

export function ReadinessHealthNote({ date }: { date: string }) {
  const i18n = useI18n()
  const days = useHealthDays()
  const note = days ? restingHeartNote(days, date) : null
  if (!note) return null
  return <p className="m-0 type-caption text-muted-foreground tabular-nums">{heartNoteText(i18n, note)}</p>
}
