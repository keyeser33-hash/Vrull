import type { I18n } from '@/i18n'
import { formatWeight, type WeightUnit } from '@/lib/weight-unit'
import { liftedAmount, type YearReview } from '@/progress/year-review'
import type { WeekCardContent } from './week-card'

// Karta e vitit për ndarje (V157, SPEC §0.3v): e njëjta foto 1080 × 1350 si karta e javës (`weekCardLayout`,
// `renderWeekCard`), me titullin "Viti im në Vrull", vitin e madh në prush dhe tre numra: stërvitjet, pesha e
// ngritur dhe rekordet; poshtë vargu më i gjatë dhe rritja më e madhe. Vetëm stërvitja: `YearReview` nuk ka peshë
// trupi, matje, ushqim ose ujë.

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

/** "1 janar – 20 dhjetor 2026" / "1 January – 20 December 2026". */
export function yearRangeText({ t, fmt }: Pick<I18n, 't' | 'fmt'>, review: Pick<YearReview, 'first' | 'until'>): string {
  return t('year.range', { from: fmt.date(atNoon(review.first), { weekday: false }), until: fmt.date(atNoon(review.until), { weekday: false, year: true }) })
}

/** Pesha e ngritur si numër dhe njësi për kartën: "48,6" me "ton", "850" me "kg". */
export function liftedStat({ t, fmt }: Pick<I18n, 't' | 'fmt'>, volumeKg: number, unit: WeightUnit) {
  const lifted = liftedAmount(volumeKg, unit)
  return { value: fmt.number(lifted.value, { maxDigits: 1 }), label: lifted.unit === 't' ? t('year.card.tonnes') : lifted.unit }
}

/** Tekstet e kartës së vitit, në gjuhën e app-it dhe në njësinë e peshës së zgjedhur. */
export function yearCardContent(review: YearReview, i18n: Pick<I18n, 't' | 'fmt'>, options: { brand: string; unit: WeightUnit }): WeekCardContent {
  const { t, fmt } = i18n
  const stats = [
    { value: fmt.number(review.sessions), label: t('year.card.sessions', { count: review.sessions }) },
    liftedStat(i18n, review.volumeKg, options.unit),
    { value: fmt.number(review.records), label: t('year.card.records', { count: review.records }) },
  ]
  const gain = review.topGain
  const footer = [
    review.bestStreak > 0 ? t('year.card.streak', { count: review.bestStreak }) : null,
    gain ? t('year.card.gain', { exercise: gain.name, kg: formatWeight(fmt, gain.toKg - gain.fromKg, options.unit, { maxDigits: 1 }) }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const range = yearRangeText(i18n, review)
  const title = t('year.card.title')
  const big = String(review.year)
  const spoken = [title, big, ...stats.map((stat) => `${stat.value} ${stat.label}`), footer, range, options.brand].filter(Boolean).join(', ')
  return { brand: options.brand, range, label: null, title, big, bigLabel: '', stats, footer, spoken }
}
