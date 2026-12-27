import { formatWeight, formatWeightNumber, useWeightUnit, weightUnit as phoneUnit } from '@/lib/weight-unit'
import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icons'
import type { SetRecord } from '@/data/training'
import type { Format } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import type { SetRow } from '@/program/set-table'
import type { Target, Tracking } from '@/program/types'
import { editable, previousText, referenceLabel, setValue, targetShort } from './session-format'

// Tabela e seteve të seancës (SPEC §0.3g, V58; bordet "Seanca · seti 1", "· seti 3", "Ndrysho",
// "Pushimi · Zhbëj"): një rresht për çdo set, me "Herën e kaluar", kg, përsëritjet dhe ✓. Rreshti aktiv
// është karta e madhe që jep prindi (stepper-i); te pushimi është një rresht i theksuar me "tani". Setet e
// ruajtura janë rreshta të ulët që preken për t'u ndryshuar (rekordi me kupën, në `insight`); setet që vijnë
// tregojnë synimin. Rreshtat vijnë nga `program/set-table.ts`.

/** Përsëritjet e një seti të ruajtur me segmentet: "6+5". */
const repsWithSegments = (set: SetRecord, fmt: Format) => `${fmt.number(set.reps ?? 0)}${set.segments.map((segment) => `+${fmt.number(segment.reps)}`).join('')}`

// Kolona e parë mban numrin dhe etiketën ("rest-pause", "rekord") pa e prerë. Përsëritjet janë në rem, që me shkronja
// të mëdha "10–12" të mbetet i plotë (V267g); numri i setit ngushtohet i pari, "Herën e kaluar" mban të paktën 44 px.
const COLUMNS = {
  weighted: 'grid-cols-[minmax(40px,58px)_minmax(44px,1fr)_minmax(50px,54px)_3.5rem_32px]',
  timed: 'grid-cols-[58px_minmax(0,1fr)_minmax(64px,80px)_32px]',
}

export function SetTable({
  rows,
  tracking,
  target,
  records,
  dropTo,
  restPauseSeconds,
  active,
  compact = false,
  onEdit,
  className,
}: {
  rows: SetRow<SetRecord>[]
  tracking: Tracking
  target: Target
  /** Setet që ishin rekord në kohën e tyre (`sessionSetRecords`). */
  records: ReadonlyMap<string, unknown>
  /** Pesha e drop set-it, kur dihet ("Pastaj 52,5 kg, pa pushim"). */
  dropTo: number | null
  restPauseSeconds: number | null
  /** Karta e rreshtit aktiv (stepper-i); pa të rreshti aktiv del si rresht i theksuar me "tani". */
  active?: ReactNode
  /** Te pushimi: rreshta më të ngjeshur brenda kartës. */
  compact?: boolean
  onEdit?: (set: SetRecord) => void
  className?: string
}) {
  const { t } = useI18n()
  const weightUnit = useWeightUnit()
  const timed = tracking === 'timed'
  const columns = timed ? COLUMNS.timed : COLUMNS.weighted
  // Referenca vjen nga e njëjta seancë për çdo set, ndaj një emër për gjithë kolonën (V169a).
  const reference = rows.find((row) => row.previous)?.previous ?? null
  return (
    <section aria-label={t('session.table.title')} className={cn('flex flex-col', className)}>
      <div aria-hidden className={cn('grid items-center gap-x-1.5 px-2 pb-1.5 text-xs leading-tight font-semibold text-muted-foreground', columns)}>
        <span>{t('session.table.set')}</span>
        {/* "Phase 1 · Week 2" nuk zë në një rresht: java kalon poshtë, sepse ajo e thotë krahasimin. */}
        <span className="flex min-w-0 flex-wrap gap-x-1">
          {referenceLabel(reference, t).split(' · ').map((part, index, parts) => (
            <span key={index} className={index === 0 ? 'max-w-full break-words' : 'whitespace-nowrap'}>
              {index < parts.length - 1 ? `${part} ·` : part}
            </span>
          ))}
        </span>
        {timed ? null : <span>{t('session.table.kg', { unit: weightUnit })}</span>}
        <span className="min-w-0 break-words">{timed ? t('session.table.seconds') : t('session.table.reps')}</span>
        <span className="flex justify-center">
          <Icon name="zgjedhur" size={14} />
        </span>
      </div>
      <ol className={cn('flex flex-col', compact ? 'gap-0.5' : 'gap-1')}>
        {rows.map((row) =>
          row.state === 'active' && active ? (
            <li key={row.setNumber} aria-current="step">
              {active}
            </li>
          ) : (
            <TableRow
              key={row.setNumber}
              row={row}
              tracking={tracking}
              target={target}
              columns={columns}
              record={row.saved ? records.has(row.saved.id) : false}
              note={row.state === 'saved' ? null : techniqueNote(row, dropTo, restPauseSeconds)}
              compact={compact}
              onEdit={onEdit}
            />
          ),
        )}
      </ol>
    </section>
  )
}

/** "Pastaj 52,5 kg, pa pushim" nën setin e fundit me drop set, ose rest-pause me pushimin e vet. */
function techniqueNote(row: SetRow<SetRecord>, dropTo: number | null, restPauseSeconds: number | null) {
  if (row.technique === 'drop_set') return { kind: 'drop' as const, dropTo }
  if (row.technique === 'rest_pause') return { kind: 'restPause' as const, seconds: restPauseSeconds ?? 15 }
  return null
}

function TableRow({
  row,
  tracking,
  target,
  columns,
  record,
  note,
  compact,
  onEdit,
}: {
  row: SetRow<SetRecord>
  tracking: Tracking
  target: Target
  columns: string
  record: boolean
  note: ReturnType<typeof techniqueNote>
  compact: boolean
  onEdit?: (set: SetRecord) => void
}) {
  const texts = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = texts
  const { saved, state } = row
  const timed = tracking === 'timed'
  // Pushimi i rest-pause-it (ose drop set-i): seti u ruajt dhe mbetet me vlerën dhe shenjën; segmenti është shtesë (V217).
  const awaiting = state === 'active' && row.segment && saved !== null
  const now = state === 'active' && !awaiting
  const previous = previousText(row.previous, tracking, fmt)
  const tag = record ? t('session.chip.record') : now ? t('session.chip.now') : techniqueTag(row, t)
  const big = 'font-display text-xl leading-none font-bold tabular-nums'
  const muted = !saved || now
  const current = now || awaiting
  const weight = row.weightKg ? formatWeightNumber(fmt, row.weightKg, weightUnit) : '–'
  let reps: string
  // Njësia vjen nga vetë seti: pas "Vetëm sot" një set me kohë rri te një ushtrim me përsëritje, dhe anasjelltas.
  if (saved && !now) reps = saved.reps === null && saved.seconds !== null ? fmt.unit(saved.seconds, 's') : `${repsWithSegments(saved, fmt)}${awaiting ? '+…' : ''}`
  else reps = targetShort(target, fmt)

  const grid = (
    <span aria-hidden className={cn('grid w-full items-center gap-x-1.5 text-left', columns)}>
      <span className="flex min-w-0 flex-col">
        <span className={cn('flex items-center gap-1', record ? 'text-ember-text' : muted ? 'text-muted-foreground' : 'text-foreground')}>
          {record ? <Icon name="kupa" size={14} /> : null}
          <span className={cn(big, current ? 'text-foreground' : null)}>{fmt.number(row.setNumber)}</span>
        </span>
        {tag ? <span className={cn('text-[11px] leading-tight break-words', record ? 'font-semibold text-ember-text' : 'text-muted-foreground')}>{tag}</span> : null}
      </span>
      <span className="truncate text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{previous ?? '–'}</span>
      {timed ? null : <span className={cn(big, muted ? 'text-muted-foreground' : 'text-foreground')}>{weight}</span>}
      <span className={cn(big, 'min-w-0 break-words', muted ? 'text-muted-foreground' : 'text-foreground')}>{reps}</span>
      <span className="flex justify-center">
        {saved && !now ? (
          <span className="flex size-7 items-center justify-center rounded-pill bg-foreground text-background">
            <Icon name="zgjedhur" size={16} />
          </span>
        ) : (
          <span className={cn('size-7 rounded-pill border-2', now ? 'border-muted-foreground' : 'border-subtle')} />
        )}
      </span>
    </span>
  )
  const noteText = noteFor(note, texts)
  const look = cn(
    'flex w-full flex-col justify-center gap-1 rounded-md px-2',
    compact ? 'min-h-11 py-1.5' : 'min-h-12 py-2',
    record && !now ? 'border border-insight-border bg-insight' : null,
    current ? 'border-2 border-ember-text' : null,
  )
  const body = (
    <>
      {grid}
      {noteText ? <span className="pl-[66px] type-caption text-muted-foreground tabular-nums">{noteText}</span> : null}
    </>
  )

  if (saved && !now && onEdit && editable(saved)) {
    return (
      <li>
        <button
          type="button"
          aria-label={t(record ? 'session.chip.editRecord' : 'session.chip.edit', { set: row.setNumber, value: setValue(saved, texts, { unit: true }) })}
          onClick={() => onEdit(saved)}
          className={cn(look, 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
        >
          {body}
        </button>
      </li>
    )
  }
  const spoken = saved && !now ? `${t('session.setLabel', { set: row.setNumber })}: ${setValue(saved, texts)}` : t('session.table.upcoming', { set: row.setNumber, target: row.weightKg && !timed ? `${weight} × ${targetShort(target, fmt)}` : targetShort(target, fmt) })
  return (
    <li className={look} aria-current={now ? 'step' : undefined}>
      <span className="sr-only">{spoken}</span>
      {body}
    </li>
  )
}

function noteFor(note: ReturnType<typeof techniqueNote>, { t, fmt }: Pick<ReturnType<typeof useI18n>, 't' | 'fmt'>) {
  if (!note) return null
  if (note.kind === 'restPause') return t('session.table.restPause', { seconds: note.seconds })
  return note.dropTo ? t('session.table.dropTo', { weight: formatWeight(fmt, note.dropTo, phoneUnit.get()) }) : t('session.table.dropSet')
}

/** Shënimi i teknikës te karta aktive, kur seti aktiv është i fundit ("Pastaj 52,5 kg, pa pushim"). */
export function ActiveNote({ row, dropTo, restPauseSeconds }: { row: SetRow<SetRecord> | undefined; dropTo: number | null; restPauseSeconds: number | null }) {
  const texts = useI18n()
  const text = row && !row.segment ? noteFor(techniqueNote(row, dropTo, restPauseSeconds), texts) : null
  return text ? <p className="type-caption text-muted-foreground tabular-nums">{text}</p> : null
}

function techniqueTag(row: SetRow<SetRecord>, t: ReturnType<typeof useI18n>['t']) {
  if (row.technique === 'drop_set') return t('session.chip.dropSet')
  if (row.technique === 'rest_pause') return t('session.chip.restPause')
  if (row.technique === 'to_failure') return t('session.table.toFailure')
  return null
}
