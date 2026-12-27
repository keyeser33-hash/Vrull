import { Link } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { ListRow } from '@/components/ui/list-row'
import { store, useLocalQuery } from '@/data/app-data'
import { type FreeWorkout, freeWorkouts, startFreeSession } from '@/data/free-session'
import { programDayNameInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import type { FreeExercise } from '@/program/free-workout'
import { dayText } from './history-format'
import { useStartWorkout } from './start-workout'

// "Stërvitje e lirë" te Programi (V231a): rreshti pranë "Të gjitha programet" dhe shtrirjes, edhe pa program aktiv, dhe
// fleta (`?lire=1`) me "Nis bosh" dhe stërvitjet e lira të bëra më parë.

/** `programme`: ka një program në mes, që fleta të thotë se radha e tij nuk lëviz. */
export function FreeWorkoutRow({ programme = false }: { programme?: boolean }) {
  const { t } = useI18n()
  const [open, show, close] = useSheetParam('lire')
  const starter = useStartWorkout()
  const start = (exercises: FreeExercise[] = []) => void starter.start(undefined, () => startFreeSession(store, exercises))
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => show()} className={cn(buttonVariants({ variant: 'outline' }), 'h-12 justify-between rounded-md px-3.5')}>
        {t('free.title')}
        <Icon name="plus" size={20} />
      </button>
      {open ? <FreeWorkoutSheet programme={programme} starter={starter} onStart={start} onClose={() => void close()} /> : null}
      {starter.sheet}
    </>
  )
}

function FreeWorkoutSheet({ programme, starter, onStart, onClose }: { programme: boolean; starter: ReturnType<typeof useStartWorkout>; onStart: (exercises?: FreeExercise[]) => void; onClose: () => void }) {
  const { t } = useI18n()
  const workouts = useLocalQuery(() => freeWorkouts(store), [])
  return (
    <Sheet
      title={t('free.title')}
      description={t(programme ? 'free.sheet.textProgramme' : 'free.sheet.text')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-1">
          <Button variant="primary" size="xl" className="w-full" aria-busy={starter.busy || undefined} onClick={() => onStart()}>
            {starter.label(t('free.sheet.empty'))}
          </Button>
          {/* Një ditë e shkuar (V241e); fleta i lë vendin tabelës, që "mbrapa" të kthehet te Programi. */}
          <Link to="/programi/shenoje?lira=1" replace className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'w-full normal-case')}>
            {t('after.open')}
          </Link>
        </div>
      }
    >
      {workouts?.length ? (
        <ul aria-label={t('free.sheet.earlier')} className="flex flex-col">
          {workouts.map((workout) => (
            <RepeatRow key={workout.id} workout={workout} onStart={() => onStart(workout.exercises)} />
          ))}
        </ul>
      ) : null}
    </Sheet>
  )
}

/** "Përsërite: krahë, shpatulla · 22 dhjetor", me ushtrimet poshtë. */
function RepeatRow({ workout, onStart }: { workout: FreeWorkout; onStart: () => void }) {
  const { t, fmt, lang } = useI18n()
  return (
    <ListRow
      name={t('free.sheet.repeat', { name: programDayNameInSentence(t, workout.dayName, null, lang), date: dayText(fmt, workout.date, localDate(store.now())) })}
      detail={workout.names.join(', ')}
      onSelect={onStart}
    />
  )
}
