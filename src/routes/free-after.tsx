import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { DateRow } from '@/components/forms/date-row'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { ListRow } from '@/components/ui/list-row'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { freeWorkouts } from '@/data/free-session'
import { exerciseFromLibrary } from '@/data/training'
import { type AfterRow, freeAfterRow, saveFreeAfter } from '@/data/workout-after'
import { programDayNameInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import type { LibraryExercise } from '@/program/library'
import { AfterFooter, AfterTable } from './after-table'
import { useAfterTable } from './after-table-state'
import { capitalize, dayText } from './history-format'
import { AddExerciseSheet } from './session-free'

// "E bëra, po e shënoj" për një stërvitje të lirë (V241e): dita, ushtrimet nga biblioteka ose nga një stërvitje e bërë më
// parë, dhe e njëjta tabelë si te stërvitja e radhës. Radha e programit nuk lëviz.

export function FreeAfterPage() {
  const { t, fmt, lang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const today = localDate(store.now())
  const [date, setDate] = useState(() => shiftDate(today, -1))
  const [busy, setBusy] = useState(false)
  const table = useAfterTable([])
  const earlier = useLocalQuery(() => freeWorkouts(store), [])
  const empty = table.items.length === 0
  const closePicker = () => (location.key === 'default' ? setParams({ lira: '1' }, { replace: true }) : navigate(-1))

  async function append(exerciseIds: readonly string[]) {
    setBusy(true)
    try {
      const rows = await Promise.all(exerciseIds.map((id) => freeAfterRow(store, id)))
      table.append(rows.filter((row): row is AfterRow => row !== null))
    } finally {
      setBusy(false)
    }
  }

  async function pick(item: LibraryExercise) {
    closePicker()
    await append([await exerciseFromLibrary(store, item)])
  }

  async function save() {
    if (busy || table.done === 0 || table.missing > 0) return
    setBusy(true)
    try {
      const sessionId = await saveFreeAfter(store, date, table.picked())
      if (sessionId) navigate(`/seanca/mbyllja/${sessionId}`, { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <BackHeader title={t('after.title')} subtitle={t('free.title')} fallback="/programi" back={t('after.back')} />
      <p className="type-body text-muted-foreground">{t(empty ? 'extra.after.empty' : 'extra.after.intro')}</p>
      <DateRow
        label={t('extra.after.date')}
        shown={capitalize(fmt.date(new Date(`${date}T12:00:00`), { year: date.slice(0, 4) !== today.slice(0, 4) }), lang)}
        date={date}
        max={today}
        onDate={(next) => setDate(next <= today ? next : today)}
        className={surfaceClass}
      />
      {empty ? null : <AfterTable table={table} counted />}
      <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={() => setParams({ lira: '1', shto: '1' })}>
        <Icon name="plus" size={20} />
        {t('extra.addExercise')}
      </Button>
      {empty && earlier?.length ? (
        <section aria-labelledby="free-after-earlier" className="flex flex-col gap-1">
          <h2 id="free-after-earlier" className="type-label text-muted-foreground">
            {t('free.sheet.earlier')}
          </h2>
          <ul className="flex flex-col">
            {earlier.map((workout) => (
              <ListRow
                key={workout.id}
                name={t('free.sheet.repeat', { name: programDayNameInSentence(t, workout.dayName, null, lang), date: dayText(fmt, workout.date, today) })}
                detail={workout.names.join(', ')}
                onSelect={() => void append(workout.exercises.map((entry) => entry.exerciseId))}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {empty ? null : <AfterFooter table={table} busy={busy} onSave={() => void save()} />}
      {params.has('shto') ? <AddExerciseSheet busy={busy} onPick={(item) => void pick(item)} onClose={closePicker} /> : null}
    </div>
  )
}
