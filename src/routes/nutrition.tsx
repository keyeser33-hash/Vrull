import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { AskDock } from '@/components/food/ask-dock'
import { CopyDaySheet } from '@/components/food/copy-day-sheet'
import { copyTargetDate } from '@/data/copy-day'
import { DayTimeline } from '@/components/food/day-timeline'
import { NextMealCard } from '@/components/food/next-meal-card'
import { hoistedNext } from '@/components/food/plan-names'
import { DayHero, FoodHeader } from '@/components/food/day-summary'
import { useFoodToast } from '@/components/food/use-food-toast'
import { type Boxed, boxedText, undoBox } from '@/data/ai-box'
import { copySources } from '@/data/copy-day'
import { MealSheet } from '@/components/food/meal-sheet'
import { SupplementsSheet, SupplementStrip } from '@/components/food/supplement-strip'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { InsightCard } from '@/components/ui/insight-card'
import { store, useLocalQuery } from '@/data/app-data'
import { currentFoodDate, lateNightUntil, type NutritionDay, nutritionDay, removeDiaryEntry } from '@/data/nutrition'
import { readPlanBase } from '@/data/plan-base'
import { readSchedule, setMealSkipped } from '@/data/schedule-settings'
import { isSupplementSource } from '@/data/supplements'
import { readTargetsProfile } from '@/data/targets-profile'
import { mealName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { planCard } from '@/lib/plan-card'
import { askedFoodDate } from '@/nutrition/food-route'
import type { MealKey } from '@/nutrition/meals'
import { jimRange } from '@/nutrition/targets'
import { useWeightUnit } from '@/lib/weight-unit'
import { FoodFactCard } from './learn-cards'
import { useFoodFact } from './learn-hooks'

// Ushqimi (V59, SPEC §0.3h, bordet "0.42 · Ushqimi i ri"): kreu me ditën (‹ ›) dhe llojin e ditës; proteina e ditës me
// vargun (V72), kaloritë dhe makrot, uji dhe "Plotëso makrot"; karta e nisjes dhe "Mbyll ditën" (V68–V70); rripi i suplementeve; vija e kohës "Dita" me vaktin e radhës të hapur; lidhjet
// (Objektivat, Plani im, Oraret); fusha "Çfarë hëngre?" poshtë. Një vakt hapet në fletë (`?vakti=`) dhe lista e plotë e
// suplementeve në tjetër (`?suplementet=1`), që butoni mbrapa i Android-it t'i mbyllë; dita tjetër është `?data=`.
// Tekstet nga katalogu ('foodday.*', 'food.*'); emrat e shabllonit dhe të suplementeve nga `@/i18n/domain`.

/** Ora rifreskohet çdo minutë, që "Vakti i radhës" dhe "pas 20 min" të ndjekin kohën. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function NutritionPage() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { toast, show, clear } = useFoodToast()
  const { t, fmt } = useI18n()
  const location = useLocation()
  // Hyrja e historikut ku fleta e vaktit sapo u mbyll: njoftimi i saj del menjëherë mbi fushën poshtë, jo një çast brenda fletës që ikën.
  const [closedAt, setClosedAt] = useState<string | null>(null)
  const asked = params.get('data')
  // Dita e ushqimit (V46): pas mesnate, deri 3 orë para zgjimit, mbetet dita e djeshme. Jo përtej sot + 1.
  const view = useLocalQuery(async () => {
    const today = await currentFoodDate(store, now)
    const date = askedFoodDate(asked, today)
    return {
      today,
      lateUntil: await lateNightUntil(store, now),
      day: await nutritionDay(store, date, now),
      logging: (await readSchedule(store)).plan.logging,
      jimChosen: (await readTargetsProfile(store)).choice === 'jim',
      vrullBase: (await readPlanBase(store)) === 'vrull',
      // "Kopjo një ditë" te sot del vetëm kur ka ditë të shkuara me ushqime (V237b).
      copyable: date === today && (await copySources(store, today)).length > 0,
    }
  }, [now.getTime(), asked])
  // Pas shtimit nga shporta (Shto ushqim) vjen `location.state.added`: njoftimi "U shtua te <vakti>" me "Zhbëj", që heq regjistrimet.
  useEffect(() => {
    const added = (location.state as { added?: { meal: MealKey; plan?: MealKey[]; kcal: number; ids: string[] } } | null)?.added
    if (!added) return
    show(t('foodday.added', { meal: mealName(t, added.meal, added.plan), kcal: added.kcal }), async () => {
      for (const id of added.ids) await removeDiaryEntry(store, id)
    })
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate, show, t])
  // Pas "Regjistro të gjitha" te kutia vjen `location.state.boxed`: njoftimi me "Zhbëj", që heq çfarë u shkrua (V201).
  useEffect(() => {
    const boxed = (location.state as { boxed?: Boxed } | null)?.boxed
    if (!boxed) return
    show(boxedText(t, boxed), () => undoBox(store, boxed.written))
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate, show, t])
  // Pas "U krye" te Mbyll ditën (V96a) vjen `location.state.skippedAll`: vaktet e mbetura u kapërcyen, "Zhbëj" i kthen.
  useEffect(() => {
    const skipped = (location.state as { skippedAll?: { date: string; meals: MealKey[] } } | null)?.skippedAll
    if (!skipped) return
    show(t('foodday.close.skippedToast', { count: skipped.meals.length }), async () => {
      for (const meal of skipped.meals) await setMealSkipped(store, skipped.date, meal, false)
    })
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate, show, t])
  // "A e dije?" pas regjistrimit (§0.3e): vetëm në ditën e ushqimit të sotme, poshtë vaktit me ushqimin e faktit.
  const fact = useFoodFact(view?.day.date ?? '', !!view?.day.isToday)
  const opened = params.get('vakti') as MealKey | null
  // Njoftimi i një ore suplementesh që nuk është vakt i ditës (V198) hap fletën e tyre te ajo orë. Ora mbahet derisa fleta
  // mbyllet: "Ndrysho listën" mund ta heqë suplementin e saj të fundit, dhe ora ikën nga dita.
  const [held, setHeld] = useState<MealKey | null>(null)
  const hour = view?.day.supplementHours.find((entry) => entry.meal === opened)?.meal ?? (opened === held ? held : null)
  if (hour !== held) setHeld(hour)
  const open = (next: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...next })
  const go = (date: string, today: string) => {
    const next = new URLSearchParams(params)
    if (date === today) next.delete('data')
    else next.set('data', date)
    setParams(next, { replace: true })
  }

  if (!view) {
    return (
      <div className="flex flex-col gap-4">
        <FoodHeader />
        <div aria-hidden className="h-36 rounded-xl bg-surface" />
        <div aria-hidden className="h-72 rounded-xl bg-surface" />
        <div aria-hidden className="h-80 rounded-lg bg-surface" />
      </div>
    )
  }
  const { day, today, lateUntil, logging, jimChosen, vrullBase, copyable } = view
  // Kopjimi (V237b): `?kopjo=1` zgjedh ditën, `?kopjo=<data>` vaktet e saj.
  const copy = params.get('kopjo')
  const copyFrom = copy && copy < today && /^\d{4}-\d{2}-\d{2}$/.test(copy) ? copy : null
  const past = day.date < today && day.meals.some((meal) => meal.entries.some((entry) => !isSupplementSource(entry.sourceId)))
  const copyDate = copyTargetDate(store, today)
  // Kush shënon në mbrëmje (V69) e ka "Mbyll ditën" në krye nga ora 19:00; të tjerët poshtë ditës.
  // Sot para orës 19:00 "Mbyll ditën" është rresht i ngjeshur pas vakteve (V160).
  // "Mbyll ditën" del sot dhe, kur mbetën vakte pa shënuar, edhe dje (V70).
  // Pas mesnate, sa dita e ushqimit është ende e djeshmja (V207), nuk është "herët".
  const early = day.isToday && !lateUntil && now.getHours() < CLOSE_DAY_HOUR
  const closeLink = day.isToday || (day.date === shiftDate(today, -1) && day.meals.some((meal) => meal.status !== 'done' && meal.status !== 'skipped')) ? <CloseDayLink day={day} compact={early} /> : null
  const closeOnTop = logging === 'evening' && !early
  const nextMeal = hoistedNext(day)
  const meal = day.meals.find((entry) => entry.meal === opened)
  const inSheet = !!meal && closedAt !== location.key
  const factMeal = fact ? day.meals.filter((entry) => entry.entries.some((line) => line.sourceId === `jim:${fact.food}`)).at(-1)?.meal : undefined

  return (
    <div className="flex flex-col gap-5">
      <FoodHeader day={day} today={today} lateUntil={lateUntil} onGo={(date) => go(date, today)} />
      <DayHero day={day} late={day.isToday && !!lateUntil} onToast={show} />
      {/* Mbyll ditën para kartës për kë shënon në mbrëmje (V69); pastaj karta e vaktit të radhës (V149). */}
      {closeOnTop ? closeLink : null}
      {nextMeal ? <NextMealCard key={`karta|${day.date}|${nextMeal.meal}`} day={day} meal={nextMeal} now={now} onOpen={(next) => open({ vakti: next })} onToast={show} /> : null}
      {logging === null && day.isToday ? <SetupCard /> : null}
      {/* "Plani yt është ende ai i Jimit" nuk vlen kur Plani im nis nga Plani i Vrullit (V106). */}
      {logging !== null && day.isToday && !day.planCustom && !jimChosen && !(vrullBase && day.targetsSource === 'personal' && day.targets) ? <PlanCard /> : null}
      <SupplementStrip day={day} onOpenList={() => open({ suplementet: '1' })} onToast={show} />
      <DayTimeline day={day} now={now} onOpen={(next) => open({ vakti: next })} onToast={show} after={fact && factMeal ? { meal: factMeal, node: <FoodFactCard entry={fact} /> } : null} />
      {closeOnTop ? null : closeLink}
      {past || copyable ? (
        <Button variant="outline" size="lg" className="w-full gap-2" onClick={() => open({ kopjo: past ? day.date : '1' })}>
          <Icon name="rrotullo" size={20} />
          {!past ? t('plate.copy.day') : copyDate ? t('plate.copy.toDate', { date: fmt.date(new Date(`${copyDate}T12:00:00`), { weekday: false }) }) : t('plate.copy.toToday')}
        </Button>
      ) : null}
      <PlanLinks day={day} />
      {/* Vendi i fushës "Çfarë hëngre?" mbi tab-bar-in, që pjesa e fundit të mos mbetet poshtë saj. */}
      <div aria-hidden className="h-[76px] shrink-0" />
      {/* Me fletën e vaktit hapur njoftimi del brenda saj (V201): ajo e mbulon fushën poshtë. */}
      <AskDock day={day} toast={inSheet ? null : toast} onClearToast={clear} />
      {meal ? (
        <MealSheet
          // Një vakt ose ditë tjetër (njoftimi me fletën hapur) nis nga plani i vet, jo nga lista e ndryshuar e të parit.
          key={`${day.date}|${meal.meal}`}
          day={day}
          meal={meal}
          onClose={() => {
            setClosedAt(location.key)
            void navigate(-1)
          }}
          onToast={show}
          toast={inSheet ? toast : null}
          onClearToast={clear}
        />
      ) : null}
      {copyFrom || copy === '1' ? (
        <CopyDaySheet
          today={today}
          from={copyFrom}
          onPick={(date) => setParams({ ...Object.fromEntries(params), kopjo: date }, { replace: true })}
          onClose={() => void navigate(-1)}
          onCopied={() => {
            const next = new URLSearchParams(params)
            next.delete('kopjo')
            next.delete('data')
            setParams(next, { replace: true })
          }}
          onToast={show}
        />
      ) : null}
      {(hour && !meal) || params.get('suplementet') === '1' ? <SupplementsSheet day={day} at={hour ?? undefined} onClose={() => navigate(-1)} /> : null}
    </div>
  )
}

/** Nisja e Ushqimit (V68, V69): del derisa përdoruesi t'u përgjigjet dy pyetjeve. */
function SetupCard() {
  const { t } = useI18n()
  return (
    <InsightCard
      icon={null}
      actions={
        <Link to="/ushqimi/nisja" className={buttonVariants({ variant: 'secondary', ground: 'card' })}>
          {t('foodday.setup.cardAction')}
        </Link>
      }
    >
      <b className="font-semibold">{t('foodday.setup.card')}</b>
      <br />
      {t('foodday.setup.cardText')}
    </InsightCard>
  )
}

/**
 * Pas përgjigjes te "Si ha ti" (V94): fton te Plani im sa kohë plani është ende ai i Jimit. Nuk del për kë ka zgjedhur
 * "Plani i Jimit" te Objektivat; "Jo tani" e heq në këtë telefon.
 */
function PlanCard() {
  const { t } = useI18n()
  const [hidden, setHidden] = useState(() => planCard.dismissed())
  if (hidden) return null
  return (
    <InsightCard
      icon={null}
      actions={
        <>
          <Link to="/ushqimi/plani" className={buttonVariants({ variant: 'secondary', ground: 'card' })}>
            {t('foodday.plan.cardAction')}
          </Link>
          <Button
            variant="ghost"
            onClick={() => {
              planCard.dismiss()
              setHidden(true)
            }}
          >
            {t('foodday.plan.cardLater')}
          </Button>
        </>
      }
    >
      <b className="font-semibold">{t('foodday.plan.card')}</b>
      <br />
      {t('foodday.plan.cardText')}
    </InsightCard>
  )
}

/** Nga kjo orë "Mbyll ditën" del i madh, dhe për kë shënon në mbrëmje në krye (V160). */
const CLOSE_DAY_HOUR = 19

/** "Mbyll ditën" (V70): hap ekranin me të gjitha vaktet; poshtë thotë sa vakte mbeten pa shënuar. I ngjeshur para orës 19:00 (V160). */
function CloseDayLink({ day, compact = false }: { day: NutritionDay; compact?: boolean }) {
  const { t } = useI18n()
  const left = day.meals.filter((meal) => meal.status !== 'done' && meal.status !== 'skipped').length
  const status = left === 0 ? t('foodday.close.linkDone') : t('foodday.close.linkLeft', { count: left })
  if (compact) {
    return (
      <Link
        to="/ushqimi/mbyll"
        className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-4 py-2 text-sm leading-5 transition-transform duration-100 ease-out hover:bg-surface motion-safe:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        <span className="font-semibold">{t('foodday.close.link')}</span>
        <span className="text-[13px] text-muted-foreground tabular-nums">{status}</span>
      </Link>
    )
  }
  return (
    <Link to={day.isToday ? '/ushqimi/mbyll' : `/ushqimi/mbyll?data=${day.date}`} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-auto min-h-button w-full flex-col gap-0.5 py-2.5')}>
      <span>{t('foodday.close.link')}</span>
      <span className="font-text text-[13px] leading-4 font-medium tracking-normal text-muted-foreground normal-case tabular-nums">{status}</span>
    </Link>
  )
}

/** Objektivat · Plani im · Oraret në një rresht; ftesa te kalkulatori dhe shënimet e planit të Jimit poshtë. */
function PlanLinks({ day }: { day: NutritionDay }) {
  const { t } = useI18n()
  const weightUnit = useWeightUnit()
  const link =
    'flex h-12 min-w-0 items-center justify-center rounded-md border border-border px-2 text-center text-sm leading-5 font-semibold transition-transform duration-100 ease-out hover:bg-surface motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'
  return (
    <div className="flex flex-col gap-3">
      {day.targetsSource === 'jim' && !day.jimChosen ? (
        <InsightCard
          icon={null}
          actions={
            <Link to="/ushqimi/objektivat" className={buttonVariants({ variant: 'secondary', ground: 'card' })}>
              {t('food.targets.ctaAction')}
            </Link>
          }
        >
          <b className="font-semibold">{t('food.targets.cta')}</b>
          <br />
          {t('food.targets.ctaText')}
        </InsightCard>
      ) : null}
      <nav aria-label={t('food.planNav')} className="grid grid-cols-3 gap-2">
        <Link to="/ushqimi/objektivat" className={link}>
          {t('food.targets.link')}
        </Link>
        <Link to="/ushqimi/plani" className={link}>
          {t('food.plan.title')}
        </Link>
        <Link to="/ushqimi/oraret" className={link}>
          {t('food.schedule.short')}
        </Link>
      </nav>
      {day.targetsSource === 'jim' ? (
        <p className="text-xs leading-4 text-muted-foreground">{t('food.proteinNote', { jimLow: 3.3, jimHigh: 4.1, studyLow: 1.6, studyHigh: 2.2 })}</p>
      ) : null}
      {day.outsideJimRange ? <p className="text-xs leading-4 text-muted-foreground">{t('food.outsideJim', { ...jimRange(weightUnit), unit: weightUnit })}</p> : null}
    </div>
  )
}
