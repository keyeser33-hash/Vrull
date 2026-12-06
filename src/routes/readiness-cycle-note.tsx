import { cyclePhase } from '@/cycle/cycle'
import { store, useLocalQuery } from '@/data/app-data'
import { cycles, cycleTracking } from '@/data/cycle'
import { useI18n } from '@/i18n/use-i18n'

// Shënimi i ciklit te gatishmëria (V124): vetëm teksti me fazën ("Faza luteale: shëno si ndihesh"); app-i nuk ndryshon
// stërvitjen. Del vetëm kur ndjekja është e ndezur dhe faza njihet.

export function ReadinessCycleNote({ date }: { date: string }) {
  const { t } = useI18n()
  const status = useLocalQuery(async () => ((await cycleTracking(store)) ? cyclePhase(await cycles(store), date) : null), [date])
  if (!status || status.phase === 'unknown') return null
  return <p className="m-0 type-caption text-muted-foreground">{t(`cycle.note.${status.phase}`)}</p>
}
