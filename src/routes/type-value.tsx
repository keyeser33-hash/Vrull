import { type FormEvent, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { shownWeight, toKg, type WeightUnit } from '@/lib/weight-unit'

// Prekja e numrit te stepper-i brenda një flete: pesha, përsëritjet ose sekondat me tastierën numerike ("Ndrysho setin", "Synimi").

/** `max`: pesha në kg, përsëritjet ose sekondat. */
export function TypeValue({ kind, unit, max, initial, onApply }: { kind: 'weight' | 'reps' | 'seconds'; unit: WeightUnit; max: number; initial: string; onApply: (value: number) => void }) {
  const { t, fmt } = useI18n()
  const id = useId()
  const [text, setText] = useState(initial.replace(/\s/g, ''))
  const [error, setError] = useState<string | null>(null)
  const shownMax = kind === 'weight' ? shownWeight(max, unit) : max
  function apply(event: FormEvent) {
    event.preventDefault()
    const normalized = text.trim().replace(',', '.')
    const value = Number(normalized)
    // Pesha shkruhet në njësinë e zgjedhur dhe hyn si kg (V115).
    const ok =
      kind === 'weight'
        ? /^\d{1,4}(\.\d{1,2})?$/.test(normalized) && value <= shownMax
        : /^\d{1,4}$/.test(normalized) && value >= 1 && value <= max
    if (!ok) {
      setError(
        kind === 'weight'
          ? t('history.edit.invalidWeight', { max: shownMax, unit, example: fmt.number(unit === 'lb' ? 137.5 : 62.5) })
          : t(kind === 'seconds' ? 'history.edit.invalidSeconds' : 'history.edit.invalidReps', { max }),
      )
      return
    }
    onApply(kind === 'weight' ? toKg(value, unit) : value)
  }
  return (
    <form onSubmit={apply} noValidate className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-caption font-medium">
        {kind === 'weight' ? t('history.edit.weight', { unit }) : t(kind === 'seconds' ? 'session.keypad.seconds' : 'history.edit.reps')}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          autoFocus
          inputMode={kind === 'weight' ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            setText(event.currentTarget.value)
            setError(null)
          }}
          className={cn(inputClass, 'min-w-0 flex-1')}
        />
        <Button type="submit" variant="secondary" ground="card" className="h-auto min-h-touch">
          {t('history.edit.apply')}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="type-caption text-danger">
          {error}
        </p>
      ) : null}
    </form>
  )
}
