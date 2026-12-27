import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { hasCustomPlan, type MyPlanItem, myPlanTotals, resetMyPlan, saveMyPlanMeal, switchPlanBase } from '@/data/my-plan'
import { type PlanBase, readPlanBase } from '@/data/plan-base'
import { type MealSlot, type NutritionDay, planDay, weekdayPlanDay } from '@/data/nutrition'
import { addWeekday, clearWeekdayMeal, hasWeekdayMeals, planWeekdays, removeWeekday, saveWeekdayMeal, WEEKDAYS, weekdayKey } from '@/data/plan-week'
import { readProfile } from '@/data/profile'
import { readSchedule } from '@/data/schedule-settings'
import { foodName, mealName, nameInSentence, portionText } from '@/i18n/domain'
import type { MessageKey } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { sumMacros } from '@/nutrition/jim'
import { macrosOf, withinPlanTargets } from '@/nutrition/my-plan'
import type { DayType } from '@/nutrition/targets'
import { FoodTile } from '@/components/food/food-tile'
import { SwapSheet } from '@/components/food/swap-sheet'
import { vrullKey, VRULL_FOODS } from '@/nutrition/vrull-plan'
import { Segmented, StepButton } from './builder-parts'
import { kcalText } from './nutrition-format'

// Ushqimi › Plani im (V34, V2-E2-05, bordet "Plani im", "Vakti" dhe "Ndërro ushqimin"): vaktet e
// ditës së stërvitjes dhe të pushimit me totalin kundrejt objektivave. Fleta e vaktit (`?vakti=`)
// ndryshon porcionet me hapin e njësisë dhe ndërron ose shton ushqime (`&nderro=<nr>` ose `shto`);
// butoni mbrapa i Android-it mbyll fletën e sipërme. Një ditë e javës me vaktet e veta (V237c) zgjidhet me `?dita=<1…7>`
// dhe shtohet te fleta `?shto-dite=1`.

const REST = 'pushimi'
const ADD = 'shto'


export function MyPlanPage() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())
  const dayType: DayType = params.get('dita') === REST ? 'rest' : 'training'
  const asked = Number(params.get('dita'))
  const data = useLocalQuery(async () => {
    const { plan } = await readSchedule(store)
    const weekdays = planWeekdays(plan)
    // Një ditë e javës pa plan (e hequr, ose adresë e vjetër) bie te ditët e stërvitjes.
    const weekday = weekdays.includes(asked) ? asked : null
    const [day, profile, base, custom] = await Promise.all([weekday === null ? planDay(store, dayType, now) : weekdayPlanDay(store, weekday, now), readProfile(store), readPlanBase(store), hasCustomPlan(store)])
    const own = weekday === null ? [] : Object.keys(plan[weekdayKey(weekday)] ?? {})
    return { day, weekday, weekdays, own, weekdayMeals: hasWeekdayMeals(plan), training: profile.trainingDays.length > 0, base, custom }
  }, [dayType, asked, now])
  const header = <BackHeader title={t('food.plan.title')} back={t('tab.food')} fallback="/ushqimi" />
  if (!data) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <div aria-hidden className="h-36 rounded-xl bg-surface" />
        <div aria-hidden className="h-96 rounded-lg bg-surface" />
      </div>
    )
  }
  const { day, base, custom, weekday, weekdays } = data
  // Baza vlen vetëm me objektivat personale (V106); me "Plani i Jimit" te objektivat asgjë nga kalimi nuk del.
  const personal = day.targetsSource === 'personal'
  // Pa objektiva (pa peshë) plani mbetet i Jimit edhe me bazën e Vrullit, ndaj shënimi i Vrullit nuk del.
  const vrullBase = personal && base === 'vrull' && day.targets !== null
  const open = (next: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...next })
  const opened = day.meals.find((entry) => entry.meal === params.get('vakti'))

  return (
    <div className="flex flex-col gap-4">
      {header}
      <Link to="/ushqimi/blerjet" className={cn(buttonVariants({ variant: 'secondary', ground: 'page', size: 'lg' }), 'gap-2')}>
        <Icon name="pjata" size={20} />
        {t('shopping.link')}
      </Link>
      <DaySwitch
        value={weekday === null ? day.dayType : String(weekday)}
        training={data.training}
        weekdays={weekdays}
        onChange={(next) => setParams(next === 'training' ? {} : { dita: next === 'rest' ? REST : next }, { replace: true })}
        onAdd={() => open({ 'shto-dite': '1' })}
      />
      {weekday === null ? null : (
        <div className="flex flex-col gap-1">
          <h2 className="type-title">{t(`plate.week.title.${weekday}` as MessageKey)}</h2>
          <p className="text-sm leading-[1.4] text-muted-foreground">{t(day.dayType === 'training' ? 'plate.week.note' : 'plate.week.noteRest', { every: t(`plate.week.every.${weekday}` as MessageKey) })}</p>
        </div>
      )}
      <PlanTotals day={day} />
      {weekday !== null ? null : <p className="text-sm leading-[1.4] text-muted-foreground">
        {t(day.jimChosen ? 'food.plan.noteJimChosen' : day.targetsSource === 'jim' ? 'food.plan.noteJim' : day.planCustom ? 'food.plan.noteCustom' : vrullBase ? 'food.plan.noteVrull' : 'food.plan.note')}
      </p>}
      {weekday === null && personal && base === 'jim' ? <VrullCard custom={custom} onConfirm={() => open({ kalo: 'vrull' })} /> : null}
      <MealList day={day} onOpen={(meal) => open({ vakti: meal })} />
      <Link to="/ushqimi/oraret" className={cn(buttonVariants({ variant: 'secondary', ground: 'page', size: 'lg' }), 'gap-2')}>
        <Icon name="kalendari" size={20} />
        {t('food.schedule.title')}
      </Link>
      {weekday === null && day.planCustom ? <ResetPlan dayType={day.dayType} base={vrullBase ? 'vrull' : 'jim'} /> : null}
      {weekday === null ? null : <RemoveDay key={weekday} weekday={weekday} changed={data.own.length > 0} onRemoved={() => setParams({}, { replace: true })} />}
      {weekday === null && vrullBase ? <BackToJim custom={custom} onConfirm={() => open({ kalo: 'jim' })} /> : null}
      {params.get('shto-dite') === '1' ? (
        <AddDaySheet
          weekdays={weekdays}
          onClose={() => navigate(-1)}
          onPick={(next) => void addWeekday(store, next).then(() => setParams({ dita: String(next) }, { replace: true }))}
        />
      ) : null}
      {params.get('kalo') === 'vrull' || params.get('kalo') === 'jim' ? <SwitchSheet to={params.get('kalo') as PlanBase} weekdayMeals={data.weekdayMeals} onClose={() => navigate(-1)} /> : null}
      {opened ? (
        <MealSheet
          key={`${weekday ?? day.dayType}-${opened.meal}`}
          day={day}
          weekday={weekday}
          slot={opened}
          own={data.own.includes(opened.meal)}
          swap={params.get('nderro')}
          onSwap={(index) => open({ nderro: index === null ? ADD : String(index) })}
          onClose={() => navigate(-1)}
        />
      ) : null}
    </div>
  )
}

/**
 * Stërvitje · Pushim, dhe ditët e javës me vaktet e veta (V237c). Pa asnjë të tillë mbetet segmenti; me to bëhen çipa
 * (DESIGN.md: më shumë se tri zgjedhje).
 */
function DaySwitch({ value, training, weekdays, onChange, onAdd }: { value: string; training: boolean; weekdays: number[]; onChange: (value: string) => void; onAdd: () => void }) {
  const { t } = useI18n()
  const kinds = training
    ? [
        { value: 'training', label: t('food.plan.dayTraining') },
        { value: 'rest', label: t('food.plan.dayRest') },
      ]
    : [{ value: 'training', label: t('plate.week.other') }]
  const options = [...kinds, ...weekdays.map((weekday) => ({ value: String(weekday), label: t(`day.${weekday}` as MessageKey) }))]
  const selected = !training && value === 'rest' ? 'training' : value
  return (
    <div className="flex flex-col gap-2">
      {weekdays.length === 0 ? (
        training ? <Segmented label={t('food.plan.dayType')} value={selected} onChange={onChange} options={options} /> : null
      ) : (
        <div role="radiogroup" aria-label={t('food.plan.dayType')} className="flex flex-wrap gap-2">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={option.value === selected}
              onClick={() => onChange(option.value)}
              className={cn(
                'min-h-touch rounded-pill px-4 text-[15px] leading-[1.15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                option.value === selected ? 'bg-foreground font-bold text-background' : cn(surfaceClass, 'font-semibold text-muted-foreground'),
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {weekdays.length < WEEKDAYS.length ? (
        <Button variant="ghost" className="gap-2 self-start px-1 text-ember-text" onClick={onAdd}>
          <Icon name="plus" size={18} />
          {t('plate.week.add')}
        </Button>
      ) : null}
    </div>
  )
}

function AddDaySheet({ weekdays, onPick, onClose }: { weekdays: number[]; onPick: (weekday: number) => void; onClose: () => void }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title={t('plate.week.add')} description={t('plate.week.addHint')} onClose={onClose}>
      <div className="grid shrink-0 grid-cols-2 gap-2">
        {WEEKDAYS.filter((weekday) => !weekdays.includes(weekday)).map((weekday) => (
          <Button
            key={weekday}
            variant="secondary"
            ground="card"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              onPick(weekday)
            }}
          >
            {t(`day.${weekday}` as MessageKey)}
          </Button>
        ))}
      </div>
    </Sheet>
  )
}

function RemoveDay({ weekday, changed, onRemoved }: { weekday: number; changed: boolean; onRemoved: () => void }) {
  const { t } = useI18n()
  const [confirming, setConfirming] = useState(false)
  const remove = () => void removeWeekday(store, weekday).then(onRemoved)
  if (!confirming) {
    return (
      <Button variant="ghost" className="self-center text-[15px] font-normal text-muted-foreground underline underline-offset-[3px]" onClick={() => (changed ? setConfirming(true) : remove())}>
        {t('plate.week.remove')}
      </Button>
    )
  }
  return (
    <div role="group" aria-label={t('plate.week.remove')} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
      <p className="text-sm leading-5">{t('plate.week.removeConfirm')}</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={remove}>
          {t('plate.week.removeYes')}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={() => setConfirming(false)}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  )
}

function PlanTotals({ day }: { day: NutritionDay }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const totals = sumMacros(day.meals.map((meal) => meal.templateTotals))
  const targets = day.targets
  const within = targets ? withinPlanTargets(totals, targets) : false
  const rows = [
    { key: 'protein', label: t('food.protein'), value: totals.proteinG, target: targets?.proteinG },
    { key: 'carbs', label: t('food.carbs'), value: totals.carbsG, target: targets?.carbsG },
    { key: 'fat', label: t('food.fat'), value: totals.fatG, target: targets?.fatG },
  ]
  return (
    <section aria-label={t('food.plan.totals')} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl px-4 py-3.5')}>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5">
        <span className="flex items-end gap-2.5 tabular-nums">
          <span className="font-display text-[52px] leading-[0.85] font-extrabold">{kcalText(i18n, totals.kcal)}</span>
          <span className="pb-0.5 text-sm text-muted-foreground">{targets ? t('food.plan.of', { target: kcalText(i18n, targets.kcal) }) : 'kcal'}</span>
        </span>
        {targets && day.targetsSource === 'jim' ? (
          // Plani i Jimit është vetë objektivi: totalet me vlerat e USDA-së ndryshojnë pak nga ato që shkruan PDF-ja.
          <span className="flex items-center gap-1.5 text-sm font-semibold text-success">
            <Icon name="zgjedhur" size={18} />
            {t('food.plan.asPdf')}
          </span>
        ) : targets ? (
          <span className={cn('flex items-center gap-1.5 text-sm font-semibold', within ? 'text-success' : 'text-muted-foreground')}>
            {within ? <Icon name="zgjedhur" size={18} /> : null}
            {t(within ? 'food.plan.within' : 'food.plan.away')}
          </span>
        ) : null}
      </div>
      {/* Kolonat marrin gjerësinë nga përmbajtja: emri i gjatë ("Karbohidratet") nuk pritet, as me tekst 130% (V260e). */}
      <dl className="grid grid-cols-[repeat(3,auto)] gap-x-2 tabular-nums">
        {rows.map((row, index) => (
          <div key={row.key} className={cn('flex flex-col gap-0.5', index > 0 && 'border-l border-border pl-3')}>
            <dt className="text-[13px] text-muted-foreground">{row.label}</dt>
            <dd className="font-display text-[22px] leading-tight font-extrabold">
              {row.target ? (
                <>
                  {fmt.number(Math.round(row.value))}
                  <wbr />
                  <span className="text-sm font-semibold text-muted-foreground">{`/${fmt.unit(Math.round(row.target), 'g')}`}</span>
                </>
              ) : (
                fmt.unit(Math.round(row.value), 'g')
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** "Ton ½ kanoçe, bukë integrale 2 feta": emri dhe sasia e çdo artikulli. */
function useSummary() {
  const { t, fmt, lang } = useI18n()
  return (lines: readonly { name: string; sourceId: string | null; portion: MealSlot['template'][number]['portion'] }[]) =>
    lines
      .map((line, index) => {
        const name = index === 0 ? foodName(t, line) : nameInSentence(foodName(t, line), lang)
        const portion = portionText(t, fmt, line.portion)
        // "½ pjepër" e thotë vetë emrin: pa "Pjepër ½ pjepër".
        return portion.toLocaleLowerCase(lang).includes(name.toLocaleLowerCase(lang)) ? portion : `${name} ${portion}`
      })
      .join(', ')
}

function MealList({ day, onOpen }: { day: NutritionDay; onOpen: (meal: MealSlot['meal']) => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const summary = useSummary()
  return (
    <ol aria-label={t('food.plan.meals')} className="m-0 flex list-none flex-col p-0">
      {day.meals.map((meal) => (
        <li key={meal.meal} className="border-b border-border last:border-b-0">
          <button
            type="button"
            onClick={() => onOpen(meal.meal)}
            className="grid min-h-[76px] w-full grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-2.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <span className="font-display text-[19px] font-bold tabular-nums">{meal.time}</span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base font-semibold">{mealName(t, meal.meal, day.meals)}</span>
              <span className="text-sm leading-[1.35] text-muted-foreground">{meal.template.length > 0 ? summary(meal.template) : t('food.plan.empty')}</span>
            </span>
            <span className="flex flex-col items-end gap-0.5 tabular-nums">
              <span className="text-[15px] font-semibold">{kcalText(i18n, meal.templateTotals.kcal)}</span>
              <span className="text-[13px] text-muted-foreground">{t('food.plan.protein', { grams: Math.round(meal.templateTotals.proteinG) })}</span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/** Kalimi te Plani i Vrullit: pa ndryshime ruhet menjëherë; me ndryshime hapet fleta e konfirmimit. */
function VrullCard({ custom, onConfirm }: { custom: boolean; onConfirm: () => void }) {
  const { t } = useI18n()
  return (
    <section aria-label={t('food.plan.vrull.title')} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
      <div className="flex flex-col gap-1">
        <h2 className="type-title">{t('food.plan.vrull.title')}</h2>
        <p className="text-sm leading-[1.4] text-muted-foreground">{t('food.plan.vrull.body')}</p>
      </div>
      <Button variant="secondary" ground="card" onClick={() => (custom ? onConfirm() : void switchPlanBase(store, 'vrull'))}>
        {t('food.plan.vrull.switch')}
      </Button>
    </section>
  )
}

function BackToJim({ custom, onConfirm }: { custom: boolean; onConfirm: () => void }) {
  const { t } = useI18n()
  return (
    <Button variant="ghost" className="self-center text-[15px] font-normal text-muted-foreground underline underline-offset-[3px]" onClick={() => (custom ? onConfirm() : void switchPlanBase(store, 'jim'))}>
      {t('food.plan.vrull.backToJim')}
    </Button>
  )
}

function SwitchSheet({ to, weekdayMeals, onClose }: { to: PlanBase; weekdayMeals: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      title={t('food.plan.switch.title')}
      description={t(weekdayMeals ? (to === 'vrull' ? 'plate.switch.toVrull' : 'plate.switch.toJim') : to === 'vrull' ? 'food.plan.switch.toVrull' : 'food.plan.switch.toJim')}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void switchPlanBase(store, to).then(onClose, () => setBusy(false))
            }}
          >
            {t('food.plan.switch.confirm')}
          </Button>
        </div>
      }
    />
  )
}

function ResetPlan({ dayType, base }: { dayType: DayType; base: PlanBase }) {
  const { t } = useI18n()
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <Button variant="ghost" className="self-center text-[15px] font-normal text-muted-foreground underline underline-offset-[3px]" onClick={() => setConfirming(true)}>
        {t(base === 'vrull' ? 'food.plan.resetBase' : 'food.plan.reset')}
      </Button>
    )
  }
  return (
    <div role="group" aria-label={t(base === 'vrull' ? 'food.plan.resetBase' : 'food.plan.reset')} className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
      <p className="text-sm leading-5">{t(base === 'vrull' ? 'food.plan.resetConfirmVrull' : 'food.plan.resetConfirm')}</p>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => void resetMyPlan(store, dayType)}>
          {t('food.plan.resetYes')}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={() => setConfirming(false)}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  )
}

const sameItems = (a: readonly MyPlanItem[], b: readonly MyPlanItem[]) => a.length === b.length && a.every((item, index) => item.food === b[index].food && item.count === b[index].count)

function MealSheet({
  day,
  weekday,
  slot,
  own,
  swap,
  onSwap,
  onClose,
}: {
  day: NutritionDay
  /** Dita e javës që po ndryshohet (V237c); null = lloji i ditës. */
  weekday: number | null
  slot: MealSlot
  /** Dita e javës e ka këtë vakt të ndryshuar: mund të kthehet te plani i zakonshëm. */
  own: boolean
  /** `nderro` nga adresa: numri i artikullit, `shto`, ose null kur fleta e ndërrimit është e mbyllur. */
  swap: string | null
  onSwap: (index: number | null) => void
  onClose: () => void
}) {
  const i18n = useI18n()
  const { t } = i18n
  const [initial] = useState(() => slot.template.map((line) => line.item))
  const [items, setItems] = useState(initial)
  const [expanded, setExpanded] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const totals = myPlanTotals([{ meal: slot.meal, items }])
  const dayTotals = sumMacros([...day.meals.filter((meal) => meal.meal !== slot.meal).map((meal) => meal.templateTotals), totals])
  const name = mealName(t, slot.meal, day.meals)

  if (swap !== null) {
    const index = swap === ADD ? null : Number(swap)
    const item = index !== null && Number.isInteger(index) ? (items[index] ?? null) : null
    return (
      <SwapSheet
        item={item}
        onClose={onClose}
        onPick={(option) => {
          if (item && index !== null) setItems((current) => current.map((entry, position) => (position === index ? option : entry)))
          else {
            setItems((current) => [...current, option])
            setExpanded(items.length)
          }
          onClose()
        }}
      />
    )
  }

  const change = (index: number, direction: -1 | 1) => {
    const item = items[index]
    const count = Math.round((item.count + direction * item.step) * 100) / 100
    if (count < item.step) {
      setItems((current) => current.filter((_, position) => position !== index))
      setExpanded(-1)
      return
    }
    setItems((current) => current.map((entry, position) => (position === index ? { ...entry, count, grams: Math.round(count * entry.unitGrams * 100) / 100 } : entry)))
  }

  async function save() {
    setBusy(true)
    setFailed(false)
    try {
      if (weekday === null) await saveMyPlanMeal(store, day.dayType, slot.meal, items)
      else await saveWeekdayMeal(store, weekday, slot.meal, items)
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={name}
      description={t('food.plan.mealMeta', { time: slot.time, day: weekday === null ? t(day.dayType === 'training' ? 'food.plan.dayTraining' : 'food.plan.dayRest') : t(`day.${weekday}` as MessageKey) })}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2.5">
          {day.targets ? (
            <p className="text-[13px] leading-[1.35] text-muted-foreground tabular-nums">
              {t('food.plan.dayWith', {
                kcal: kcalText(i18n, dayTotals.kcal),
                target: kcalText(i18n, day.targets.kcal),
                protein: Math.round(dayTotals.proteinG),
                targetProtein: Math.round(day.targets.proteinG),
              })}
            </p>
          ) : null}
          {failed ? (
            <p role="alert" className="text-sm text-danger">
              {t('food.schedule.saveFailed')}
            </p>
          ) : null}
          <Button variant="primary" size="xl" disabled={busy || sameItems(items, initial)} onClick={save}>
            {t('food.plan.saveMeal')}
          </Button>
        </div>
      }
    >
      <p className="flex items-baseline gap-2 tabular-nums">
        <span className="font-display text-[28px] leading-none font-extrabold">{kcalText(i18n, totals.kcal)}</span>
        <span className="text-[13px] text-muted-foreground">{t('food.plan.kcalProtein', { protein: Math.round(totals.proteinG) })}</span>
      </p>
      {items.length > 0 ? (
        <ul aria-label={t('food.plan.items', { meal: name })} className="m-0 flex list-none flex-col p-0">
          {items.map((item, index) => (
            <ItemRow
              key={`${item.food}-${index}`}
              item={item}
              expanded={index === expanded}
              onExpand={() => setExpanded(index)}
              onSwap={() => onSwap(index)}
              onChange={(direction) => change(index, direction)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('food.plan.empty')}</p>
      )}
      <Button variant="outline" className="gap-2" onClick={() => onSwap(null)}>
        <Icon name="plus" size={20} />
        {t('food.plan.add')}
      </Button>
      {weekday !== null && own ? <BackToUsual weekday={weekday} meal={slot.meal} onDone={onClose} /> : null}
    </Sheet>
  )
}

/** Heq vetëm ndryshimin e këtij vakti te dita e javës (V237c). */
function BackToUsual({ weekday, meal, onDone }: { weekday: number; meal: MealSlot['meal']; onDone: () => void }) {
  const { t } = useI18n()
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <Button variant="ghost" className="shrink-0 self-center text-[15px] font-normal text-muted-foreground underline underline-offset-[3px]" onClick={() => setConfirming(true)}>
        {t('plate.week.back')}
      </Button>
    )
  }
  return (
    <div role="group" aria-label={t('plate.week.back')} className="flex shrink-0 flex-col gap-3 border-t border-border pt-3">
      <p className="text-sm leading-5">{t('plate.week.backConfirm')}</p>
      <div className="flex gap-2">
        <Button variant="secondary" ground="card" className="flex-1" onClick={() => void clearWeekdayMeal(store, weekday, meal).then(onDone)}>
          {t('plate.week.backYes')}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={() => setConfirming(false)}>
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  )
}

function ItemRow({ item, expanded, onExpand, onSwap, onChange }: { item: MyPlanItem; expanded: boolean; onExpand: () => void; onSwap: () => void; onChange: (direction: -1 | 1) => void }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const name = foodName(t, item)
  const inSentence = nameInSentence(name, lang)
  const portion = portionText(t, fmt, { count: item.count, unit: item.unit })
  const macros = macrosOf(item)
  const macroText = t('food.plan.itemMacros', { kcal: kcalText(i18n, macros.kcal), protein: Math.round(macros.proteinG) })
  const detail = item.unit === 'gram' ? macroText : `${fmt.unit(Math.round(item.grams), 'g')} · ${macroText}`
  const atMinimum = item.count - item.step < item.step - 1e-9
  const vrull = vrullKey(item.food)
  return (
    <li className="flex flex-col gap-2 border-t border-border py-2.5">
      <div className="flex items-center justify-between gap-2">
        <FoodTile size="md" names={[vrull ? VRULL_FOODS[vrull].nameEn : null, item.name, name]} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-semibold">{expanded ? name : `${name} · ${portion}`}</span>
          <span className="text-[13px] text-muted-foreground tabular-nums">{detail}</span>
        </span>
        {expanded ? (
          <Button variant="outline" className="shrink-0 gap-1.5 px-3 text-[17px]" onClick={onSwap}>
            <Icon name="nderro" size={18} />
            {t('food.plan.swap')}
          </Button>
        ) : (
          <span className="flex shrink-0 gap-1.5">
            <Button variant="secondary" ground="card" size="icon" aria-label={t('food.plan.editPortion', { food: inSentence })} onClick={onExpand}>
              <Icon name="laps" size={18} />
            </Button>
            <Button variant="outline" size="icon" aria-label={t('food.plan.swapFood', { food: inSentence })} onClick={onSwap}>
              <Icon name="nderro" size={18} />
            </Button>
          </span>
        )}
      </div>
      {expanded ? (
        <div role="group" aria-label={t('food.plan.portion', { food: inSentence })} className="flex items-center gap-1.5">
          <StepButton label={t(atMinimum ? 'food.plan.remove' : 'food.plan.less', { food: inSentence })} sign="−" onClick={() => onChange(-1)} />
          <span aria-live="polite" className="flex-1 text-center font-display text-[22px] font-extrabold tabular-nums">
            {portion}
          </span>
          <StepButton label={t('food.plan.more', { food: inSentence })} sign="+" onClick={() => onChange(1)} />
        </div>
      ) : null}
    </li>
  )
}
