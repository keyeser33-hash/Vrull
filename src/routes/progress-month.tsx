import { useGatedQuery } from '@/components/layout/page-gate'
import { useId, useState } from 'react'
import { Link, useParams } from 'react-router'
import { LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { ListRow } from '@/components/ui/list-row'
import { StatTile } from '@/components/ui/stat-tile'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { currentFoodDate } from '@/data/nutrition'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useToday } from '@/lib/use-today'
import { useWeightUnit } from '@/lib/weight-unit'
import { defaultReportMonth, isReportMonth, type MonthReport, monthReport, monthWorkouts, shiftMonth } from '@/report/month'
import { pdfFromJpegs } from '@/report/pdf'
import { renderReportPages } from '@/report/render'
import { type ReportSection, monthName, monthRangeText, monthTitle, reportSections } from '@/report/sections'
import { reportFileName, sharePdf } from '@/report/share'

// Progresi › Muaji (V120, SPEC §0.3m; /progresi/muaji/:muaji, "YYYY-MM"): raporti i një muaji kalendarik me
// stërvitjen, trupin, ushqimin, kardion, zakonet dhe gatishmërinë (pjesët pa të dhëna nuk dalin), kalimi te muaji
// i kaluar dhe tjetri (jo në të ardhmen), dhe "Ndaj si PDF", veprimi i vetëm me prush: faqet A4 vizatohen si karta
// e javës dhe ndahen me menynë e Android-it (në shfletues shkarkohen). Tekstet dhe numrat vijnë nga
// `report/sections.ts`, të njëjtët si te PDF-ja.

type Status = 'downloaded' | 'failed' | null

export function MonthPage() {
  const i18n = useI18n()
  const { t } = i18n
  // Peshat në njësinë e zgjedhur (V115): faqja rivizatohet kur ndërrohet.
  useWeightUnit()
  const { month = '' } = useParams()
  const day = useToday()
  const data = useLocalQuery(async () => {
    const now = store.now()
    const today = await currentFoodDate(store, now)
    return { today, report: await monthReport(store, month, { now }) }
  }, [month, day])
  const header = <BackHeader title={t('report.title')} back={t('body.backToProgress')} fallback="/progresi" />

  if (!data) {
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <div aria-hidden className="h-80 rounded-xl bg-surface" />
      </div>
    )
  }
  const { report, today } = data
  if (!report || !isReportMonth(month)) {
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <p className="type-body text-muted-foreground">{t('report.notFound')}</p>
      </div>
    )
  }
  const sections = reportSections(report, i18n)
  const next = shiftMonth(month, 1)
  return (
    <div className="flex min-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-48px)] flex-col gap-[18px]">
      {header}
      <div className="flex items-center gap-2">
        <MonthStep to={`/progresi/muaji/${shiftMonth(month, -1)}`} label={t('report.previous')} icon="chevron-majtas" />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
          <h2 className="type-title">{monthTitle(i18n, month)}</h2>
          <span className="type-caption text-muted-foreground tabular-nums">{monthRangeText(i18n, report)}</span>
        </div>
        <MonthStep to={next <= today.slice(0, 7) ? `/progresi/muaji/${next}` : null} label={t('report.next')} icon="chevron-djathtas" />
      </div>
      {sections.length === 0 ? <p className="type-body text-muted-foreground">{t('report.empty')}</p> : sections.map((section) => <Section key={section.key} section={section} />)}
      {sections.length > 0 ? <ShareReport report={report} /> : null}
    </div>
  )
}

/** Kalimi te muaji i kaluar ose tjetri; pa rrugë (muaji që s'ka ardhur), butoni i çaktivizuar. */
function MonthStep({ to, label, icon }: { to: string | null; label: string; icon: 'chevron-majtas' | 'chevron-djathtas' }) {
  if (!to) {
    return (
      <Button variant="ghost" size="icon" aria-label={label} disabled className="rounded-pill">
        <Icon name={icon} size={22} />
      </Button>
    )
  }
  return (
    <Link to={to} replace aria-label={label} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'rounded-pill')}>
      <Icon name={icon} size={22} />
    </Link>
  )
}

function Section({ section }: { section: ReportSection }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="type-label text-muted-foreground">
        {section.title}
      </h2>
      {/* Gjerësia vjen nga numri: me shkronja të mëdha pllaka kalon në rreshtin tjetër (V225b). */}
      {section.stats.length > 0 ? (
        <div className="flex flex-wrap gap-2.5">
          {section.stats.map((stat) => (
            <StatTile className="min-w-min grow basis-[calc(50%-5px)]" key={stat.label} label={stat.label} value={stat.value} ariaLabel={`${stat.value} ${stat.label}`} />
          ))}
        </div>
      ) : null}
      {section.rows.length > 0 ? (
        <div className={cn(surfaceClass, 'flex flex-col gap-1 rounded-lg px-4 pt-3')}>
          {section.rowsTitle ? <p className="type-caption text-muted-foreground">{section.rowsTitle}</p> : null}
          <ul className="flex flex-col">
            {section.rows.map((row) => (
              <ListRow key={row.name} name={row.name} detail={row.detail} value={row.value} />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

/** "Ndaj si PDF": faqet si JPEG, PDF-ja e shkruar nga app-i dhe menyja e ndarjes (shkarkimi në shfletues). */
function ShareReport({ report }: { report: MonthReport }) {
  const i18n = useI18n()
  const { t } = i18n
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  async function share() {
    setBusy(true)
    setStatus(null)
    try {
      const pages = await renderReportPages(report, i18n)
      if (!pages) {
        setStatus('failed')
        return
      }
      const result = await sharePdf(pdfFromJpegs(pages), reportFileName(report.month), t('report.share'))
      setStatus(result === 'downloaded' ? 'downloaded' : null)
    } catch {
      setStatus('failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-auto flex flex-col gap-3 pt-2">
      <p className="type-caption text-muted-foreground">{t('report.privacy')}</p>
      {status ? (
        <p role="status" className="type-body text-foreground">
          {t(status === 'downloaded' ? 'report.downloaded' : 'report.failed')}
        </p>
      ) : null}
      <Button variant="primary" size="xl" disabled={busy} aria-busy={busy} onClick={() => void share()}>
        <Icon name="ndaj" size={22} />
        {t('report.share')}
      </Button>
    </div>
  )
}

/** Rreshti "Muaji" te Progresi ("Nëntori: 14 stërvitje"): hap muajin e kaluar nga data 1 deri 7, pastaj të tanishmin. */
export function MonthReportRow() {
  const i18n = useI18n()
  const day = useToday()
  const row = useGatedQuery(async () => {
    const month = defaultReportMonth(await currentFoodDate(store, store.now()))
    return { month, sessions: await monthWorkouts(store, month) }
  }, [day])
  if (!row) return null
  return <LinkRow to={`/progresi/muaji/${row.month}`} label={i18n.t('report.title')} detail={i18n.t('report.row', { month: monthName(i18n, row.month), count: row.sessions })} />
}
