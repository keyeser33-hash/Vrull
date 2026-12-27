import { useEffect, useRef, useState } from 'react'
import { LibraryPicker } from '@/components/forms/library-picker'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import type { TrainingSnapshot } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { FREE_MAX_SETS } from '@/program/free-workout'
import type { LibraryExercise } from '@/program/library'
import type { SessionProgress, SlotProgress } from '@/program/session-progress'
import { rangeText, targetText } from './session-format'
import { SetCount, SHEET_OUTLINE, Thumb } from './session-parts'

// Pjesët që ka vetëm seanca e lirë (V231b): fillimi bosh, zgjedhja e një ushtrimi (`?shto=`), numri i seteve dhe lista ku
// ushtrimet lëvizin dhe hiqen. Pjesa tjetër e ekranit është ajo e çdo seance (`session.tsx`).

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Seanca pa asnjë ushtrim. Veprimet janë te fundi i ekranit. */
export function FreeEmpty() {
  const { t } = useI18n()
  return (
    <main className="flex flex-1 flex-col gap-2 px-4 pt-1">
      <h1 className="type-display-l">{t('free.title')}</h1>
      <p className="type-body text-muted-foreground">{t('free.empty.text')}</p>
    </main>
  )
}

/** Biblioteka me kërkimin dhe filtrat (V216), për të shtuar një ushtrim te seanca. */
export function AddExerciseSheet({ busy, today = false, onPick, onClose }: { busy: boolean; /** Te një stërvitje e programit (V241): vetëm për sot. */ today?: boolean; onPick: (exercise: LibraryExercise) => void; onClose: () => void }) {
  const { t } = useI18n()
  return (
    <Sheet title={t('free.add')} description={t(today ? 'extra.add.text' : 'free.add.text')} onClose={onClose}>
      <LibraryPicker busy={busy} onPick={onPick} />
    </Sheet>
  )
}

/** "Hiq një set" dhe "Shto një set" poshtë tabelës; një set i bërë fshihet te fleta e tij. */
export function FreeSetCount({ sets, done, ground = 'page', onChange }: { sets: number; done: number; ground?: 'page' | 'card'; onChange: (sets: number) => void }) {
  const { t } = useI18n()
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="secondary" ground={ground} className="px-2" disabled={sets <= Math.max(1, done)} onClick={() => onChange(sets - 1)}>
        {t('free.sets.remove')}
      </Button>
      <Button variant="secondary" ground={ground} className="px-2" disabled={sets >= FREE_MAX_SETS} onClick={() => onChange(sets + 1)}>
        {t('free.sets.add')}
      </Button>
    </div>
  )
}

export interface FreeListActions {
  onAdd: () => void
  onMove: (exerciseId: string, direction: -1 | 1) => void
  onRemove: (exerciseId: string) => void
  /** "Hiqe stërvitjen", kur nuk ka asnjë set. */
  onDiscard: () => void
}

/** Ushtrimet e seancës së lirë: prekja hap ushtrimin, "…" hap "Lart", "Poshtë" dhe "Hiqe". */
export function FreeExerciseList({
  progress,
  exercises,
  shownSlotId,
  actions,
  onSelect,
}: {
  progress: SessionProgress
  exercises: TrainingSnapshot['exercises']
  shownSlotId: string | null
  actions: FreeListActions
  onSelect: (slotId: string) => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      {progress.slots.length ? (
        <ol className="flex flex-col gap-1.5">
          {progress.slots.map((entry, index) => (
            <FreeRow
              key={entry.slot.slotId}
              index={index}
              last={index === progress.slots.length - 1}
              name={exercises[entry.slot.exerciseId]?.name ?? ''}
              libraryId={exercises[entry.slot.exerciseId]?.libraryId ?? null}
              entry={entry}
              shown={entry.slot.slotId === shownSlotId}
              open={open === entry.slot.slotId}
              onToggle={() => setOpen((current) => (current === entry.slot.slotId ? null : entry.slot.slotId))}
              onSelect={() => onSelect(entry.slot.slotId)}
              onMove={(direction) => actions.onMove(entry.slot.exerciseId, direction)}
              onRemove={() => {
                setOpen(null)
                actions.onRemove(entry.slot.exerciseId)
              }}
            />
          ))}
        </ol>
      ) : (
        <p className="type-body text-muted-foreground">{t('free.empty.text')}</p>
      )}
      <Button variant="outline" size="lg" className={cn('w-full', SHEET_OUTLINE)} onClick={actions.onAdd}>
        <Icon name="plus" size={20} />
        {t('free.add')}
      </Button>
    </>
  )
}

/** Pa `onMove` (ushtrimi i shtuar te një stërvitje e programit, V241) rreshti vetëm hiqet. */
export function FreeRow({
  index,
  last,
  name,
  libraryId,
  entry,
  shown,
  fresh = false,
  open,
  onToggle,
  onSelect,
  onMove,
  onRemove,
}: {
  index: number
  last: boolean
  name: string
  libraryId: string | null
  entry: SlotProgress
  shown: boolean
  /** I sapo shtuar: lista shkon te ai. */
  fresh?: boolean
  open: boolean
  onToggle: () => void
  onSelect: () => void
  onMove?: (direction: -1 | 1) => void
  onRemove: () => void
}) {
  const texts = useI18n()
  const { t, fmt } = texts
  // Një ushtrim me sete të bëra pyet: bashkë me të fshihen edhe ato.
  const [asking, setAsking] = useState(false)
  const range = rangeText(entry.slot.target, fmt) ?? targetText(entry.slot.target, texts)
  const row = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (fresh) row.current?.scrollIntoView?.({ block: 'center' })
  }, [fresh])
  return (
    <li ref={row} className={cn('flex flex-col rounded-lg border', shown ? 'border-ember-text bg-surface-2' : open ? 'border-subtle' : 'border-transparent')}>
      <div className="flex items-center">
        <button type="button" aria-current={shown ? 'step' : undefined} onClick={onSelect} className={cn('flex min-h-row min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5 pl-3 text-left', FOCUS_RING)}>
          <span aria-hidden className={cn('w-4 shrink-0 text-center text-sm tabular-nums', shown ? 'font-bold text-ember-text' : 'text-muted-foreground')}>
            {fmt.number(index + 1)}
          </span>
          <Thumb libraryId={libraryId} done={entry.done >= entry.slot.sets} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong">{name}</span>
            <span className="type-caption text-muted-foreground tabular-nums">
              {t('session.sets', { count: entry.slot.sets })} · {range}
            </span>
          </span>
          {entry.done > 0 ? <SetCount entry={entry} /> : null}
        </button>
        <Button
          variant="ghost"
          size="icon"
          aria-expanded={open}
          aria-label={t(onMove ? 'free.row.manage' : 'free.row.removeFor', { exercise: name })}
          className="mr-1 text-muted-foreground"
          onClick={() => {
            setAsking(false)
            onToggle()
          }}
        >
          <Icon name="me-shume" size={20} />
        </Button>
      </div>
      {!open ? null : asking ? (
        <div role="alert" className="flex flex-col gap-2 px-3 pb-3">
          <p className="type-body">{t('free.row.removeText', { count: entry.done })}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2 text-danger')} onClick={onRemove}>
              {t('free.row.removeYes')}
            </Button>
          </div>
        </div>
      ) : (
        <div className={cn('grid gap-2 px-3 pb-3', onMove && 'grid-cols-3')}>
          {onMove ? (
            <>
              <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} disabled={index === 0} aria-label={t('free.row.upFor', { exercise: name })} onClick={() => onMove(-1)}>
                {t('free.row.up')}
              </Button>
              <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} disabled={last} aria-label={t('free.row.downFor', { exercise: name })} onClick={() => onMove(1)}>
                {t('free.row.down')}
              </Button>
            </>
          ) : null}
          <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} aria-label={t('free.row.removeFor', { exercise: name })} onClick={() => (entry.done > 0 ? setAsking(true) : onRemove())}>
            {t('free.row.remove')}
          </Button>
        </div>
      )}
    </li>
  )
}
