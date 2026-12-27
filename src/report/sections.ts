import { loadLevel } from '@/body/body-map'
import type { I18n } from '@/i18n'
import { muscleName } from '@/i18n/domain'
import { formatWeight, formatWeightNumber, fromKg, weightUnit, roundDisplay, shownChangeKg } from '@/lib/weight-unit'
import { percentOf } from '@/progress/weekly-goals'
import { metricByKey } from '@/progress/metrics'
import { monthTitle as historyMonthTitle } from '@/routes/history-format'
import type { MonthReport } from './month'

// Tekstet e raportit mujor (V120), të njëjta te faqja Progresi › Muaji dhe te faqet e PDF-së: çdo pjesë me titullin,
// numrat (vlera dhe emri poshtë saj, si `StatTile`) dhe rreshtat (e1RM, matjet). Numrat me `fmt` sipas gjuhës, peshat
// në njësinë e përdoruesit (V115); perimetrat mbeten në cm. Një pjesë null nuk del fare.

export type SectionKey = 'training' | 'muscles' | 'body' | 'food' | 'cardio' | 'habits' | 'readiness'

export interface ReportStat {
  value: string
  label: string
  /** Numri kryesor i raportit (stërvitjet), në prush te PDF-ja si numri i madh i kartës së javës. */
  accent?: boolean
}

export interface ReportRow {
  name: string
  value: string
  detail: string
}

export interface ReportSection {
  key: SectionKey
  title: string
  stats: ReportStat[]
  rowsTitle?: string
  rows: ReportRow[]
}

type Texts = Pick<I18n, 't' | 'fmt'>

const atNoon = (date: string) => new Date(`${date}T12:00:00`)
/** Ndryshimi me shenjë ("+2,7 kg", "−1,2 kg"), në njësinë e treguar: shenja vjen nga vlera e rrumbullakosur me hapin 0,1; zero kur nuk ndryshon në shifrën e treguar. */
const signed = (delta: number, text: (value: number) => string) => {
  const rounded = Math.round(delta * 10) / 10
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${text(Math.abs(rounded))}`
}

/** "Nëntori" / "November". */
export function monthName({ t }: Pick<I18n, 't'>, month: string): string {
  return t(`report.month.${Number(month.slice(5, 7))}` as 'report.month.1')
}

/** "Nëntor 2026" / "November 2026": i njëjti titull si te Historiku. */
export function monthTitle({ fmt, lang }: Pick<I18n, 'fmt' | 'lang'>, month: string): string {
  return historyMonthTitle(fmt, lang, Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)
}

/** "1–30 nëntor 2026"; muaji që vazhdon: "1–3 dhjetor 2026, deri sot". */
export function monthRangeText({ t, fmt }: Texts, report: Pick<MonthReport, 'first' | 'until' | 'current'>): string {
  const end = fmt.date(atNoon(report.until), { weekday: false, year: true })
  const range = report.until === report.first ? end : `1–${end}`
  return report.current ? t('report.soFar', { range }) : range
}

export function reportSections(report: MonthReport, i18n: Texts): ReportSection[] {
  const { t, fmt } = i18n
  const unit = weightUnit.get()
  const weight = (kg: number) => formatWeight(fmt, kg, unit, { maxDigits: 1 })
  /** Vlera tashmë në njësinë e treguar. */
  const shown = (value: number) => fmt.unit(value, unit, { maxDigits: 1 })
  const weightNumber = (kg: number) => formatWeightNumber(fmt, kg, unit, { maxDigits: 1 })
  const percent = (value: number) => `${fmt.number(value)}%`
  const sections: ReportSection[] = []

  const { training, body, food, cardio, habits, readiness } = report
  if (training) {
    const hours = Math.round(training.minutes / 6) / 10
    sections.push({
      key: 'training',
      title: t('report.training'),
      stats: [
        { value: fmt.number(training.sessions), label: t('report.sessions', { count: training.sessions }), accent: true },
        { value: fmt.number(training.workSets), label: t('report.workSets', { count: training.workSets }) },
        // Pa kohë të matur (stërvitje të shënuara pas faktit) nuk ka "0 minuta" (V250c).
        ...(training.minutes === 0
          ? []
          : [
              training.minutes < 60
                ? { value: fmt.number(training.minutes), label: t('report.minutes', { count: training.minutes }) }
                : { value: fmt.number(hours, { maxDigits: 1 }), label: t('report.hours', { count: hours }) },
            ]),
        { value: formatWeightNumber(fmt, training.volumeKg, unit, { maxDigits: 0 }), label: t('report.volume', { unit }) },
        { value: fmt.number(training.records), label: t('report.records', { count: training.records }) },
      ],
      // Pa asnjë krahasim titulli nuk premton ndryshim.
      rowsTitle: training.lifts.length > 0 ? t(training.lifts.some((lift) => lift.startKg !== null) ? 'report.lifts' : 'report.liftsOnly') : undefined,
      rows: training.lifts.map((lift) => {
        // Pa një krahasim (V218b) del vetëm 1RM-ja.
        const delta = lift.startKg === null ? 0 : fromKg(shownChangeKg(lift.startKg, lift.endKg, unit), unit)
        const same = Math.round(delta * 10) === 0
        return {
          name: lift.name,
          value: lift.startKg === null || same ? weight(lift.endKg) : `${weightNumber(lift.startKg)} → ${weight(lift.endKg)}`,
          detail: same ? t('report.liftSets', { count: lift.sets }) : t('report.liftChange', { count: lift.sets, change: signed(delta, shown) }),
        }
      }),
    })
  }

  if (training && training.muscles.length > 0) {
    const levels = ['below', 'below', 'on', 'above'] as const
    sections.push({
      key: 'muscles',
      title: t('muscleweeks.averageTitle'),
      stats: [],
      rows: training.muscles.map((muscle) => ({ name: muscleName(t, muscle.group), value: fmt.number(muscle.sets, { maxDigits: 1 }), detail: t(`muscleweeks.${levels[loadLevel(muscle.sets)]}`) })),
    })
  }

  if (body) {
    const stats: ReportStat[] = []
    if (body.weight) {
      const { first, last } = body.weight
      if (last) {
        stats.push(
          { value: weight(first.averageKg), label: t('report.weightFirst') },
          { value: weight(last.averageKg), label: t('report.weightLast') },
          { value: signed(fromKg(shownChangeKg(first.averageKg, last.averageKg, unit), unit), shown), label: t('report.weightChange') },
        )
      } else stats.push({ value: weight(first.averageKg), label: t('report.weightWeek') })
    }
    const rows = body.measurements.flatMap(({ key, from, to }) => {
      const metric = metricByKey(key)
      if (!metric) return []
      const text = (value: number) => fmt.unit(value, metric.unit, { maxDigits: 1 })
      return [{ name: t(`progress.metric.${key}` as 'progress.metric.waist_cm'), value: `${fmt.number(from, { maxDigits: 1 })} → ${text(to)}`, detail: signed(roundDisplay(roundDisplay(to) - roundDisplay(from)), text) }]
    })
    sections.push({ key: 'body', title: t('report.body'), stats, rowsTitle: rows.length > 0 ? t('report.measurements') : undefined, rows })
  }

  if (food) {
    const stats: ReportStat[] = []
    if (food.loggedDays > 0) {
      stats.push({ value: fmt.number(food.loggedDays), label: t('report.loggedDays', { count: food.loggedDays, total: report.days }) })
      if (food.averageKcal !== null) {
        stats.push({
          value: fmt.number(food.averageKcal),
          label: food.targetKcal !== null ? t('report.kcalTarget', { target: fmt.number(food.targetKcal) }) : t('report.kcal'),
        })
      }
      if (food.averageProteinG !== null) {
        stats.push({
          value: fmt.unit(food.averageProteinG, 'g'),
          label: food.targetProteinG !== null ? t('report.proteinTarget', { target: fmt.unit(food.targetProteinG, 'g') }) : t('report.protein'),
        })
      }
    }
    if (food.waterLoggedDays > 0) stats.push({ value: fmt.number(food.waterDays), label: t('report.waterDays', { count: food.waterDays }) })
    if (stats.length > 0) sections.push({ key: 'food', title: t('report.food'), stats, rows: [] })
  }

  if (cardio) {
    sections.push({
      key: 'cardio',
      title: t('report.cardio'),
      stats: [
        { value: fmt.number(cardio.minutes), label: t('report.cardioMinutes', { count: cardio.minutes }) },
        { value: fmt.number(cardio.sessions), label: t('report.cardioSessions', { count: cardio.sessions }) },
      ],
      rows: [],
    })
  }

  if (habits) {
    sections.push({
      key: 'habits',
      title: t('report.habits'),
      stats: [
        { value: fmt.number(habits.done), label: t('report.habitsDone', { count: habits.done, planned: habits.planned }) },
        { value: percent(percentOf(habits.done, habits.planned)), label: t('report.habitsShare') },
      ],
      rows: [],
    })
  }

  if (readiness) {
    sections.push({ key: 'readiness', title: t('report.readiness'), stats: [{ value: percent(readiness.average), label: t('report.readinessDays', { count: readiness.days }) }], rows: [] })
  }
  return sections
}
