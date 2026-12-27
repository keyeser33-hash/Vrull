import { useMemo, useState } from 'react'
import { shownWeight, toKg, useWeightUnit } from '@/lib/weight-unit'
import { useNavigate } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { Segmented } from '@/components/ui/segmented'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type AfterRow, type AfterSet, afterTracking, saveWorkoutAfter, validAfterSet, workoutAfter, type WorkoutAfter } from '@/data/workout-after'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { EditorFooter } from './builder-parts'
import { dotted, setsText } from './programme-format'

// "E bëra, po e shënoj" (V74, V75; bordi "4 · Regjistro pas stërvitjes" te kanavaca "Vrull - Propozimi UX"): e gjithë
// stërvitja e radhës në një tabelë, për kë i shënon setet pas palestrës. Çdo ushtrim është një rresht me peshën dhe
// përsëritjet e synimit të sotëm (V144) dhe me "Bërë" të ndezur; ndryshohet vetëm çfarë ndryshoi. Kur setet janë njësoj,
// një fushë i ndryshon të gjitha; "Setet veç e veç" i hap një nga një. Ruajtja mbyll stërvitjen sot ose dje.

/** Vlerat e një seti siç shkruhen te fushat. */
interface Draft {
  weight: string
  reps: string
}

interface RowState {
  done: boolean
  open: boolean
  sets: Draft[]
}

/** Numër nga fusha: presja dhe pika vlejnë të dyja; bosh ose i pavlefshëm = null. */
function parse(text: string, max: number): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
}

const uniform = (sets: readonly Draft[]) => sets.every((set) => set.weight === sets[0].weight && set.reps === sets[0].reps)

export function WorkoutAfterPage() {
  const { t } = useI18n()
  const view = useLocalQuery(() => workoutAfter(store), [])
  if (view === undefined) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('after.title')} fallback="/programi" back={t('after.back')} />
        <div aria-hidden className="h-24 rounded-lg bg-surface" />
        <div aria-hidden className="h-24 rounded-lg bg-surface" />
      </div>
    )
  }
  if (view === null) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('after.title')} fallback="/programi" back={t('after.back')} />
        <p className="type-body text-muted-foreground">{t('after.none')}</p>
      </div>
    )
  }
  return <AfterForm view={view} />
}

function AfterForm({ view: opened }: { view: WorkoutAfter }) {
  // Fletorja mbetet ajo e stërvitjes që u hap: ruajtja e çon programin te stërvitja tjetër para se të hapet mbyllja, dhe ushtrimet e
  // saj nuk kanë rreshta këtu.
  const [view] = useState(opened)
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const navigate = useNavigate()
  const text = (value: number | null) => (value === null ? '' : fmt.number(value))
  // Pesha shkruhet në njësinë e zgjedhur dhe ruhet në kg (V115).
  const weightText = (kg: number | null) => (kg === null ? '' : fmt.number(shownWeight(kg, unit)))
  const maxWeight = unit === 'lb' ? 2200 : 999
  const kgOf = (input: string) => {
    const value = parse(input, maxWeight)
    return value === null ? null : toKg(value, unit)
  }
  const initial = useMemo<RowState[]>(
    () =>
      view.rows.map((row) => {
        const sets = row.sets.map((set) => ({ weight: weightText(set.weightKg), reps: text(afterTracking(row) === 'timed' ? set.seconds : set.reps) }))
        return { done: true, open: !uniform(sets), sets }
      }),
    // Vlerat fillestare lexohen një herë: një rilexim i bazës nuk i prish ato që po shkruhen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const [rows, setRows] = useState(initial)
  const [yesterday, setYesterday] = useState(false)
  const [busy, setBusy] = useState(false)
  // Fusha del si gabim vetëm pasi përdoruesi e preku (V74): të paprekurat mbeten asnjanëse.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())
  const touch = (key: string) => setTouched((current) => (current.has(key) ? current : new Set(current).add(key)))

  const values = (row: AfterRow, state: RowState): AfterSet[] =>
    state.sets.map((set) => {
      const amount = parse(set.reps, 999)
      const tracking = afterTracking(row)
      return { weightKg: tracking === 'weight_reps' ? kgOf(set.weight) : null, reps: tracking === 'timed' ? null : amount, seconds: tracking === 'timed' ? amount : null }
    })
  const invalid = (index: number) => rows[index].done && values(view.rows[index], rows[index]).some((set) => !validAfterSet(set, afterTracking(view.rows[index])))
  const done = rows.filter((row) => row.done).length
  const changed = rows.filter((row, index) => row.done && JSON.stringify(row.sets) !== JSON.stringify(initial[index].sets)).length
  const missing = rows.filter((_, index) => invalid(index)).length

  const update = (index: number, change: (row: RowState) => RowState) => setRows((current) => current.map((row, at) => (at === index ? change(row) : row)))
  const setField = (index: number, set: number | null, field: keyof Draft, value: string) =>
    update(index, (row) => ({ ...row, sets: row.sets.map((entry, at) => (set === null || at === set ? { ...entry, [field]: value } : entry)) }))

  async function save() {
    if (busy || done === 0 || missing > 0) return
    setBusy(true)
    try {
      const today = localDate(store.now())
      // Një fushë e paprekur mbart vlerën e saj të saktë: te lb teksti i rrumbullakosur do ta ndryshonte peshën (V251a).
      const exact = (row: AfterRow, index: number) =>
        values(row, rows[index]).map((set, at): AfterSet => {
          const [now, was, saved] = [rows[index].sets[at], initial[index].sets[at], row.sets[at]]
          const amount = now.reps === was.reps ? saved : set
          return { weightKg: now.weight === was.weight ? saved.weightKg : set.weightKg, reps: amount.reps, seconds: amount.seconds }
        })
      const picked = view.rows.flatMap((row, index) => (rows[index].done ? [{ ...row, sets: exact(row, index) }] : []))
      const sessionId = await saveWorkoutAfter(store, yesterday ? shiftDate(today, -1) : today, picked)
      if (sessionId) navigate(`/seanca/mbyllja/${sessionId}`, { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <BackHeader title={t('after.title')} subtitle={dotted([t('programme.workout', { number: view.dayNumber }), programDayName(t, view.dayName, view.template)])} fallback="/programi" back={t('after.back')} />
      <p className="type-body text-muted-foreground">{t('after.intro')}</p>

      <Segmented
        label={t('after.when')}
        options={[
          { value: '0', label: t('after.today') },
          { value: '1', label: t('after.yesterday') },
        ]}
        value={yesterday ? '1' : '0'}
        onChange={(value) => setYesterday(value === '1')}
      />

      <ul className="flex flex-col gap-2">
        {view.rows.map((row, index) => {
          const state = rows[index]
          const tracking = afterTracking(row)
          const weighted = tracking === 'weight_reps'
          const amountLabel = tracking === 'timed' ? t('after.seconds') : t('after.reps')
          const name = row.exercise.name
          return (
            <li key={row.slot.slotId} className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-3', state.done ? null : 'opacity-60')}>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={state.done}
                  aria-label={t('after.done', { exercise: name })}
                  onClick={() => update(index, (current) => ({ ...current, done: !current.done }))}
                  className={cn(
                    'flex size-touch shrink-0 items-center justify-center rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                    state.done ? 'border-foreground bg-foreground text-background' : 'border-subtle text-transparent',
                  )}
                >
                  <Icon name="zgjedhur" size={22} />
                </button>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="type-body-strong">{name}</span>
                  <span className="type-caption text-muted-foreground tabular-nums">{setsText(fmt, row.slot.sets, row.slot.target)}</span>
                </div>
                {/* Te rreshti i emrit (V225h), që karta të mos marrë një rresht vetëm për këtë. */}
                {state.done && state.sets.length > 1 ? (
                  <button
                    type="button"
                    aria-expanded={state.open}
                    onClick={() => update(index, (current) => ({ ...current, open: !current.open }))}
                    className="min-h-touch max-w-24 shrink-0 rounded-md text-right text-[13px] leading-tight font-medium text-muted-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    {t(state.open ? 'after.together' : 'after.perSet')}
                  </button>
                ) : null}
              </div>
              {state.done ? (
                <>
                  {(state.open ? state.sets.map((_, set) => set) : [null]).map((set) => {
                    const draft = state.sets[set ?? 0]
                    const key = `${index}:${set ?? 'all'}`
                    const which = set === null ? name : t('after.setOf', { exercise: name, set: set + 1 })
                    return (
                      <div key={set ?? 'all'} className="flex items-center gap-2">
                        <span className="w-14 shrink-0 type-caption text-muted-foreground tabular-nums">{set === null ? t('after.allSets', { count: state.sets.length }) : t('session.setLabel', { set: String(set + 1) })}</span>
                        {weighted ? (
                          <label className="flex min-w-0 flex-1 items-center gap-1.5">
                            <input
                              inputMode="decimal"
                              aria-label={t('after.weightFor', { exercise: which, unit })}
                              aria-invalid={(touched.has(`${key}:weight`) && (kgOf(draft.weight) === null || kgOf(draft.weight) === 0)) || undefined}
                              value={draft.weight}
                              onBlur={() => touch(`${key}:weight`)}
                              onChange={(event) => {
                                touch(`${key}:weight`)
                                setField(index, set, 'weight', event.target.value)
                              }}
                              className={cn(inputClass, 'min-w-0 px-2 text-center font-display text-xl font-extrabold')}
                            />
                            <span className="type-caption text-muted-foreground">{unit}</span>
                          </label>
                        ) : null}
                        <label className="flex min-w-0 flex-1 items-center gap-1.5">
                          <input
                            inputMode="numeric"
                            aria-label={t('after.amountFor', { amount: amountLabel, exercise: which })}
                            aria-invalid={(touched.has(`${key}:reps`) && !parse(draft.reps, 999)) || undefined}
                            value={draft.reps}
                            onBlur={() => touch(`${key}:reps`)}
                            onChange={(event) => {
                              touch(`${key}:reps`)
                              setField(index, set, 'reps', event.target.value)
                            }}
                            className={cn(inputClass, 'min-w-0 px-2 text-center font-display text-xl font-extrabold')}
                          />
                          <span className="type-caption text-muted-foreground">{tracking === 'timed' ? 's' : t('after.repsShort')}</span>
                        </label>
                      </div>
                    )
                  })}
                </>
              ) : null}
            </li>
          )
        })}
      </ul>

      <EditorFooter>
        <p aria-live="polite" className="type-caption text-muted-foreground tabular-nums">
          {missing > 0 ? t('after.missing', { count: missing }) : dotted([t('after.count', { done, total: rows.length }), changed > 0 ? t('after.changed', { count: changed }) : null])}
        </p>
        <Button variant="primary" size="xl" className="w-full" disabled={busy || done === 0 || missing > 0} onClick={() => void save()}>
          {t('after.save')}
        </Button>
      </EditorFooter>
    </div>
  )
}
