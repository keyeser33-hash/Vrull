import { Fragment, useEffect, useState } from 'react'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { LibraryPicker } from '@/components/forms/library-picker'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { workoutKey } from '@/data/lighter-day'
import { revertToday, swapToday } from '@/data/session-swap'
import { hiddenIds } from '@/data/hidden-exercises'
import { exerciseFromLibrary, type ExerciseRecord, replaceExerciseForBlock, type SetRecord, swapExerciseToday, type TrainingSnapshot } from '@/data/training'
import { readTrainingProfile } from '@/data/training-profile'
import { equipmentName, programBlockName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { alternatives } from '@/program/alternatives'
import { isFreeSlot } from '@/program/free-workout'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import type { HistorySet } from '@/program/loads'
import { sessionBests } from '@/progress/records'
import type { SessionProgress, SlotProgress } from '@/program/session-progress'
import { type SupersetGroup, supersetPlaces } from '@/program/supersets'
import type { PlannedSlot, SessionPlan } from '@/program/types'
import { cn } from '@/lib/cn'
import { AdaptRow } from './adapt-sheet'
import { rangeText, setsByExercise, setsDetail, setValue, targetText } from './session-format'
import { useLastSwap } from './swap-last-hook'
import { LastSwapRow } from './swap-rows'
import { FreeExerciseList, type FreeListActions, FreeRow } from './session-free'
import { SetCount, SHEET_OUTLINE, Thumb } from './session-parts'

// Fletët e seancës (bordet "Ushtrimet" dhe, nga 0.41, "Seanca · lista" me miniaturat). Hapen me një
// parametër në adresë (?lista, ?ndrysho, ?shkruaj), që butoni mbrapa i Android-it t'i mbyllë pa dalë nga
// stërvitja. Çdo ushtrim i listës hapet, edhe i bëri, që setet e tij të shihen dhe të ndryshohen (V58).

export function ExerciseListSheet({
  snapshot,
  progress,
  sets,
  history,
  sessionId,
  elapsed,
  busy,
  shownSlotId,
  onSelect,
  onClose,
  onChange,
  onLater,
  onDrop,
  onRestore,
  onAdapt,
  onFinish,
  onAdd,
  onRemove,
  onCancel,
  free = null,
}: {
  snapshot: TrainingSnapshot
  progress: SessionProgress
  /** Setet e seancës, sipas kohës. */
  sets: SetRecord[]
  history: HistorySet[]
  sessionId: string
  /** "24:10" */
  elapsed: string
  busy: boolean
  /** Sloti që është në ekran poshtë fletës. */
  shownSlotId: string | null
  onSelect: (slotId: string) => void
  onClose: () => void
  onChange: (slotId: string) => void
  onLater: (slotId: string) => void
  onDrop: (slotId: string) => void
  onRestore: (slotId: string) => void
  onAdapt: () => void
  onFinish: () => void
  /** "Shto ushtrim" vetëm për sot te një stërvitje e programit (V241), dhe heqja e një të shtuari. */
  onAdd: () => void
  onRemove: (exerciseId: string) => void
  /** "Anulo stërvitjen" (V251b): seanca e programit pa asnjë set. */
  onCancel: () => void
  /** Stërvitja e lirë (V231): ushtrimet shtohen, lëvizin dhe hiqen, në vend të "Përshtate", "Më vonë" dhe "Jo sot". */
  free?: FreeListActions | null
}) {
  const { t } = useI18n()
  const [confirm, setConfirm] = useState(false)
  const [openRow, setOpenRow] = useState<string | null>(null)
  // Ushtrimi i sapo shtuar del poshtë ekranit: lista shkon te ai.
  const [opened] = useState(() => new Set(snapshot.plan.slots.map((slot) => slot.slotId)))
  const remaining = progress.totalSets - progress.doneSets
  const records = new Map(sessionBests(history, sessionId).map((record) => [record.exerciseId, record]))

  const places = supersetPlaces(snapshot.plan.slots, (slot) => slot.slotId)
  const renderRow = (entry: SlotProgress, index: number) => {
    // Setet e bëra me një ushtrim tjetër para ndërrimit rrinë nën emrin e tij (V251e).
    const parts = setsByExercise(
      entry.slot.exerciseId,
      sets.filter((set) => set.slotId === entry.slot.slotId),
    )
    const row = slotRow(entry, index, parts.at(-1)!.sets)
    if (parts.length === 1) return row
    return (
      <Fragment key={entry.slot.slotId}>
        {parts.slice(0, -1).map((part) => (
          <EarlierRow key={part.exerciseId} name={snapshot.exercises[part.exerciseId]?.name ?? ''} sets={part.sets} />
        ))}
        {row}
      </Fragment>
    )
  }
  const slotRow = (entry: SlotProgress, index: number, slotSets: SetRecord[]) => {
      const name = snapshot.exercises[entry.slot.exerciseId]?.name ?? ''
      const libraryId = snapshot.exercises[entry.slot.exerciseId]?.libraryId ?? null
      const select = () => {
        onSelect(entry.slot.slotId)
        onClose()
      }
      if (isFreeSlot(entry.slot.slotId)) {
        const shown = entry.slot.slotId === shownSlotId
        return (
          <FreeRow
            key={entry.slot.slotId}
            index={index}
            last
            name={name}
            libraryId={libraryId}
            entry={entry}
            shown={shown}
            fresh={!opened.has(entry.slot.slotId)}
            open={openRow === entry.slot.slotId}
            onToggle={() => setOpenRow((current) => (current === entry.slot.slotId ? null : entry.slot.slotId))}
            onSelect={shown ? onClose : select}
            onRemove={() => {
              setOpenRow(null)
              onRemove(entry.slot.exerciseId)
            }}
          />
        )
      }
      if (entry.done >= entry.slot.sets) {
        return (
          <DoneRow
            key={entry.slot.slotId}
            index={index}
            name={name}
            libraryId={libraryId}
            entry={entry}
            sets={slotSets}
            recordKg={records.get(entry.slot.exerciseId)?.e1rmKg ?? null}
            onSelect={select}
          />
        )
      }
      if (index === progress.current) {
        return (
          <CurrentRow
            key={entry.slot.slotId}
            index={index}
            name={name}
            libraryId={libraryId}
            entry={entry}
            last={slotSets.at(-1) ?? null}
            onSelect={entry.slot.slotId === shownSlotId ? onClose : select}
            onChange={() => onChange(entry.slot.slotId)}
            onLater={() => onLater(entry.slot.slotId)}
            onDrop={() => onDrop(entry.slot.slotId)}
          />
        )
      }
      return (
        <PendingRow key={entry.slot.slotId} index={index} name={name} libraryId={libraryId} entry={entry} onSelect={select} />
      )
  }
  // Rreshtat e listës: slotet e njëpasnjëshme të një grupi dalin bashkë.
  const rows: { group: SupersetGroup | null; items: { entry: SlotProgress; index: number }[] }[] = []
  progress.slots.forEach((entry, index) => {
    const group = places.get(entry.slot.slotId)?.group ?? null
    const last = rows.at(-1)
    if (group && last?.group === group) last.items.push({ entry, index })
    else rows.push({ group, items: [{ entry, index }] })
  })

  // Pa asnjë set seanca nuk mbyllet: e lira hiqet (V231), ajo e programit anulohet (V251b).
  const empty = free !== null && sets.length === 0
  const cancels = free === null && sets.length === 0
  // "Mbyll stërvitjen" mbetet me kontur derisa të ruhen të gjitha setet, pastaj bëhet veprimi kryesor (§0.3a).
  const footer =
    confirm && remaining > 0 ? (
      <div className="flex flex-col gap-2.5">
        <p className="type-body">{empty ? t('free.discard.text') : t('session.list.confirm', { count: remaining })}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" className={SHEET_OUTLINE} onClick={() => setConfirm(false)}>
            {t('session.list.keep')}
          </Button>
          <Button variant="outline" size="lg" className={SHEET_OUTLINE} disabled={busy} onClick={empty ? free.onDiscard : onFinish}>
            {t(empty ? 'free.discard.yes' : 'session.list.confirmFinish')}
          </Button>
        </div>
      </div>
    ) : cancels ? (
      <div className="flex flex-col gap-2.5">
        <p className="type-caption text-muted-foreground">{t('session.cancel.hint')}</p>
        <Button variant="outline" size="lg" className={cn('w-full', SHEET_OUTLINE)} disabled={busy} onClick={onCancel}>
          {t('session.cancel')}
        </Button>
      </div>
    ) : empty ? (
      <Button variant="outline" size="lg" className={cn('w-full', SHEET_OUTLINE)} disabled={busy} onClick={() => (remaining > 0 ? setConfirm(true) : free.onDiscard())}>
        {t('free.discard')}
      </Button>
    ) : (
      <div className="flex flex-col gap-2.5">
        <p className="type-caption text-muted-foreground">{remaining > 0 ? t('session.list.hint', { count: remaining }) : t('session.list.hintDone')}</p>
        <Button
          variant={remaining > 0 ? 'outline' : 'primary'}
          size="lg"
          className={cn('w-full', remaining > 0 && SHEET_OUTLINE)}
          disabled={busy}
          onClick={() => (remaining > 0 ? setConfirm(true) : onFinish())}
        >
          {t('session.finish')}
        </Button>
      </div>
    )

  return (
    <Sheet title={t('session.list.title')} description={t('session.list.summary', { done: progress.doneSets, total: progress.totalSets, elapsed })} onClose={onClose} footer={footer}>
      {free ? (
        <FreeExerciseList
          progress={progress}
          exercises={snapshot.exercises}
          shownSlotId={shownSlotId}
          actions={free}
          onSelect={(slotId) => {
            if (slotId !== shownSlotId) onSelect(slotId)
            onClose()
          }}
        />
      ) : (
        <>
          <AdaptRow onOpen={onAdapt} />
          <ol className="flex flex-col gap-1.5">
            {rows.map((row) =>
              row.group ? (
                // Grupi (V110): slotet e tij bashkë, me një vijë anash dhe titullin "Superset A" / "Qark B".
                <li key={row.group.keys[0]} className="flex flex-col gap-1 border-l-2 border-ember-text pl-2">
                  <p className="px-1 type-label text-ember-text">{t(`superset.name.${row.group.kind}`, { letter: row.group.letter })}</p>
                  <ol className="flex flex-col gap-1.5">{row.items.map(({ entry, index }) => renderRow(entry, index))}</ol>
                </li>
              ) : (
                renderRow(row.items[0].entry, row.items[0].index)
              ),
            )}
          </ol>
          <Button variant="outline" size="lg" className={cn('w-full shrink-0', SHEET_OUTLINE)} onClick={onAdd}>
            <Icon name="plus" size={20} />
            {t('extra.addExercise')}
          </Button>
        </>
      )}
      {snapshot.dropped.length ? (
        // "Jo sot" (V171): ushtrimet e hequra, që kthehen me gjithë setet.
        <section aria-label={t('later.dropped')} className="flex shrink-0 flex-col gap-1 border-t border-border pt-2.5">
          <h3 className="type-label text-muted-foreground">{t('later.dropped')}</h3>
          <ul className="flex flex-col">
            {snapshot.dropped.map((slot) => {
              const name = snapshot.exercises[slot.exerciseId]?.name ?? ''
              return (
                <li key={slot.slotId} className="flex min-h-row items-center gap-3 px-3">
                  <span className="min-w-0 flex-1 type-body-strong text-muted-foreground">{name}</span>
                  <Button variant="outline" className={SHEET_OUTLINE} aria-label={t('later.restoreFor', { exercise: name })} onClick={() => onRestore(slot.slotId)}>
                    {t('later.restore')}
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </Sheet>
  )
}

/** Ushtrimi i mëparshëm i një sloti të ndërruar në mes (V251e): setet e tij, vetëm për t'u parë. */
function EarlierRow({ name, sets }: { name: string; sets: SetRecord[] }) {
  const texts = useI18n()
  return (
    <li className="flex min-h-row flex-col justify-center gap-0.5 py-1.5 pr-3 pl-10">
      <span className="type-body-strong">{name}</span>
      <span className="type-caption text-muted-foreground tabular-nums">{setsDetail(sets, texts)}</span>
    </li>
  )
}

function DoneRow({
  index,
  name,
  libraryId,
  entry,
  sets,
  recordKg,
  onSelect,
}: {
  index: number
  name: string
  libraryId: string | null
  entry: SlotProgress
  sets: SetRecord[]
  recordKg: number | null
  onSelect: () => void
}) {
  const texts = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = texts
  return (
    <li>
      <button type="button" onClick={onSelect} className="flex min-h-row w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left">
        <span aria-hidden className="w-4 shrink-0 text-center text-sm text-muted-foreground tabular-nums">
          {fmt.number(index + 1)}
        </span>
        <Thumb libraryId={libraryId} done />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body-strong">{name}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{setsDetail(sets, texts)}</span>
        {recordKg ? (
          <span className="flex items-center gap-1.5 type-caption tabular-nums">
            <Icon name="kupa" size={16} className="text-ember-text" />
            {t('session.list.record', { e1rm: formatWeight(fmt, recordKg, weightUnit, { maxDigits: 1 }) })}
          </span>
        ) : null}
      </span>
      <SetCount entry={entry} />
      <Icon name="chevron-djathtas" size={18} className="shrink-0 text-muted-foreground" />
      </button>
    </li>
  )
}

function CurrentRow({
  index,
  name,
  libraryId,
  entry,
  last,
  onSelect,
  onChange,
  onLater,
  onDrop,
}: {
  index: number
  name: string
  libraryId: string | null
  entry: SlotProgress
  last: SetRecord | null
  onSelect: () => void
  onChange: () => void
  onLater: () => void
  onDrop: () => void
}) {
  const texts = useI18n()
  const { t, fmt } = texts
  const range = rangeText(entry.slot.target, fmt) ?? targetText(entry.slot.target, texts)
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-ember-text bg-surface-2 pt-1 pb-3">
      <button type="button" aria-current="step" onClick={onSelect} className="flex min-h-row items-center gap-3 rounded-lg px-3 py-1.5 text-left">
        <span aria-hidden className="w-4 shrink-0 text-center text-sm font-bold text-ember-text tabular-nums">
          {fmt.number(index + 1)}
        </span>
        <Thumb libraryId={libraryId} done={false} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="type-body-strong">{name}</span>
          <span className="text-sm leading-[1.35] font-semibold tabular-nums">{t('session.list.now', { set: entry.done + 1, sets: entry.slot.sets, range })}</span>
          {last ? <span className="type-caption text-muted-foreground tabular-nums">{t('session.list.lastSet', { set: last.setNumber, value: setValue(last, texts, { unit: true }) })}</span> : null}
        </span>
        <SetCount entry={entry} />
      </button>
      {/* Tri veprimet (V171) në një rresht, pa ikona, që të hyjnë në 390 px. */}
      <div className="grid grid-cols-3 gap-2 px-3">
        <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} aria-label={t('session.list.change')} onClick={onChange}>
          {t('later.change')}
        </Button>
        <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} aria-label={t('later.moveFor', { exercise: name })} onClick={onLater}>
          {t('later.move')}
        </Button>
        <Button variant="outline" className={cn(SHEET_OUTLINE, 'px-2')} aria-label={t('later.dropFor', { exercise: name })} onClick={onDrop}>
          {t('later.drop')}
        </Button>
      </div>
    </li>
  )
}

function PendingRow({ index, name, libraryId, entry, onSelect }: { index: number; name: string; libraryId: string | null; entry: SlotProgress; onSelect: () => void }) {
  const texts = useI18n()
  const { t, fmt } = texts
  const range = rangeText(entry.slot.target, fmt) ?? targetText(entry.slot.target, texts)
  return (
    <li>
      <button type="button" onClick={onSelect} className="flex min-h-row w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left">
        <span aria-hidden className="w-4 shrink-0 text-center text-sm text-muted-foreground tabular-nums">
          {fmt.number(index + 1)}
        </span>
        <Thumb libraryId={libraryId} done={false} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="type-body-strong">{name}</span>
          <span className="type-caption text-muted-foreground tabular-nums">
            {t('session.sets', { count: entry.slot.sets })} · {range}
          </span>
        </span>
        {entry.done > 0 ? <SetCount entry={entry} /> : null}
      </button>
    </li>
  )
}

/**
 * "Ndrysho ushtrimin" (§6, V111): nga seanca, pa dalë nga stërvitja, me "Vetëm sot" (parazgjedhja) ose "Për
 * gjithë fazën"; nga faqja e ushtrimit te Programi, pa seancë, vetëm "Për gjithë fazën". Sipër "Alternativa për
 * të njëjtin muskul" (deri në 6, `program/alternatives.ts`), pastaj kërkimi i plotë. Kur sloti është ndërruar
 * sot, rreshti "Kthe ushtrimin e programit" e zhbën.
 */
export function ChangeExerciseSheet({
  plan,
  slot,
  exercises,
  template,
  snapshot = null,
  onClose,
}: {
  /** Plani i stërvitjes; te seanca me ushtrimet e sotme (`snapshot.plan`). */
  plan: SessionPlan
  slot: PlannedSlot
  exercises: Record<string, ExerciseRecord>
  /** `programs.template` i programit të planit. */
  template: string | null
  /** Seanca e hapur: "Vetëm sot" dhe "Kthe". Pa të, vetëm "Për gjithë fazën". */
  snapshot?: TrainingSnapshot | null
  onClose: () => void
}) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const session = snapshot?.session ?? null
  const [scope, setScope] = useState<'today' | 'block'>(session ? 'today' : 'block')
  const swaps = snapshot?.swaps ?? {}
  const current = exercises[slot.exerciseId]
  const programExerciseId = swaps[slot.slotId] ?? null
  const programExercise = programExerciseId ? exercises[programExerciseId] : undefined
  // "Për gjithë fazën" zëvendëson ushtrimin e programit, jo atë të sotëm.
  const programPlan: SessionPlan = { ...plan, slots: plan.slots.map((entry) => (swaps[entry.slotId] ? { ...entry, exerciseId: swaps[entry.slotId] } : entry)) }
  const others = plan.slots.filter((entry) => entry.slotId !== slot.slotId).map((entry) => entry.exerciseId)
  const choices = useAlternatives(current, programExerciseId ? [...others, programExerciseId] : others, exercises)
  // Zëvendësuesi i herës së fundit del i pari (V243), pa e përsëritur poshtë.
  const last = useLastSwap(slot.slotId, session?.id ?? null, [slot.exerciseId, ...others, ...(programExerciseId ? [programExerciseId] : [])])
  const today = session && snapshot ? { sessionId: session.id, workout: workoutKey(snapshot.pointer), slotId: slot.slotId } : null

  const run = (task: () => Promise<unknown>) => {
    setBusy(true)
    void task().then(onClose, () => setBusy(false))
  }
  const rest = choices?.filter((item) => item.id !== last?.exercise.id)
  const pick = (item: LibraryExercise) =>
    run(async () => {
      // "Vetëm sot": ushtrimi hyn te `exercises` para setit të parë (V144).
      if (today && scope === 'today') return swapExerciseToday(store, { ...today, library: item })
      const exerciseId = await exerciseFromLibrary(store, item)
      await replaceExerciseForBlock(store, { plan: programPlan, slotId: slot.slotId, exerciseId })
      // Pas "Për gjithë fazën" ushtrimi i sotëm është ai i programit: ndërrimi i mëparshëm i sotëm largohet.
      if (today) await swapToday(store, { ...today, exerciseId })
    })
  const block = programBlockName(t, plan.blockName, template)
  const name = current?.name ?? ''
  const description = scope === 'today' ? t('swap.todayText', { exercise: name }) : t('session.change.text', { exercise: programExercise?.name ?? name, block })

  return (
    <Sheet title={t('session.change.title')} description={description} onClose={onClose}>
      {today ? (
        <div role="group" aria-label={t('swap.scope')} className="grid shrink-0 grid-cols-2 gap-1.5">
          {(['today', 'block'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={scope === option}
              onClick={() => setScope(option)}
              className={cn(
                'h-touch rounded-md border px-2 type-body-strong',
                FOCUS_RING,
                scope === option ? 'border-foreground bg-foreground text-background' : 'border-surface-border bg-surface-2 text-foreground',
              )}
            >
              {t(option === 'today' ? 'swap.today' : 'swap.block')}
            </button>
          ))}
        </div>
      ) : null}
      {today && programExerciseId && programExercise ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => revertToday(store, { ...today, programExerciseId }))}
          className={cn('flex min-h-row w-full shrink-0 items-center gap-3 rounded-lg border border-subtle px-3 py-1.5 text-left disabled:opacity-50', FOCUS_RING)}
        >
          <Icon name="nderro" size={20} className="shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 type-body-strong">{t('swap.revert', { exercise: programExercise.name })}</span>
        </button>
      ) : null}
      <section aria-label={t('swap.alternatives')} className="flex shrink-0 flex-col gap-1">
        <h3 className="type-label text-muted-foreground">{t('swap.alternatives')}</h3>
        {choices === null || last === undefined ? (
          <p role="status" className="type-body text-muted-foreground">
            {t('swap.loading')}
          </p>
        ) : (
          <ul className="flex flex-col">
            {last ? (
              <li>
                <LastSwapRow swap={last} busy={busy} onPick={() => pick(last.exercise)} />
              </li>
            ) : null}
            {rest!.map((item) => (
              <li key={item.id} className="border-t border-border first:border-t-0">
                <button type="button" disabled={busy} onClick={() => pick(item)} className={cn('flex min-h-row w-full items-center gap-3 py-1.5 text-left disabled:opacity-50', FOCUS_RING)}>
                  <ExercisePhoto libraryId={item.id} size="square" ground="card" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span lang="en" className="type-body-strong">
                      {item.name}
                    </span>
                    <span className="type-caption text-muted-foreground">{equipmentName(t, item.equipment)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <LibraryPicker busy={busy} onPick={pick} />
    </Sheet>
  )
}

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Alternativat e ushtrimit (V111): biblioteka dhe vendi i stërvitjes lexohen kur hapet fleta. */
function useAlternatives(current: ExerciseRecord | undefined, excluded: string[], exercises: Record<string, ExerciseRecord>): LibraryExercise[] | null {
  const [choices, setChoices] = useState<{ key: string; items: LibraryExercise[] } | null>(null)
  const key = `${current?.id ?? ''}|${excluded.join(',')}`
  const exclude = excluded.flatMap((id) => (exercises[id] ? [{ name: exercises[id].name, libraryId: exercises[id].libraryId }] : []))
  useEffect(() => {
    let cancelled = false
    if (!current) return
    void Promise.all([loadLibrary(), readTrainingProfile(store), hiddenIds(store)]).then(([library, profile, hidden]) => {
      if (!cancelled) setChoices({ key, items: alternatives({ library, current, exclude, place: profile?.place ?? null, hidden }) })
    })
    return () => {
      cancelled = true
    }
    // Leximi varet vetëm nga ushtrimi dhe ushtrimet e seancës (`key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (!current) return []
  return choices?.key === key ? choices.items : null
}

/** Etiketa e qetë "Vetëm sot" pranë emrit të ushtrimit të ndërruar te seanca (V111). */
export function SwapBadge() {
  const { t } = useI18n()
  return <span className="mt-1 self-start rounded-pill border border-surface-border px-2 py-px type-caption text-muted-foreground">{t('swap.today')}</span>
}
