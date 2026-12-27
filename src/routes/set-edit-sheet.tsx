import { useState } from 'react'
import { type DeleteChoice, DeleteInSheet } from '@/components/layout/delete-confirm'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { RirPicker } from '@/components/ui/rir-picker'
import { Stepper } from '@/components/ui/stepper'
import { store } from '@/data/app-data'
import { editSet, type SetChange } from '@/data/history'
import { useI18n } from '@/i18n/use-i18n'
import { formatWeight, shownWeight, stepWeight, useWeightUnit } from '@/lib/weight-unit'
import type { HistorySet } from '@/program/loads'
import { previewEdit } from '@/progress/history'
import { TypeValue } from './type-value'

// Fleta "Ndrysho setin" (V2-E1-15): pesha, përsëritjet dhe RIR-i i një seti të ruajtur, me parapamjen
// e e1RM-së dhe të rekordit. E hapin seanca e kaluar te historiku dhe, që nga 0.41, tabela e seteve te seanca
// e hapur, pushimi dhe "Kontrollo setet". Ruajtja shkon te `editSet` (në telefon së pari, pastaj sinkronizimi).

const MAX_WEIGHT = 500
const MAX_REPS = 200
const MAX_SECONDS = 3600

/** Seti që ndryshohet: vlerat e ruajtura dhe nëse ishte rekord në kohën e vet. */
export interface EditableSet {
  id: string
  setNumber: number
  weightKg: number | null
  reps: number | null
  /** Sekondat e mbajtura te një set me kohë (`reps` null). */
  seconds: number | null
  rir: number | null
  record: boolean
}

export function EditSetSheet(props: Parameters<typeof RepsSetSheet>[0]) {
  return props.set.reps === null && props.set.seconds !== null ? <TimedSetSheet {...props} /> : <RepsSetSheet {...props} />
}

/** Një set me kohë ndreqet vetëm me sekondat: pa peshë, e1RM dhe rekord. */
function TimedSetSheet({ set, description, remove, onAdd, onClose }: { set: EditableSet; description: string; remove?: DeleteChoice; onAdd?: (change: SetChange) => Promise<unknown>; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const [seconds, setSeconds] = useState(set.seconds!)
  const [typing, setTyping] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // Si te fleta me përsëritje: −5/+5 mbyll fushën, që "Vendos" të mos kthejë numrin e shkruar para tyre.
  const step = (change: number) => {
    setTyping(false)
    setSeconds((current) => Math.min(MAX_SECONDS, Math.max(1, current + change)))
  }

  async function save() {
    setBusy(true)
    setFailed(false)
    try {
      const change = { weightKg: set.weightKg, reps: null, seconds, rir: set.rir }
      await (onAdd ? onAdd(change) : editSet(store, set.id, change))
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={onAdd ? t('extra.past.add') : t('history.edit.title', { n: set.setNumber })}
      description={description}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={(!onAdd && seconds === set.seconds) || busy || typing} onClick={() => void save()}>
          {t(onAdd ? 'extra.past.save' : 'history.edit.save')}
        </Button>
      }
    >
      <div role="group" aria-label={t('session.seconds.summary', { set: set.setNumber, count: seconds })} className="flex flex-col items-center gap-3">
        <button type="button" aria-label={t('session.seconds.edit', { seconds })} onClick={() => setTyping(true)} className="min-h-touch min-w-touch rounded-md px-2">
          <span className="font-display text-[72px] leading-[0.85] font-extrabold tabular-nums">{fmt.number(seconds)}</span>
        </button>
        <span aria-hidden className="type-caption text-muted-foreground">
          {t('session.seconds.unit', { count: seconds })}
        </span>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" ground="card" size="lg" aria-label={t('session.seconds.lower')} disabled={seconds <= 5} onClick={() => step(-5)} className="px-0 text-xl tabular-nums">
            −{fmt.number(5)}
          </Button>
          <Button variant="secondary" ground="card" size="lg" aria-label={t('session.seconds.raise')} disabled={seconds >= MAX_SECONDS} onClick={() => step(5)} className="px-0 text-xl tabular-nums">
            +{fmt.number(5)}
          </Button>
        </div>
      </div>
      {typing ? (
        <TypeValue
          kind="seconds"
          unit={unit}
          max={MAX_SECONDS}
          initial={String(seconds)}
          onApply={(next) => {
            setSeconds(next)
            setTyping(false)
          }}
        />
      ) : null}
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('history.edit.failed')}
        </p>
      ) : null}
      {remove ? <DeleteInSheet {...remove} /> : null}
    </Sheet>
  )
}

function RepsSetSheet({
  set,
  description,
  step,
  showRir,
  history,
  remove,
  onAdd,
  onClose,
}: {
  set: EditableSet
  /** "Bench Press · e diel, 8 nëntor" te historiku; emri i ushtrimit te seanca. */
  description: string
  /** Hapi i peshës së pajisjes në njësinë e zgjedhur (`weightStep`). */
  step: number
  /** RIR-i zgjidhet kur seti e ka, ose kur receta e kërkon. */
  showRir: boolean
  /** Historia e të gjitha seteve, për parapamjen e ndryshimit. */
  history: HistorySet[]
  /** "Fshi setin" (V222): vetëm te historiku, për një stërvitje të mbyllur. */
  remove?: DeleteChoice
  /** "Shto set" (V241d): `set` është seti i ri i mbushur, dhe "Ruaj" e shton në vend që ta ndryshojë. */
  onAdd?: (change: SetChange) => Promise<unknown>
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const [weight, setWeight] = useState(set.weightKg ?? 0)
  const [reps, setReps] = useState(set.reps ?? 1)
  const [rir, setRir] = useState<number | null>(set.rir)
  const [typing, setTyping] = useState<'weight' | 'reps' | null>(null)
  // Hapi i një vlere mbyll fushën e saj: "Vendos" do ta kthente numrin e shkruar para tij. Fusha e tjetrës mbetet, me "Ruaj" të mbyllur.
  const closeTyping = (kind: 'weight' | 'reps') => setTyping((open) => (open === kind ? null : open))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // Pa peshë mbetet pa peshë, derisa përdoruesi të vendosë një.
  const weightKg = set.weightKg === null && weight === 0 ? null : weight
  const changed = weightKg !== set.weightKg || reps !== set.reps || rir !== set.rir
  const preview = previewEdit(history, set.id, { weightKg, reps, rir })
  const value = preview.e1rmKg === null ? null : formatWeight(fmt, preview.e1rmKg, unit, { minDigits: 1, maxDigits: 1 })
  const previewText =
    value === null
      ? t('history.edit.noE1rm')
      : preview.record
        ? t('history.edit.previewRecord', { value, gain: `+${formatWeight(fmt, preview.record.gainKg, unit, { minDigits: 1, maxDigits: 1 })}` })
        : `${t('history.edit.preview', { value })}${set.record ? ` · ${t('history.edit.loseRecord')}` : ''}`

  async function save() {
    setBusy(true)
    setFailed(false)
    try {
      await (onAdd ? onAdd({ weightKg, reps, rir }) : editSet(store, set.id, { weightKg, reps, rir }))
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={onAdd ? t('extra.past.add') : t('history.edit.title', { n: set.setNumber })}
      description={description}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={(!onAdd && !changed) || busy || typing !== null} onClick={() => void save()}>
          {t(onAdd ? 'extra.past.save' : 'history.edit.save')}
        </Button>
      }
    >
      <Stepper
        label={t('history.setN', { n: set.setNumber })}
        weight={weight}
        reps={reps}
        weightStep={step}
        canLowerWeight={weight > 0}
        canLowerReps={reps > 1}
        onWeightStep={(direction) => {
          closeTyping('weight')
          setWeight((current) => Math.min(MAX_WEIGHT, stepWeight(current, direction, step, unit)))
        }}
        onRepsStep={(direction) => {
          closeTyping('reps')
          setReps((current) => Math.min(MAX_REPS, Math.max(1, current + direction)))
        }}
        onEditWeight={() => setTyping('weight')}
        onEditReps={() => setTyping('reps')}
      />
      {typing ? (
        <TypeValue
          key={typing}
          kind={typing}
          unit={unit}
          max={typing === 'weight' ? MAX_WEIGHT : MAX_REPS}
          initial={typing === 'weight' ? fmt.number(shownWeight(weight, unit)) : String(reps)}
          onApply={(next) => {
            if (typing === 'weight') setWeight(next)
            else setReps(next)
            setTyping(null)
          }}
        />
      ) : null}
      {showRir ? <RirPicker value={rir} onChange={setRir} /> : null}
      <p aria-live="polite" className="type-body text-muted-foreground tabular-nums">
        {previewText}
      </p>
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('history.edit.failed')}
        </p>
      ) : null}
      {remove ? <DeleteInSheet {...remove} /> : null}
    </Sheet>
  )
}
