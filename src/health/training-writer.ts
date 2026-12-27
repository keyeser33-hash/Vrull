import { templateOf } from '@/data/program-template'
import type { LocalStore } from '@/data/store'
import { freeDayName } from '@/data/training'
import type { TrainingSaved } from '@/data/training-saved'
import { currentI18n } from '@/i18n'
import { programDayName } from '@/i18n/domain'
import { removeExerciseFromHealth, writeCardioToHealth, writeSessionToHealth } from './connection'
import type { HealthConnectPlugin } from './plugin'

// Dëgjuesi i `onTrainingSaved` (V126): seanca e mbyllur me emrin e ditës sipas gjuhës së app-it, kardio me emrin e
// llojit, dhe kardioja e fshirë fshihet. `plugin` null = web. True kur u shkrua; çdo gabim mbetet brenda `connection.ts`.

export async function writeTrainingToHealth(plugin: HealthConnectPlugin | null, store: LocalStore, event: TrainingSaved): Promise<boolean> {
  if (!plugin) return false
  const { t } = currentI18n()
  // Pëlqimi është i përdoruesit që shtypi "Lidhe" (`consent.ts`): një llogari tjetër në telefon nuk shkruan asgjë.
  const userId = store.userId()
  if (event.kind === 'removed') return removeExerciseFromHealth(plugin, userId, event.id)
  if (event.kind === 'cardio') return writeCardioToHealth(plugin, userId, event.entry, t(`cardio.kind.${event.entry.kind}`))
  const day = event.dayId ? await store.get('program_days', event.dayId) : undefined
  const program = day ? await store.get('programs', String(day.program_id)) : undefined
  // Stërvitja e lirë (V231d) s'ka ditë programi: emri vjen nga muskujt.
  const name = event.dayId ? day?.name : await freeDayName(store, event.sessionId)
  const dayName = programDayName(t, typeof name === 'string' ? name : null, templateOf(program))
  return writeSessionToHealth(plugin, userId, { id: event.sessionId, startedAt: event.startedAt, endedAt: event.endedAt }, dayName)
}
