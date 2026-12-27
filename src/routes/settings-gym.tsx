import { type FormEvent, useState } from 'react'
import { Group, Row } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { readGym, saveGym, saveGymStep } from '@/data/gym'
import { settingsRow } from '@/data/settings-row'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, parseWeight, shownWeight, useWeightUnit } from '@/lib/weight-unit'
import { DUMBBELL_STEPS, GYM_PLATES, STACK_STEPS } from '@/program/gym'
import { weightStep } from '@/program/loads'
import type { Equipment } from '@/program/types'

// Pajisjet e palestrës (V227c): disqet, hapat dhe dumbbell-i më i rëndë. Çdo prekje ruhet menjëherë.

const MAX_DUMBBELL = 200

async function gymData() {
  const row = await settingsRow(store)
  return { gym: await readGym(store), steps: (row?.weight_steps as Partial<Record<Equipment, number>> | undefined) ?? {} }
}

export function GymPage() {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const data = useLocalQuery(gymData, [])
  const [editing, setEditing] = useState(false)
  const [failed, setFailed] = useState(false)
  const header = <BackHeader back={t('common.back')} title={t('gym.title')} fallback="/cilesimet" />
  if (!data) return header
  const { gym, steps } = data
  const run = (task: Promise<unknown>) => {
    setFailed(false)
    void task.catch(() => setFailed(true))
  }
  const toggle = (plate: number) => {
    const plates = gym.plates.includes(plate) ? gym.plates.filter((entry) => entry !== plate) : GYM_PLATES.filter((entry) => entry === plate || gym.plates.includes(entry))
    // Të paktën një disk, që shufra të ketë hap.
    if (plates.length) run(saveGym(store, { plates }))
  }
  const stepChoice = (equipment: 'dumbbell' | 'cable' | 'machine', label: string, options: readonly number[]) => (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden className="type-caption text-muted-foreground">
        {label}
      </span>
      <Segmented
        label={label}
        value={String(weightStep(equipment, steps))}
        options={options.map((step) => ({ value: String(step), label: formatWeight(fmt, step, 'kg') }))}
        onChange={(value) => run(saveGymStep(store, equipment, Number(value)))}
      />
    </div>
  )
  const max = gym.maxDumbbellKg === null ? t('gym.noLimit') : formatWeight(fmt, gym.maxDumbbellKg, unit)

  return (
    <div className="flex flex-col gap-3.5">
      {header}
      {unit === 'lb' ? <p className="type-body text-muted-foreground">{t('gym.lb')}</p> : null}
      {unit === 'kg' ? (
        <section aria-labelledby="gym-plates" className="flex flex-col gap-2">
          <h2 id="gym-plates" className="type-label text-muted-foreground">
            {t('gym.plates')}
          </h2>
          <div role="group" aria-labelledby="gym-plates" className="grid grid-cols-4 gap-2">
            {GYM_PLATES.map((plate) => {
              const on = gym.plates.includes(plate)
              return (
                <button
                  key={plate}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(plate)}
                  className={cn(
                    'min-h-touch rounded-md px-1 text-[15px] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                    on ? 'bg-foreground font-bold text-background' : cn(surfaceClass, 'font-semibold text-muted-foreground'),
                  )}
                >
                  {formatWeight(fmt, plate, 'kg')}
                </button>
              )
            })}
          </div>
          <p className="type-caption text-muted-foreground">{t('gym.plates.note', { step: formatWeight(fmt, Math.min(...gym.plates) * 2, 'kg') })}</p>
        </section>
      ) : null}

      <section aria-labelledby="gym-dumbbells" className="flex flex-col gap-2">
        <h2 id="gym-dumbbells" className="type-label text-muted-foreground">
          {t('gym.dumbbells')}
        </h2>
        {unit === 'kg' ? stepChoice('dumbbell', t('gym.dumbbellStep'), DUMBBELL_STEPS) : null}
        <Group>
          <Row label={t('gym.dumbbellMax')} value={max} onClick={() => setEditing(true)} />
        </Group>
      </section>

      {unit === 'kg' ? (
        <section aria-labelledby="gym-stacks" className="flex flex-col gap-2">
          <h2 id="gym-stacks" className="type-label text-muted-foreground">
            {t('gym.stacks')}
          </h2>
          {stepChoice('cable', t('gym.cableStep'), STACK_STEPS)}
          {stepChoice('machine', t('gym.machineStep'), STACK_STEPS)}
        </section>
      ) : null}

      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('gym.saveFailed')}
        </p>
      ) : null}
      {editing ? (
        <MaxSheet
          value={gym.maxDumbbellKg === null ? '' : String(shownWeight(gym.maxDumbbellKg, unit))}
          onClose={() => setEditing(false)}
          onSave={(maxDumbbellKg) => {
            setEditing(false)
            run(saveGym(store, { maxDumbbellKg }))
          }}
        />
      ) : null}
    </div>
  )
}

function MaxSheet({ value, onSave, onClose }: { value: string; onSave: (kg: number | null) => void; onClose: () => void }) {
  const { t, lang } = useI18n()
  const unit = useWeightUnit()
  const [text, setText] = useState(() => (lang === 'sq' ? value.replace('.', ',') : value))
  const [invalid, setInvalid] = useState(false)
  const limit = Math.round(shownWeight(MAX_DUMBBELL, unit))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return onSave(null)
    const kg = parseWeight(text, unit)
    if (kg === null || kg < 1 || kg > MAX_DUMBBELL) return setInvalid(true)
    onSave(kg)
  }
  return (
    <Sheet title={t('gym.dumbbellMax')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Field label={t('gym.maxField', { unit })} hint={t('gym.maxNote')} error={invalid ? t('gym.maxInvalid', { max: limit }) : null}>
          {(props) => (
            <input
              {...props}
              inputMode="decimal"
              autoFocus
              value={text}
              onChange={(event) => {
                setInvalid(false)
                setText(event.target.value)
              }}
              className="h-11 w-full rounded-md border border-subtle bg-background px-3 text-base tabular-nums"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="xl" className="w-full">
          {t('common.save')}
        </Button>
      </form>
    </Sheet>
  )
}
