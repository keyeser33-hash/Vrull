import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { addSet, type PastExercise } from '@/data/history'
import { useI18n } from '@/i18n/use-i18n'
import type { HistorySet } from '@/program/loads'
import { EditSetSheet } from './set-edit-sheet'

// "Shto set" te një stërvitje e mbyllur (V241d): butoni poshtë seteve të çdo ushtrimi dhe fleta "Ndrysho setin" me vlerat e
// setit të fundit, ku "Ruaj setin" shton një të ri.

export function AddSetButton({ exercise, onAdd }: { exercise: PastExercise; onAdd?: (exercise: PastExercise) => void }) {
  const { t } = useI18n()
  if (!onAdd) return null
  return (
    <Button variant="ghost" className="self-start px-1" aria-haspopup="dialog" aria-label={t('extra.past.addFor', { exercise: exercise.name })} onClick={() => onAdd(exercise)}>
      <Icon name="plus" size={18} />
      {t('extra.past.add')}
    </Button>
  )
}

/** Id-ja e setit që ende s'është ruajtur, për parapamjen e e1RM-së dhe të rekordit. */
const DRAFT = 'new'

export function AddSetSheet({
  sessionId,
  exercise,
  history,
  description,
  step,
  onClose,
}: {
  sessionId: string
  exercise: PastExercise
  history: HistorySet[]
  description: string
  step: number
  onClose: () => void
}) {
  const last = exercise.sets.at(-1)!
  const from = history.find((set) => set.id === last.id)
  const preview = from ? [...history, { ...from, id: DRAFT, loggedAt: new Date(Date.parse(from.loggedAt) + 1).toISOString() }] : history
  return (
    <EditSetSheet
      set={{ ...last, id: DRAFT, setNumber: last.setNumber + 1, record: false }}
      description={description}
      step={step}
      showRir={last.rir !== null || (exercise.target?.kind === 'reps' && exercise.target.rir !== undefined)}
      history={preview}
      onAdd={(change) => addSet(store, sessionId, exercise.exerciseId, change)}
      onClose={onClose}
    />
  )
}
