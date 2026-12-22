import { useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { RirPicker } from '@/components/ui/rir-picker'
import { Stepper } from '@/components/ui/stepper'
import { store } from '@/data/app-data'
import { editSet } from '@/data/history'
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

/** Seti që ndryshohet: vlerat e ruajtura dhe nëse ishte rekord në kohën e vet. */
export interface EditableSet {
  id: string
  setNumber: number
  weightKg: number | null
  reps: number | null
  rir: number | null
  record: boolean
}

export function EditSetSheet({
  set,
  description,
  step,
  showRir,
  history,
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
      await editSet(store, set.id, { weightKg, reps, rir })
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={t('history.edit.title', { n: set.setNumber })}
      description={description}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={!changed || busy || typing !== null} onClick={() => void save()}>
          {t('history.edit.save')}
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
    </Sheet>
  )
}
