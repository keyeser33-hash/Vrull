import { Link } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { PageGate, useGatePart } from '@/components/layout/page-gate'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { personalRecordBoard } from '@/data/progress'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, formatWeightNumber, useWeightUnit } from '@/lib/weight-unit'
import type { RecordMark, RecordRow } from '@/progress/record-board'

// Rekordet personale (Vala 12, V153; si faqja e ushtrimit te Hevy): për çdo ushtrim me peshë e1RM më
// e lartë, pesha më e rëndë dhe seti me volumin më të madh, me ditën. Rekordi më i ri sipër; rreshti
// hap faqen e ushtrimit. Tekstet: 'records.*'.

export function RecordsPage() {
  const { t } = useI18n()
  const rows = useLocalQuery(() => personalRecordBoard(store), [])
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader
        title={t('records.title')}
        subtitle={rows && rows.length > 0 ? <span className="tabular-nums">{t('records.count', { count: rows.length })}</span> : undefined}
        back={t('body.backToProgress')}
        fallback="/progresi"
      />
      {/* Porta mban lartësinë e faqes, që "mbrapa" nga ushtrimi të gjejë vendin (V225d). */}
      <PageGate skeleton={<div aria-hidden className="h-80 rounded-xl bg-surface" />}>
        <Records rows={rows} />
      </PageGate>
    </div>
  )
}

function Records({ rows }: { rows: RecordRow[] | undefined }) {
  const { t } = useI18n()
  useGatePart(rows !== undefined)
  if (!rows) return null
  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="type-display-l">{t('records.emptyTitle')}</h2>
        <p className="type-body text-muted-foreground">{t('records.empty')}</p>
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.exerciseId}>
          <RecordCard row={row} />
        </li>
      ))}
    </ul>
  )
}

function RecordCard({ row }: { row: RecordRow }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const day = (mark: RecordMark) => fmt.date(new Date(mark.at), { weekday: false })
  const setText = (mark: RecordMark) => `${formatWeight(fmt, mark.weightKg, unit)} × ${fmt.number(mark.reps)}`
  return (
    <Link
      to={`/progresi/ushtrimi/${row.exerciseId}`}
      className={cn(surfaceClass, 'flex items-center gap-3 rounded-xl px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="type-body-strong min-w-0 break-words">{row.name}</span>
          {row.e1rm ? (
            <span className="flex shrink-0 items-baseline gap-1 tabular-nums">
              <span className="font-display text-[28px] leading-none font-extrabold">{formatWeightNumber(fmt, row.e1rm.e1rmKg, unit, { maxDigits: 1 })}</span>
              <span className="type-caption text-muted-foreground">
                {unit} {t('records.e1rm')}
              </span>
            </span>
          ) : null}
        </span>
        <span className="type-caption text-muted-foreground tabular-nums">{row.e1rm ? t('records.e1rmDate', { date: day(row.e1rm) }) : t('records.noE1rm')}</span>
        <span className="type-caption text-muted-foreground tabular-nums">{t('records.heaviest', { set: setText(row.heaviest), date: day(row.heaviest) })}</span>
        <span className="type-caption text-muted-foreground tabular-nums">
          {t('records.bestSet', { set: setText(row.bestSet), volume: formatWeight(fmt, row.bestSet.volumeKg, unit, { maxDigits: 0 }), date: day(row.bestSet) })}
        </span>
      </span>
      <Icon name="hap" size={20} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}
