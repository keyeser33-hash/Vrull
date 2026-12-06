import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DayPicker } from '@/components/forms/day-picker'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { activeHabits, addHabit, archiveHabit, habitLogsBetween, setHabitDone, updateHabit } from '@/data/habits'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { ALL_DAYS, type Habit, habitsForDay, MAX_HABITS, MAX_NAME, validateHabit } from '@/progress/habits'
import { HABIT_DATE_PARAM, HABIT_ID_PARAM, HABIT_SHEET, HABITS_SHEET, SHEET } from './sheet-params'

// Fletat e zakoneve (V122): ditës (një prekje për çdo zakon) dhe ndryshimit/shtimit (emri, ditët, "Hiq zakonin"). Hapen me
// parametra adrese, që butoni mbrapa i mbyllë. Fleta e shtimit pa asnjë zakon ofron 4 shembuj që shtohen me një prekje.

const HABIT_EXAMPLES = ['steps', 'sleep', 'sugar', 'stretch'] as const

export function HabitSheetHost() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const sheet = params.get(SHEET)
  const close = () => navigate(-1)
  if (sheet === HABITS_SHEET) {
    const date = params.get(HABIT_DATE_PARAM)
    return date ? <DaySheet date={date} onClose={close} /> : null
  }
  if (sheet === HABIT_SHEET) return <EditHost id={params.get(HABIT_ID_PARAM)} onClose={close} />
  return null
}

function DaySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const data = useLocalQuery(async () => ({ habits: await activeHabits(store), logs: await habitLogsBetween(store, date, date) }), [date])
  const rows = data ? habitsForDay(data.habits, date) : []
  const done = (habit: Habit) => Boolean(data?.logs.some((log) => log.habitId === habit.id && log.done))
  return (
    <Sheet
      title={t('habits.day.title')}
      onClose={onClose}
      footer={
        <Button variant="secondary" size="lg" className="w-full" onClick={() => navigate('/progresi/zakonet', { replace: true })}>
          {t('habits.day.manage')}
        </Button>
      }
    >
      <ul role="group" aria-label={t('habits.day.title')} className="flex flex-col">
        {rows.map((habit) => {
          const checked = done(habit)
          return (
            <li key={habit.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => void setHabitDone(store, habit.id, date, !checked)}
                className="flex min-h-row w-full items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              >
                <span
                  aria-hidden
                  className={cn('flex size-7 shrink-0 items-center justify-center rounded-sm border-2', checked ? 'border-foreground bg-foreground text-background' : 'border-subtle text-transparent')}
                >
                  <Icon name="zgjedhur" size={18} />
                </span>
                <span className="type-body-strong min-w-0 flex-1">{habit.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

function EditHost({ id, onClose }: { id: string | null; onClose: () => void }) {
  const data = useLocalQuery(() => activeHabits(store), [])
  if (!data) return null
  const habit = id ? data.find((item) => item.id === id) : null
  if (id && !habit) return null
  return <HabitSheet habit={habit ?? null} count={data.length} onClose={onClose} />
}

export function HabitSheet({ habit, count, onClose }: { habit: Habit | null; count: number; onClose: () => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(habit?.name ?? '')
  const [days, setDays] = useState<number[]>(habit?.days ?? [...ALL_DAYS])
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // Gabimi i emrit del vetëm pasi përdoruesi ka shkruar ose ka provuar ruajtjen (jo sapo hapet fleta bosh).
  const [touched, setTouched] = useState(false)
  const [rejected, setRejected] = useState(false)
  const valid = validateHabit({ name, days }) !== null
  const full = !habit && count >= MAX_HABITS
  // Fleta mbyllet vetëm kur puna u krye; null/false (kufiri 6, vlerë e pavlefshme) e lë të hapur me mesazhin.
  const finish = (work: Promise<unknown>) => {
    setBusy(true)
    void work
      .then((result) => {
        if (result === null || result === false) {
          setTouched(true)
          setRejected(true)
        } else onClose()
      })
      .finally(() => setBusy(false))
  }
  const save = () => finish(habit ? updateHabit(store, habit.id, { name, days }) : addHabit(store, { name, days }))
  return (
    <Sheet
      title={t(habit ? 'habits.sheet.edit' : 'habits.sheet.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {(!valid && touched) || (rejected && habit) ? <p className="type-caption text-danger">{t('habits.sheet.invalid', { max: MAX_NAME })}</p> : null}
          {full || (rejected && !habit) ? <p className="type-caption text-muted-foreground">{t('habits.limit', { count: MAX_HABITS })}</p> : null}
          <Button variant="primary" size="lg" className="w-full" disabled={!valid || busy || full} onClick={save}>
            {t('habits.sheet.save')}
          </Button>
          {habit ? (
            <>
              <Button variant="outline" size="lg" className={cn('w-full', confirming && 'text-danger')} disabled={busy} onClick={() => (confirming ? finish(archiveHabit(store, habit.id)) : setConfirming(true))}>
                {t(confirming ? 'habits.sheet.removeConfirm' : 'habits.sheet.remove')}
              </Button>
              {confirming ? <p className="type-caption text-muted-foreground">{t('habits.sheet.removeNote')}</p> : null}
            </>
          ) : null}
        </div>
      }
    >
      <label className="flex shrink-0 flex-col gap-1.5">
        <span className="type-caption text-muted-foreground">{t('habits.sheet.name')}</span>
        <input value={name} maxLength={MAX_NAME} autoComplete="off" placeholder={t('habits.sheet.namePlaceholder')} onChange={(event) => {
            setTouched(true)
            setRejected(false)
            setName(event.currentTarget.value)
          }} className={inputClass} />
      </label>
      <div className="flex shrink-0 flex-col gap-1.5">
        <span id="habit-days" className="type-caption text-muted-foreground">
          {t('habits.sheet.days')}
        </span>
        <DayPicker value={days} onChange={(next) => {
            setTouched(true)
            setDays(next)
          }} labelledBy="habit-days" />
      </div>
      {!habit && count === 0 ? <Examples onAdded={onClose} /> : null}
    </Sheet>
  )
}

/** Katër shembuj, çdo ditë: një prekje e shton zakonin dhe e mbyll fletën. */
export function Examples({ onAdded }: { onAdded?: () => void }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const add = async (name: string) => {
    if (busy) return
    setBusy(true)
    try {
      // Pa dublikat: i njëjti emër aktiv nuk shtohet dy herë.
      if ((await activeHabits(store)).some((habit) => habit.name === name)) return
      if ((await addHabit(store, { name, days: [...ALL_DAYS] })) !== null) onAdded?.()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <h3 className="type-label text-muted-foreground">{t('habits.examples.title')}</h3>
      <div className="flex flex-wrap gap-2">
        {HABIT_EXAMPLES.map((key) => (
          <button
            key={key}
            type="button"
            disabled={busy}
            onClick={() => void add(t(`habits.example.${key}`))}
            className="min-h-11 rounded-pill border border-subtle bg-surface px-3.5 text-[15px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t(`habits.example.${key}`)}
          </button>
        ))}
      </div>
    </div>
  )
}
