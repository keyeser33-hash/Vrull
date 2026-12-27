import { Link } from 'react-router'
import { ScreenHeader } from '@/components/layout/screen-header'
import { Icon } from '@/components/ui/icons'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { Ring } from '@/components/ui/ring'
import { RollingNumber } from '@/components/ui/rolling-number'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { foodStreak } from '@/data/food-streak'
import type { NutritionDay } from '@/data/nutrition'
import { fibreOfDay } from '@/data/nutrition'
import { foodName } from '@/i18n/domain'
import { chooseDayType } from '@/data/day-choice'
import { waterDay } from '@/data/water'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { litres } from '@/components/water/litres'
import { useAddWater } from '@/components/water/use-add-water'
import { WATER_SHEET, WaterSheets } from '@/components/water/water-sheets'
import { kcalText } from '@/routes/nutrition-format'
import { useOpenSheet } from '@/routes/sheet-params'
import { GLASS_ML } from '@/nutrition/water'
import type { ShowToast } from './meal-sheet'

// Kreu dhe rreshti i ditës te Ushqimi (SPEC §0.3h, bordi "Ushqimi · Dita"): "Ushqimi", dita me ‹ › dhe llojin e ditës si çip;
// proteina e ditës si unaza e kartës me vargun e ditëve të shënuara (V72), kaloritë dhe dy makrot e tjera me shiritat, dhe dy pllaka:
// uji (+250 ml me një prekje) dhe "Plotëso makrot".

const atNoon = (date: string) => new Date(`${date}T12:00:00`)

export function FoodHeader({ day, today, lateUntil, onGo }: { day?: NutritionDay; today?: string; lateUntil?: string | null; onGo?: (date: string) => void }) {
  const { t, fmt } = useI18n()
  const training = day?.dayType === 'training'
  const isToday = !!day && day.date === today
  // Pas mesnate dita e ushqimit është ende dje (V46): kreu e thotë "Dje" dhe shënimi tregon deri kur (V108).
  const late = isToday && !!lateUntil
  const arrow = 'flex size-touch shrink-0 items-center justify-center rounded-md text-foreground disabled:text-muted-foreground'
  return (
    <header className="flex flex-col gap-1.5">
      <ScreenHeader title={t('tab.food')} />
      {day && today && onGo ? (
        <div className="-mt-3 -mb-1 flex flex-wrap items-center justify-between gap-x-2">
          <span className="-ml-3 flex items-center">
            <button type="button" aria-label={t('foodday.prevDay')} onClick={() => onGo(shift(day.date, -1))} className={arrow}>
              <Icon name="poshte" size={20} className="rotate-90" />
            </button>
            {isToday ? (
              <span className="px-0.5 text-[15px] leading-5 font-semibold whitespace-nowrap tabular-nums">{t(late ? 'foodday.lateNight' : 'foodday.today', { date: fmt.date(atNoon(day.date), { weekday: false }) })}</span>
            ) : (
              <button type="button" aria-label={t('foodday.toToday')} onClick={() => onGo(today)} className="min-h-touch px-0.5 text-[15px] leading-5 font-semibold whitespace-nowrap tabular-nums">
                {fmt.date(atNoon(day.date), { weekday: false })}
              </button>
            )}
            <button type="button" aria-label={t('foodday.nextDay')} disabled={day.date >= shift(today, 1)} onClick={() => onGo(shift(day.date, 1))} className={arrow}>
              <Icon name="poshte" size={20} className="-rotate-90" />
            </button>
          </span>
          <button
            type="button"
            aria-label={t(training ? 'food.dayType.toRest' : 'food.dayType.toTraining')}
            onClick={() => void chooseDayType(store, day.date, training ? 'rest' : 'training')}
            className="flex min-h-touch items-center gap-1.5 rounded-pill border border-subtle py-0 pr-3 pl-2.5 text-sm leading-5 font-semibold whitespace-nowrap"
          >
            <Icon name={training ? 'programi' : 'pauze'} size={16} className="text-muted-foreground" />
            {t(training ? 'foodday.dayType.training' : 'foodday.dayType.rest')}
            <Icon name="rrotullo" size={15} className="text-muted-foreground" />
          </button>
        </div>
      ) : null}
      {late ? <p className="type-caption text-muted-foreground tabular-nums">{t('foodday.lateNightNote', { time: fmt.time(new Date(`2000-01-01T${lateUntil}:00`)) })}</p> : null}
    </header>
  )
}

function shift(date: string, days: number) {
  const day = atNoon(date)
  day.setDate(day.getDate() + days)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
}

/**
 * Proteina e ditës (unaza) me vargun e ditëve të shënuara (V72); pranë saj kaloritë, karbohidratet dhe yndyrat me
 * shiritat kundrejt objektivave, pastaj uji dhe "Plotëso makrot".
 */
export function DayHero({ day, late = false, onToast }: { day: NutritionDay; late?: boolean; onToast: ShowToast }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const eaten = Math.round(day.totals.kcal)
  const target = day.targets ? Math.round(day.targets.kcal) : null
  const left = target === null ? null : target - eaten
  const date = fmt.date(atNoon(day.date), { weekday: false })
  // "Sot" vetëm kur dita e ushqimit është edhe dita e kalendarit (V207).
  const current = day.isToday && !late
  const spoken =
    target === null || left === null
      ? t(current ? 'food.hero.noTargets' : 'foodday.hero.otherNone', { eaten, date })
      : left >= 0
        ? t(current ? 'food.hero.left' : 'foodday.hero.otherLeft', { eaten, target, left, date })
        : t(current ? 'food.hero.over' : 'foodday.hero.otherOver', { eaten, target, over: -left, date })
  const protein = Math.round(day.totals.proteinG)
  const proteinTarget = day.targets ? Math.round(day.targets.proteinG) : null
  const rows = day.targets
    ? [
        { key: 'kcal', label: t('foodday.hero.kcal'), value: eaten, target: Math.round(day.targets.kcal), unit: '', unitName: t('foodday.hero.kcalName') },
        { key: 'carbs', label: t('food.carbs'), value: Math.round(day.totals.carbsG), target: Math.round(day.targets.carbsG), unit: 'g', unitName: t('food.gramsName') },
        { key: 'fat', label: t('food.fat'), value: Math.round(day.totals.fatG), target: Math.round(day.targets.fatG), unit: 'g', unitName: t('food.gramsName') },
      ]
    : []
  const proteinLeft = day.targets ? Math.max(0, Math.round(day.targets.proteinG - day.totals.proteinG)) : null
  // Vargu vlen për ditën e sotme; në ditët e tjera fshihet.
  const streak = useLocalQuery(() => (day.isToday ? foodStreak(store, day.date, store.now()) : Promise.resolve(0)), [day.date, day.isToday])
  return (
    <div className="flex flex-col gap-3.5">
      {/* Drejtimi A "Qartësi" (05.12.2026): proteina si unazë në të majtë, kaloritë dhe makrot me shiritat në të djathtë, në një kartë. */}
      <section aria-label={spoken} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
        <div className="flex items-center gap-4">
        <div className="flex shrink-0 flex-col items-center gap-2">
          <div
            role="group"
            aria-label={
              proteinTarget === null
                ? t('foodday.hero.proteinOnly', { value: protein })
                : t(protein > proteinTarget ? 'ui.progress.spokenOver' : 'ui.progress.spoken', { label: t('food.protein'), value: protein, target: proteinTarget, unit: t('food.gramsName') })
            }
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <Ring ratio={proteinTarget ? protein / proteinTarget : 0} size={112} stroke={10}>
              <RollingNumber aria-hidden value={protein} className="font-display text-[40px] leading-none font-extrabold tabular-nums" />
            </Ring>
            <span aria-hidden className="flex flex-col items-center gap-0.5">
              <span className="text-sm leading-[1.2] font-semibold">{t(current ? 'foodday.hero.protein' : 'food.protein')}</span>
              <span className="text-xs leading-[1.2] text-muted-foreground tabular-nums">{proteinTarget === null ? t('foodday.hero.grams') : t('foodday.hero.proteinOf', { target: proteinTarget })}</span>
            </span>
          </div>
          {streak ? (
            <p aria-label={t('foodday.hero.streakLabel', { count: streak })} className="flex items-baseline gap-1">
              <span aria-hidden className="font-display text-lg leading-none font-extrabold text-data tabular-nums">
                {streak}
              </span>
              <span aria-hidden className="text-xs leading-[1.2] text-muted-foreground">
                {t('foodday.hero.streak', { count: streak })}
              </span>
            </p>
          ) : null}
        </div>
        {day.targets ? (
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {rows.map((row) => {
              const over = row.value > row.target
              return (
                <div
                  key={row.key}
                  role="group"
                  aria-label={t(over ? 'ui.progress.spokenOver' : 'ui.progress.spoken', { label: row.label, value: row.value, target: row.target, unit: row.unitName })}
                  className="flex min-w-0 flex-col gap-1.5"
                >
                  <span aria-hidden className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="text-[13px] leading-[1.35] text-muted-foreground">{row.label}</span>
                    <span className="font-display text-[18px] leading-none font-extrabold whitespace-nowrap tabular-nums">
                      <RollingNumber value={row.value} format={row.key === 'kcal' ? (value) => kcalText(i18n, value) : undefined} />
                      <span className="font-text text-xs font-normal text-muted-foreground"> / {row.unit ? fmt.unit(row.target, 'g') : kcalText(i18n, row.target)}</span>
                    </span>
                  </span>
                  <ProgressTrack ratio={row.target > 0 ? row.value / row.target : 0} />
                  {over ? (
                    <span aria-hidden className="text-xs leading-[1.2] text-muted-foreground">
                      {t('ui.progress.over')}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-sm leading-5 text-muted-foreground">{t('food.noTargets')}</p>
        )}
        </div>
        <FibreLine date={day.date} />
      </section>
      <div className={cn('grid gap-2', proteinLeft === null ? 'grid-cols-1' : 'grid-cols-2')}>
        <WaterTile date={day.date} onToast={onToast} />
        {proteinLeft === null ? null : (
          <Link
            to={day.isToday ? '/ushqimi/plotesomakrot' : `/ushqimi/plotesomakrot?data=${day.date}`}
            aria-label={proteinLeft > 0 ? t('foodday.fill.leftLabel', { protein: proteinLeft }) : t('foodday.fill.doneLabel')}
            className={cn(surfaceClass, 'flex min-h-14 items-center gap-2.5 rounded-lg py-2 pr-2 pl-3')}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm leading-5 font-semibold text-ember-text">{t('foodday.fill.title')}</span>
              <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">{proteinLeft > 0 ? t('foodday.fill.left', { protein: proteinLeft }) : t('foodday.fill.done')}</span>
            </span>
            <Icon name="poshte" size={18} className="-rotate-90 text-muted-foreground" />
          </Link>
        )}
      </div>
    </div>
  )
}

/** Fibra e ditës (V246): nga ushqimet e shënuara, me sa prej tyre s'e kanë vlerën; pa qëllim dhe pa ngjyrë. */
function FibreLine({ date }: { date: string }) {
  const { t, fmt } = useI18n()
  const fibre = useLocalQuery(() => fibreOfDay(store, date), [date])
  if (!fibre || (fibre.grams === null && fibre.missing === 0)) return null
  const listed = fibre.names.map((entry) => foodName(t, entry)).join(', ')
  return (
    <p className="border-t border-border pt-2.5 text-[13px] leading-[1.35] text-muted-foreground tabular-nums">
      <span className="font-semibold text-foreground">{fibre.grams === null ? t('fibre.dayNone') : t('fibre.day', { grams: fmt.unit(Math.round(fibre.grams), 'g') })}</span>
      {fibre.missing > 0 ? <span className="block">{t('fibre.missing', { count: fibre.missing, names: fibre.more ? t('fibre.more', { names: listed }) : listed })}</span> : null}
    </p>
  )
}

/**
 * Uji i ditës (V203), dy butona pranë njëri-tjetrit: majtas fleta e ujit (gotat e ditës dhe sasitë e tjera), djathtas
 * "+250" me një prekje, me njoftimin e "Zhbëj". Pllaka është gjysma e rreshtit: ikona rri te rreshti i titullit, që
 * "3,25 L" dhe "+250" të hyjnë të dyja.
 */
function WaterTile({ date, onToast }: { date: string; onToast: ShowToast }) {
  const { t, fmt } = useI18n()
  const water = useLocalQuery(() => waterDay(store, date), [date])
  const open = useOpenSheet()
  const addGlass = useAddWater(date)
  const add = async (ml: number) => {
    const added = await addGlass(ml)
    onToast(added.text, added.undo)
  }
  if (!water) return <div aria-hidden className="min-h-14 rounded-lg bg-surface" />
  const total = litres(fmt, water.totalMl)
  const target = water.targetMl === null ? null : litres(fmt, water.targetMl)
  return (
    <>
      <div className={cn(surfaceClass, 'flex min-h-14 items-stretch gap-1 rounded-lg pr-1.5')}>
        <button
          type="button"
          aria-label={target === null ? t('foodday.water.openNoTarget', { total }) : t('foodday.water.open', { total, target })}
          onClick={() => open(WATER_SHEET)}
          className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-l-lg py-2 pl-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
        >
          <span className="flex items-center gap-1.5 text-sm leading-5 font-semibold">
            <Icon name="gota" size={16} className="shrink-0 text-muted-foreground" />
            {t('today.water.title')}
          </span>
          <span className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">
            <span className="font-semibold whitespace-nowrap text-foreground">{total}</span> {target === null ? t('today.water.ofNoTarget') : t('today.water.of', { target })}
          </span>
          {water.targetMl ? <ProgressTrack ratio={water.totalMl / water.targetMl} ground="card" className="mt-1" /> : null}
        </button>
        <button
          type="button"
          aria-label={t('foodday.water.addLabel', { ml: GLASS_ML })}
          onClick={() => void add(GLASS_ML)}
          className="flex h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center self-center rounded-[10px] bg-surface-2 px-1.5 text-[13px] leading-none font-bold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          {t('foodday.water.add', { ml: GLASS_ML })}
        </button>
      </div>
      <WaterSheets date={date} onAdd={add} />
    </>
  )
}
