import { useId, useRef, useState } from 'react'
import { ValueStepper } from '@/components/forms/value-stepper'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { measureContext } from '@/data/body'
import { localDate, parseWeight, type Profile, type ProfileView, updateProfile } from '@/data/profile'
import { useI18n } from '@/i18n/use-i18n'
import { bodyWeightRange, formatWeight, fromKg, roundShown, toKg, useWeightUnit } from '@/lib/weight-unit'
import { type Jump, measureJumps } from '@/progress/measure-check'
import { isDayBefore } from '@/progress/measure-form'
import { oneDecimal } from './body-format'

// Fleta e shpejtë e peshës së sotme (V209, V223): e njëjta te Cilësimet dhe te Progresi. Ruhet vetëm me "Ruaj".

const DOUBLE_TAP_MS = 500

export function WeightSheet({ title, profile, onClose, inProgress = false }: { title: string; profile: ProfileView; onClose: () => void; inProgress?: boolean }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const errorId = useId()
  const unit = useWeightUnit()
  const shown = (value: number) => fmt.number(value, { maxDigits: unit === 'lb' ? 1 : 2 })
  // Pesha në fletë mbahet në njësinë e zgjedhur; te baza hyn si kg (V115).
  const bodyStep = unit === 'lb' ? 1 : 0.5
  // Fusha mban vetëm peshën e sotme; një matje e vjetër del e zbehtë dhe − e + nisin prej saj (V209).
  const last = profile.weightKg === null ? null : roundShown(fromKg(profile.weightKg, unit), unit)
  const lastText = profile.weightKg === null ? '' : shown(fromKg(profile.weightKg, unit))
  const [today] = useState(() => localDate(new Date()))
  const fromToday = profile.weightDate === today
  const [weight, setWeight] = useState<number | null>(fromToday ? last : null)
  const [weightText, setWeightText] = useState(fromToday ? lastText : '')
  const [touched, setTouched] = useState(false)
  // Një numër larg të fundit pyet një herë, si te "Shto matjen" (V199).
  // `jump` null: "Ruaj" pa e prekur peshën e një dite tjetër, me "Njësoj".
  const [question, setQuestion] = useState<{ jump: Jump | null; kg: number } | null>(null)
  const asked = useRef<number | null>(null)
  const askedAt = useRef(0)
  // Një prekje e dyfishtë mbi "Ruaj" bie mbi butonat e pyetjes: ata nuk marrin prekje derisa pyetja të jetë parë.
  const answer = (action: () => void) => () => {
    if (performance.now() - askedAt.current >= DOUBLE_TAP_MS) action()
  }
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const setWeightValue = (value: number) => {
    const rounded = roundShown(value, unit)
    setWeight(rounded)
    setWeightText(shown(rounded))
    setProblem(null)
    setTouched(true)
    setQuestion(null)
  }

  async function write(patch: Partial<Profile>) {
    setBusy(true)
    try {
      await updateProfile(store, patch)
      onClose()
    } catch {
      setProblem(t('profile.saveFailed'))
      setBusy(false)
    }
  }

  async function save() {
    // Një vlerë e paprekur nuk ruhet si matje (V209). Kur sot s'ka matje, fleta e thotë dhe nuk mbyllet vetë.
    if (!touched && profile.weightKg !== null) {
      if (fromToday) return onClose()
      askedAt.current = performance.now()
      return setQuestion({ jump: null, kg: profile.weightKg })
    }
    const value = weight === null ? null : parseWeight(String(toKg(weight, unit)))
    if (value === null) return setProblem(t('profile.weightInvalid', bodyWeightRange(unit)))
    const latest = profile.weightKg !== null && profile.weightDate ? { value: profile.weightKg, date: profile.weightDate } : undefined
    const before = (await measureContext(store, today)).previous.weight_kg ?? latest
    const [jump] = measureJumps({ weight_kg: value }, { weight_kg: before }, today)
    if (jump && asked.current !== value) {
      asked.current = value
      askedAt.current = performance.now()
      return setQuestion({ jump, kg: value })
    }
    await write({ weightKg: value })
  }

  const jumpText = ({ value, before }: Jump) => {
    const delta = Math.abs(fromKg(value, unit) - fromKg(before.value, unit))
    const params = {
      value: formatWeight(fmt, value, unit, { minDigits: 1, maxDigits: 1 }),
      delta: `${oneDecimal(i18n, delta)}\u00a0${unit}`,
      when: isDayBefore(before.date, today) ? t('measure.jumpYesterday') : t('measure.jumpOn', { date: fmt.date(new Date(`${before.date}T12:00:00`), { weekday: false }) }),
    }
    return t(value < before.value ? 'measure.jumpLess' : 'measure.jumpMore', params)
  }

  const footer = question ? (
    <div className="flex flex-col gap-2">
      <p role="alert" className="type-body tabular-nums">
        {question.jump ? `${jumpText(question.jump)} ${t('measure.jumpAsk')}` : t('measure.sameAsk', { value: formatWeight(fmt, question.kg, unit, { minDigits: 1, maxDigits: 1 }) })}
      </p>
      <Button variant="primary" size="xl" disabled={busy} onClick={answer(() => void write({ weightKg: question.kg }))}>
        {t(question.jump ? 'measure.jumpYes' : 'measure.same')}
      </Button>
      <Button variant="outline" size="xl" disabled={busy} onClick={answer(() => setQuestion(null))}>
        {t('measure.jumpEdit')}
      </Button>
    </div>
  ) : (
    <Button variant="primary" size="xl" disabled={busy} onClick={() => void save()}>
      {t('common.save')}
    </Button>
  )
  return (
    <Sheet title={title} onClose={onClose} footer={footer}>
      <ValueStepper
        variant="hero"
        hideLabel
        label={t('profile.weight')}
        text={weightText}
        unit={unit}
        placeholder={lastText || shown(unit === 'lb' ? 177.5 : 80.5)}
        inputMode="decimal"
        minusLabel={t('ui.stepper.lowerWeight', { step: bodyStep, unit })}
        plusLabel={t('ui.stepper.raiseWeight', { step: bodyStep, unit })}
        onMinus={() => setWeightValue((weight ?? last ?? (unit === 'lb' ? 176 : 80)) - bodyStep)}
        onPlus={() => setWeightValue((weight ?? last ?? (unit === 'lb' ? 176 : 80)) + bodyStep)}
        onCommit={(text) => {
          const parsed = Number(text.trim().replace(',', '.'))
          if (text.trim() && Number.isFinite(parsed)) setWeightValue(parsed)
        }}
        invalid={Boolean(problem)}
        describedBy={problem ? errorId : undefined}
      />
      <p className="text-center type-caption text-muted-foreground">{t(inProgress ? 'profile.weightSavedHere' : 'profile.weightSaved')}</p>
      {problem ? (
        <p id={errorId} role="alert" className="flex items-center gap-2 type-caption text-danger">
          <Icon name="paralajmerim" size={18} />
          {problem}
        </p>
      ) : null}
    </Sheet>
  )
}
