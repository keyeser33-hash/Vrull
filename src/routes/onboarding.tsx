import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate, useOutlet, useSearchParams } from 'react-router'
import { DayPicker } from '@/components/forms/day-picker'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { Icon, type IconName } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { usePageScroll } from '@/components/layout/use-page-scroll'
import { store } from '@/data/app-data'
import { chooseLanguage } from '@/data/language'
import { chooseWeightUnit } from '@/data/weight-unit'
import { currentFoodDate } from '@/data/nutrition'
import { createFromTemplate } from '@/data/program-editor'
import { daysForTemplate, proposedDays } from '@/data/program-start'
import { completeOnboarding, DEFAULT_PROFILE, isTime, parseWeight } from '@/data/profile'
import { type FoodLogging, saveFoodLogging, saveFoodSetup } from '@/data/schedule-settings'
import { savePlanBase } from '@/data/plan-base'
import { ensureSupplements } from '@/data/supplements'
import { birthYearRange, EMPTY_TARGETS_PROFILE, isComplete, parseBirthYear, personalTargets, saveTargetsProfile, setTargetsChoice, type TargetsInput, type TargetsSource } from '@/data/targets-profile'
import { saveSex, saveTrainingProfile } from '@/data/training-profile'
import type { MessageKey } from '@/i18n'
import { weekdayInSentence } from '@/i18n/domain'
import { LANGUAGE_NAMES, LANGUAGES, LOCALES } from '@/i18n/language'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { bodyWeightRange, shownWeight, stepWeight, toKg, useWeightUnit, WEIGHT_UNITS } from '@/lib/weight-unit'
import { cn } from '@/lib/cn'
import { DEFAULT_AGE, type Sex } from '@/nutrition/calculator'
import { JIM_TOTALS, jimRange } from '@/nutrition/targets'
import { addMinutes, parseTimeInput } from '@/lib/time'
import { LEVELS, nutritionGoal, onlyHomeBelow, PLACES, recommend, TRAINING_GOALS, type TrainingGoal } from '@/program/recommend'
import { type Level, type Place, PROGRAM_TEMPLATES, isTemplateId, templateById, templateSummary, type TemplateId } from '@/program/templates'
import { Segmented } from './builder-parts'
import { useTemplateNames, useTemplateText } from './builder-format'
import { ONBOARDING_BUILD, type OnboardingBuild } from './editor-nav'
import { FoodSetupFields, type MealCount } from './food-setup-fields'
import { DEFAULT_GOAL, GOAL_ORDER } from './targets-format'
import { ActivityPicker, TargetsCard } from './targets-parts'

// Hapat e parë (SPEC §3a, V2-E1-17, V102; bordet "Ti", "Ditët dhe oraret", "Stërvitja jote", "Programi për ty"): shtatë
// hapa në gjashtë ekrane, ditët dhe oraret bashkë si hapat 2 dhe 3. Hapi 1 është gjuha, gjinia (V102) dhe pesha;
// hapi 4 niveli, qëllimi dhe vendi, nga të cilët dalin rekomandimi i hapit 7 dhe qëllimi i ushqimit; hapi 5 janë
// objektivat (V32, V95: pa "Më vonë", burimi zgjidhet këtu) dhe hapi 6 dy pyetjet e "Si ha ti" (V94). Ekrani është në
// adresë (`?hapi=`) dhe zëvendësohet pa shtuar histori, që pas hapave butoni mbrapa i Android-it te Sot të mos
// kalojë nëpër hapat e mbyllur; fleta e orës (`&ora=`) shton një hap historie, që butoni mbrapa ta mbyllë. Çdo
// vlerë ndryshohet më vonë te Cilësimet; lejet e njoftimeve nuk kërkohen këtu. "Ndërto timin" (V2-E1-10) hap
// ndërtuesin brenda kësaj faqeje (`/fillimi/programi/…`, rrugët fëmijë te router.tsx), që pesha, ditët
// dhe oraret të mbeten këtu deri te "Ruaj programin", që i mbyll hapat me programin e ndërtuar.

type Screen = 'gjuha' | 'ditet' | 'stervitja' | 'objektivat' | 'ushqimi' | 'programi'
type TimeKey = 'fillimi' | 'zgjimi' | 'gjumi'
type Times = Record<TimeKey, string>

const STEPS = 7
/** Hapat e çdo ekrani, për rreshtin "Hapi 1 nga 7" dhe shiritin e përparimit. */
const SCREEN_STEPS: Record<Screen, readonly number[]> = { gjuha: [1], ditet: [2, 3], stervitja: [4], objektivat: [5], ushqimi: [6], programi: [7] }
const PREVIOUS: Record<Screen, Screen | null> = { gjuha: null, ditet: 'gjuha', stervitja: 'ditet', objektivat: 'stervitja', ushqimi: 'objektivat', programi: 'ushqimi' }
/** Parazgjedhjet e hapit 6 (V94): kalohet me një prekje. */
const DEFAULT_MEALS: MealCount = 4
const DEFAULT_LOGGING: FoodLogging = 'evening'
/** Parazgjedhjet e hapit 4 (V102): masë në palestër; niveli kërkohet. */
const DEFAULT_TRAINING_GOAL: TrainingGoal = 'mass'
const DEFAULT_PLACE: Place = 'gym'
const isScreen = (value: string | null): value is Screen => value !== null && Object.hasOwn(SCREEN_STEPS, value)
const isTimeKey = (value: string | null): value is TimeKey => value === 'fillimi' || value === 'zgjimi' || value === 'gjumi'

const WEIGHT_STEP = 0.5
const WEIGHT_START = 80
const TIME_STEP = 15
const TIME_LABELS: Record<TimeKey, MessageKey> = { fillimi: 'profile.trainingTime', zgjimi: 'profile.wake', gjumi: 'profile.sleep' }

/**
 * Mënyrat e tjera të nisjes, poshtë "Ose nis vetë": "Ndërto timin" (E1-10) dhe "Importo nga PDF" (E1-11).
 * Para profilit porta (gate.tsx) lejon vetëm `/fillimi` dhe adresat nën të, ndaj `to` është një adresë
 * brenda hapave (`/fillimi/…`). Pa asnjë, seksioni nuk shfaqet.
 */
const OWN_STARTS: readonly { to: string; icon: IconName; title: MessageKey; text: MessageKey }[] = [
  { to: ONBOARDING_BUILD, icon: 'nderto', title: 'builder.onboarding.title', text: 'builder.onboarding.text' },
  { to: '/fillimi/importo', icon: 'skedari', title: 'ai.entry.import', text: 'ai.entry.importText' },
]

/** Viti i sotëm, për kufijtë e vitit të lindjes. */
const thisYear = () => Number(localDate(new Date()).slice(0, 4))

export function OnboardingPage() {
  const { t } = useI18n()
  // Hapat janë jashtë kornizës: edhe këtu një faqe e re ("Ndërto timin") nis nga kreu (V225d).
  usePageScroll()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [weight, setWeight] = useState<number | null>(null)
  const [weightProblem, setWeightProblem] = useState(false)
  const [days, setDays] = useState<number[]>(DEFAULT_PROFILE.trainingDays)
  const [times, setTimes] = useState<Times>({
    fillimi: DEFAULT_PROFILE.trainingTime,
    zgjimi: DEFAULT_PROFILE.wakeTime,
    gjumi: DEFAULT_PROFILE.sleepTime,
  })
  const [sex, setSex] = useState<Sex | null>(null)
  const [sexProblem, setSexProblem] = useState(false)
  const [level, setLevel] = useState<Level | null>(null)
  const [trainingGoal, setTrainingGoal] = useState<TrainingGoal>(DEFAULT_TRAINING_GOAL)
  const [place, setPlace] = useState<Place>(DEFAULT_PLACE)
  const [picked, setPicked] = useState<TemplateId | null>(null)
  // Ditët e zgjedhura te fleta "Ndrysho ditët" mbahen siç janë (V224a), deri sa ndërrohet programi ose hapi 2.
  const [ownDays, setOwnDays] = useState<{ template: TemplateId; days: number[] } | null>(null)
  // Qëllimi i ushqimit ndjek qëllimin e stërvitjes (V102) derisa përdoruesi e ndryshon vetë te hapi 5.
  const [chosenTargets, setTargets] = useState<TargetsInput>(EMPTY_TARGETS_PROFILE)
  const targets: TargetsInput = { ...chosenTargets, sex, goal: chosenTargets.goal ?? nutritionGoal(trainingGoal) }
  const [source, setSource] = useState<TargetsSource>('personal')
  // Viti i shkruar mbahet këtu, që gabimi të mos humbë me "Mbrapa" (V224b). Gabimi del kur lihet fusha ose me "Vazhdo".
  const [yearText, setYearText] = useState('')
  const [yearChecked, setYearChecked] = useState(false)
  const [meals, setMeals] = useState<MealCount>(DEFAULT_MEALS)
  const [logging, setLogging] = useState<FoodLogging>(DEFAULT_LOGGING)
  const [problem, setProblem] = useState<MessageKey | null>(null)
  const [busy, setBusy] = useState(false)
  // Programi i krijuar nga shablloni te "Fillo programin", që një provë e dytë pas gabimit të mos krijojë kopje.
  const createdProgram = useRef<{ template: string; id: string } | null>(null)

  const weightValid = weight !== null && parseWeight(String(weight)) !== null
  const names = useTemplateNames()
  const recommendation = useMemo(
    () => recommend({ sex, level: level ?? 'intermediate', goal: trainingGoal, place, days: days.length }),
    [sex, level, trainingGoal, place, days.length],
  )
  const selected = picked ?? recommendation.id
  const own = ownDays?.template === selected ? ownDays.days : null
  const trainingDays = own ?? daysForTemplate(selected, days)
  // "Ndërto timin" (V253f): ditët ndjekin numrin e ditëve të programit të ndërtuar, edhe kur u ndryshuan vetë.
  const [builtDays, setBuiltDays] = useState<number[] | null>(null)
  const buildDays = (count: number, template: unknown) => (builtDays?.length === count ? builtDays : proposedDays(days, null, count, isTemplateId(template) ? template : null))
  const profile = () => ({ weightKg: weight!, trainingDays: days, trainingTime: times.fillimi, wakeTime: times.zgjimi, sleepTime: times.gjumi })
  // "Ndërto timin": ndërtuesi brenda hapave; "Ruaj programin" i mbyll me programin e ndërtuar si aktiv.
  // Pa peshë (p.sh. app-i u rihap në mes të ndërtimit) hapat nisin nga e para; drafti mbetet te Programet.
  const build: OnboardingBuild = {
    finish: async (programId) => {
      if (!weightValid) {
        navigate('/fillimi', { replace: true })
        return
      }
      await finish(programId)
    },
    days: buildDays,
    chosen: days,
    editDays: (count, template) =>
      setParams((current) => {
        const query = new URLSearchParams(current)
        query.set('ditet', String(count))
        if (template) query.set('shablloni', template)
        return query
      }),
  }
  const child = useOutlet(build)
  // Hapi 4 (V95) nuk kalohet pa një burim: "Plani i Jimit" ose të dhënat e plota të kalkulatorit. Hapi 5 (V94):
  // vaktet vlejnë që nga dita e parë, ndaj ruhen si të ndryshuara dje (çdo ndryshim orari vlen nga dita tjetër).
  // Me "Plani i Jimit" vaktet mbeten ato të planit dhe ruhet vetëm mënyra e regjistrimit.
  async function finish(programId?: string) {
    // Objektivat, vaktet dhe zgjedhjet ruhen para se profili të shënohet i plotësuar (V152): porta e hap Sot sapo
    // `onboarded_at` shkruhet, dhe Sot nuk duhet të lexojë objektivat e Jimit të shkallëzuara.
    const setup = async () => {
      if (level) await saveTrainingProfile(store, { level, goal: trainingGoal, place })
      if (sex) await saveSex(store, sex)
      // Dita e ushqimit, jo e kalendarit: pas mesnate hapat e parë i përkasin ditës që po mbaron (V46, V108), dhe
      // objektivat personale vlejnë që nga ajo ditë.
      const today = await currentFoodDate(store, store.now())
      if (source === 'jim') {
        await setTargetsChoice(store, 'jim', today)
        await saveFoodLogging(store, logging)
        await ensureSupplements(store)
        return
      }
      // "Të miat" (V106): Plani im nis nga Plani i Vrullit; "Plani i Jimit" nuk ruan asnjë bazë.
      if (isComplete(targets)) {
        await saveTargetsProfile(store, targets, today)
        await savePlanBase(store, 'vrull')
      }
      await saveFoodSetup(store, { meals, logging }, shiftDate(await currentFoodDate(store, store.now()), -1))
      await ensureSupplements(store)
    }
    if (programId) {
      // "Ndërto timin": programi i ndërtuar mbetet siç e ndërtoi përdoruesi, me aq ditë stërvitjeje sa ka ai (V253f).
      const count = (await store.where('program_days', 'program_id', programId)).length
      const template = (await store.get('programs', programId))?.template
      await completeOnboarding(store, { ...profile(), trainingDays: count ? buildDays(count, template) : days }, undefined, programId, setup)
    } else if (selected === 'shortcut_to_size') {
      // Shortcut to Size ka burimin e vet (`completeOnboarding` pa `programId`).
      await completeOnboarding(store, { ...profile(), trainingDays }, undefined, undefined, setup)
    } else {
      // Një provë e dytë pas një dështimi ripërdor programin e krijuar, pa kopje të dyta.
      const created = createdProgram.current?.template === selected ? createdProgram.current.id : await createFromTemplate(store, selected, names)
      createdProgram.current = { template: selected, id: created }
      await completeOnboarding(store, { ...profile(), trainingDays }, undefined, created, setup)
    }
  }
  // Pa peshë të vlefshme (p.sh. kur app-i rihapet në mes) hapat nisin nga e para.
  const requested = params.get('hapi')
  // Përgjigjet rrinë vetëm në kujtesë, ndërsa `?hapi` mbetet në adresë pas një rifreskimi: një ekran pa gjendjen
  // e hapave para tij kthehet te i pari që mungon.
  const screen: Screen =
    !weightValid || sex === null || !isScreen(requested) ? 'gjuha' : level === null && SCREEN_STEPS[requested][0] > SCREEN_STEPS.stervitja[0] ? 'stervitja' : requested
  const stale = isScreen(requested) && requested !== screen
  // Adresa ndjek ekranin, që hapi 1 të mos kërcejë përpara sapo plotësohet.
  useEffect(() => {
    if (stale) setParams({ hapi: screen }, { replace: true })
  }, [stale, screen, setParams])
  const sheet = screen === 'ditet' && isTimeKey(params.get('ora')) ? (params.get('ora') as TimeKey) : null
  const steps = SCREEN_STEPS[screen]

  const go = (next: Screen) => {
    setProblem(null)
    setPicked(null)
    setParams({ hapi: next }, { replace: true })
  }
  const previous = PREVIOUS[screen]

  function changeWeight(next: number | null) {
    setWeight(next === null ? null : Math.round(next * 100) / 100)
    setWeightProblem(false)
  }

  async function next() {
    if (screen === 'gjuha') {
      if (!weightValid) setWeightProblem(true)
      if (sex === null) setSexProblem(true)
      if (!weightValid || sex === null) return
      return go('ditet')
    }
    if (screen === 'ditet') {
      if (days.length === 0) return setProblem('profile.daysInvalid')
      return go('stervitja')
    }
    if (screen === 'stervitja') {
      if (level === null) return setProblem('entry.training.required')
      return go('objektivat')
    }
    if (screen === 'objektivat') {
      if (source === 'personal' && parseBirthYear(yearText, thisYear()).invalid) {
        setYearChecked(true)
        setProblem(null)
        return
      }
      if (source === 'personal' && !isComplete(targets)) return setProblem('entry.targets.required')
      return go('ushqimi')
    }
    if (screen === 'ushqimi') return go('programi')
    setBusy(true)
    setProblem(null)
    try {
      await finish()
      // Porta (gate.tsx) e sheh profilin e plotësuar dhe e hap Sot vetë.
    } catch {
      setProblem('entry.saveFailed')
      setBusy(false)
    }
  }

  const daySheet = screen === 'programi' && params.get('ditet') === '1'
  const stepText = steps.length === 1 ? t('entry.steps.one', { step: steps[0], total: STEPS }) : t('entry.steps.two', { first: steps[0], second: steps[1], total: STEPS })
  const last = steps[steps.length - 1]

  if (child) {
    // Ndërtuesi, me kornizën e ekraneve pa tab-bar (si AppShell).
    return (
      <div className="relative isolate min-h-dvh bg-background pt-[var(--safe-top)] text-foreground">
        <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
        <main className="mx-auto w-full max-w-[480px] px-4 pt-5 pb-[calc(var(--safe-bottom)+24px)]">{child}</main>
        {Number(params.get('ditet')) > 0 ? (
          <DaysSheet
            count={Number(params.get('ditet'))}
            days={buildDays(Number(params.get('ditet')), params.get('shablloni'))}
            onClose={() => navigate(-1)}
            onSave={(next) => {
              setBuiltDays(next)
              navigate(-1)
            }}
          />
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground">
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <header className="flex shrink-0 flex-col gap-2.5">
          <div className={cn('flex h-14 items-center gap-1', previous ? 'px-2' : 'px-4')}>
            {previous ? (
              <Button variant="ghost" size="icon" aria-label={t('common.back')} className="rounded-pill" onClick={() => go(previous)}>
                <Icon name="mbrapa" size={22} />
              </Button>
            ) : null}
            <span className="type-caption text-muted-foreground tabular-nums">{stepText}</span>
          </div>
          <div
            role="progressbar"
            aria-label={t('entry.steps.label')}
            aria-valuemin={1}
            aria-valuemax={STEPS}
            aria-valuenow={last}
            aria-valuetext={stepText}
            className="grid grid-cols-7 gap-1.5 px-4"
          >
            {Array.from({ length: STEPS }, (_, index) => (
              <span key={index} className={cn('h-1 rounded-pill', index < last ? 'bg-ember' : 'bg-track')} />
            ))}
          </div>
        </header>

        <main className={cn('flex flex-1 flex-col px-4 pt-6', screen === 'programi' ? 'gap-4' : screen === 'stervitja' ? 'gap-5' : 'gap-7')}>
          {screen === 'gjuha' ? (
            <LanguageAndWeight
              weight={weight}
              invalid={weightProblem}
              onWeight={changeWeight}
              sex={sex}
              sexInvalid={sexProblem}
              onSex={(next) => (setSex(next), setSexProblem(false))}
            />
          ) : null}
          {screen === 'ditet' ? (
            <DaysAndTimes days={days} times={times} onDays={(next) => (setDays(next), setOwnDays(null), setProblem(null))} onOpenTime={(key) => setParams({ hapi: 'ditet', ora: key })} />
          ) : null}
          {screen === 'stervitja' ? (
            <TrainingStep
              sex={sex}
              level={level}
              goal={trainingGoal}
              place={place}
              onLevel={(next) => (setLevel(next), setProblem(null))}
              onGoal={setTrainingGoal}
              onPlace={setPlace}
            />
          ) : null}
          {screen === 'objektivat' ? (
            <TargetsStep
              source={source}
              onSource={(next) => (setSource(next), setProblem(null))}
              targets={targets}
              weightKg={weight!}
              sessionsPerWeek={days.length}
              yearText={yearText}
              yearChecked={yearChecked}
              onYear={(text) => {
                setYearText(text)
                setYearChecked(false)
                setTargets((current) => ({ ...current, birthYear: parseBirthYear(text, thisYear()).value }))
                setProblem(null)
              }}
              onYearBlur={() => setYearChecked(true)}
              onChange={(patch) => (setTargets((current) => ({ ...current, ...patch })), setProblem(null))}
            />
          ) : null}
          {screen === 'ushqimi' ? (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <h1 className="type-display-m">{t('foodday.setup.title')}</h1>
                <p className="type-body text-muted-foreground">{t(source === 'jim' ? 'entry.food.textJim' : 'entry.food.text')}</p>
              </div>
              <FoodSetupFields meals={source === 'jim' ? null : meals} logging={logging} onMeals={setMeals} onLogging={setLogging} />
            </div>
          ) : null}
          {screen === 'programi' ? (
            <ChooseProgramme
              recommendation={recommendation}
              selected={selected}
              onSelect={(id) => {
                if (id !== selected) setOwnDays(null)
                setPicked(id)
              }}
              sex={sex}
              level={level ?? 'intermediate'}
              place={place}
              goal={trainingGoal}
              days={days}
              ownDays={own}
              onEditDays={() => setParams({ hapi: 'programi', ditet: '1' })}
            />
          ) : null}
        </main>

        <footer className="shrink-0 px-4 pt-3 pb-6">
          {problem ? (
            <p role="alert" className="mb-3 flex items-start gap-2 type-caption text-danger">
              <Icon name="paralajmerim" size={18} />
              {t(problem)}
            </p>
          ) : null}
          {/* `key`: "Vazhdo" i hapit tjetër është buton tjetër, që një prekje e dyfishtë të mos kapërcejë një hap. */}
          <Button key={screen} variant="primary" size="xl" disabled={busy} onClick={() => void next()}>
            {screen !== 'programi' ? t('entry.continue') : t(busy ? 'entry.programme.saving' : 'entry.programme.start')}
          </Button>
        </footer>
      </div>

      {daySheet ? (
        <DaysSheet
          count={templateSummary(templateById(selected)).days}
          days={trainingDays}
          onClose={() => navigate(-1)}
          onSave={(next) => {
            // Programi i zgjedhur mbetet, edhe kur numri i ri i ditëve do të rekomandonte tjetër.
            setPicked(selected)
            setOwnDays({ template: selected, days: next })
            navigate(-1)
          }}
        />
      ) : null}
      {sheet ? (
        <TimeSheet
          title={t(TIME_LABELS[sheet])}
          value={times[sheet]}
          onClose={() => navigate(-1)}
          onSave={(value) => {
            setTimes((current) => ({ ...current, [sheet]: value }))
            navigate(-1)
          }}
        />
      ) : null}
    </div>
  )
}

/** Hapi 1: gjuha (ndryshon menjëherë tekstet) dhe pesha e sotme, me numrin e madh që shkruhet ose ndryshon me 0,5 kg. */
function LanguageAndWeight({
  weight,
  invalid,
  onWeight,
  sex,
  sexInvalid,
  onSex,
}: {
  weight: number | null
  invalid: boolean
  onWeight: (weight: number | null) => void
  sex: Sex | null
  sexInvalid: boolean
  onSex: (sex: Sex) => void
}) {
  const { t, fmt, lang } = useI18n()
  const unit = useWeightUnit()
  const bodyStep = unit === 'lb' ? 1 : WEIGHT_STEP
  const legend = useId()
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const sexLegend = useId()
  const sexNoteId = useId()
  const sexErrorId = useId()
  // Teksti gjatë shkrimit; jashtë fokusit numri shfaqet sipas gjuhës (80,5 / 80.5).
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (weight === null ? '' : fmt.number(shownWeight(weight, unit), { minDigits: 1, maxDigits: 1 }))

  function commit() {
    if (draft === null) return
    const text = draft.trim()
    const parsed = Number(text.replace(',', '.'))
    if (!text) onWeight(null)
    else if (Number.isFinite(parsed)) onWeight(toKg(parsed, unit))
    setDraft(null)
  }

  // Hapi është në njësinë e zgjedhur (0,5 kg ose 1 lb); pesha mbahet në kg (V115).
  const step = (delta: number) => onWeight(weight === null ? WEIGHT_START : stepWeight(weight, delta > 0 ? 1 : -1, bodyStep, unit))

  return (
    <>
      <h1 className="type-display-m">{t('entry.language.title')}</h1>

      <div role="group" aria-labelledby={legend} className="flex flex-col gap-2.5">
        <h2 id={legend} className="type-label text-muted-foreground">
          {t('settings.language')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGES.map((option) => {
            const pressed = lang === option
            return (
              <button
                key={option}
                type="button"
                lang={LOCALES[option]}
                aria-pressed={pressed}
                onClick={() => void chooseLanguage(store, option)}
                className={cn(
                  'flex h-14 items-center justify-center gap-2 rounded-md border font-display text-[22px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                  pressed ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-foreground',
                )}
              >
                {pressed ? <Icon name="zgjedhur" size={20} /> : null}
                {LANGUAGE_NAMES[option]}
              </button>
            )
          })}
        </div>
      </div>

      <div role="group" aria-labelledby={sexLegend} aria-describedby={sexInvalid ? `${sexErrorId} ${sexNoteId}` : sexNoteId} className="flex flex-col gap-2.5">
        <h2 id={sexLegend} className="type-label text-muted-foreground">
          {t('food.targets.sex')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {(['male', 'female'] as const).map((option) => (
            <OptionButton key={option} pressed={sex === option} onClick={() => onSex(option)} className="h-14 text-[17px]">
              {t(`food.targets.${option}`)}
            </OptionButton>
          ))}
        </div>
        {sexInvalid ? (
          <span id={sexErrorId} className="type-caption text-danger">
            {t('entry.sex.required')}
          </span>
        ) : null}
        <p id={sexNoteId} className="type-caption text-muted-foreground">
          {t('entry.sex.note')}
        </p>
      </div>

      <div className={cn(surfaceClass, 'flex flex-col gap-4 rounded-xl p-4')}>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={inputId} className="type-label text-muted-foreground">
            {t('settings.weightToday')}
          </label>
          <div role="group" aria-label={t('units.chooseLabel')} className="flex gap-1.5">
            {WEIGHT_UNITS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={unit === option}
                onClick={() => void chooseWeightUnit(store, option)}
                className={cn(
                  'h-touch min-w-touch rounded-md border px-3 font-display text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                  unit === option ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-foreground',
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <input
            id={inputId}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="–"
            value={shown}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? `${errorId} ${hintId}` : hintId}
            onFocus={(event) => {
              setDraft(shown)
              event.currentTarget.select()
            }}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
            className={cn('h-[100px] w-full min-w-0 rounded-md bg-transparent text-center type-display-hero', invalid && 'text-danger')}
          />
          <span id={hintId} className="type-body text-muted-foreground">
            {weight === null ? t('entry.weight.hintEmpty', { unit }) : t('entry.weight.hint', { unit })}
          </span>
          {invalid ? (
            <span id={errorId} className="text-center type-caption text-danger">
              {t('profile.weightInvalid', bodyWeightRange(unit))}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="xl" aria-label={t('ui.stepper.lowerWeight', { step: bodyStep, unit })} onClick={() => step(-bodyStep)}>
            {`−${fmt.number(bodyStep)}`}
          </Button>
          <Button variant="secondary" size="xl" aria-label={t('ui.stepper.raiseWeight', { step: bodyStep, unit })} onClick={() => step(bodyStep)}>
            {`+${fmt.number(bodyStep)}`}
          </Button>
        </div>
      </div>

      <p className="type-caption text-muted-foreground">{t('entry.weight.note')}</p>
    </>
  )
}

/** Hapat 2 dhe 3: ditët e stërvitjes, ora e stërvitjes (e njëjta për çdo ditë), zgjimi dhe gjumi. */
function DaysAndTimes({ days, times, onDays, onOpenTime }: { days: number[]; times: Times; onDays: (days: number[]) => void; onOpenTime: (key: TimeKey) => void }) {
  const { t } = useI18n()
  const daysLabel = useId()
  const daysHint = useId()
  const trainingTitle = useId()
  const restTitle = useId()

  const count = days.length
  const hint = count === 0 ? t('profile.daysInvalid') : t('entry.days.hint', { count })

  return (
    <>
      <h1 className="type-display-m">{t('entry.days.title')}</h1>

      <div className="flex flex-col gap-2.5">
        <h2 id={daysLabel} className="type-label text-muted-foreground">
          {t('settings.trainingDays')}
        </h2>
        <DayPicker value={days} onChange={onDays} labelledBy={daysLabel} describedBy={daysHint} dayLabel={(day) => t(`entry.days.letter.${day}` as 'entry.days.letter.1')} />
        <p id={daysHint} className="type-caption text-muted-foreground tabular-nums">
          {hint}
        </p>
      </div>

      <section aria-labelledby={trainingTitle} className="flex flex-col gap-2.5">
        <h2 id={trainingTitle} className="type-label text-muted-foreground">
          {t('profile.trainingTime')}
        </h2>
        <div className={cn(surfaceClass, 'overflow-hidden rounded-lg')}>
          <TimeRow label={t('entry.times.start')} detail={t('entry.times.startDetail', { count })} value={times.fillimi} onClick={() => onOpenTime('fillimi')} />
        </div>
      </section>

      <section aria-labelledby={restTitle} className="flex flex-col gap-2.5">
        <h2 id={restTitle} className="type-label text-muted-foreground">
          {t('entry.times.wakeSleep')}
        </h2>
        <div className={cn(surfaceClass, 'flex flex-col divide-y divide-border overflow-hidden rounded-lg')}>
          <TimeRow label={t('profile.wake')} value={times.zgjimi} onClick={() => onOpenTime('zgjimi')} />
          <TimeRow label={t('profile.sleep')} value={times.gjumi} onClick={() => onOpenTime('gjumi')} />
        </div>
        <p className="type-caption text-muted-foreground">{t('entry.times.note')}</p>
      </section>
    </>
  )
}

/** Rreshti i një ore: emri (dhe fjalia poshtë) majtas, ora e madhe djathtas; e gjithë rreshti hap fletën. */
function TimeRow({ label, detail, value, onClick }: { label: string; detail?: string; value: string; onClick: () => void }) {
  const detailId = useId()
  return (
    <button
      type="button"
      aria-label={`${label}, ${value}`}
      aria-describedby={detail ? detailId : undefined}
      onClick={onClick}
      className={cn('flex w-full items-center justify-between gap-3 py-2 pr-3.5 pl-4 text-left', detail ? 'min-h-[72px] py-3' : 'min-h-row')}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="type-body-strong">{label}</span>
        {detail ? (
          <span id={detailId} className="type-caption text-muted-foreground">
            {detail}
          </span>
        ) : null}
      </span>
      <span className="shrink-0 type-display-s tabular-nums">{value}</span>
    </button>
  )
}

/** Fleta e një ore: ora e madhe (24 orë) që shkruhet ("1930", "7", "6.45") ose ndryshon me 15 minuta. */
function TimeSheet({
  title,
  value,
  onClose,
  onSave,
}: {
  title: string
  value: string
  onClose: () => void
  onSave: (value: string) => void
}) {
  const { t, fmt } = useI18n()
  const inputId = useId()
  const hintId = useId()
  const [time, setTime] = useState(value)
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft === null) return
    const parsed = parseTimeInput(draft)
    if (parsed) setTime(parsed)
    setDraft(null)
  }

  const footer = (
    <Button variant="primary" size="xl" disabled={!isTime(time)} onClick={() => onSave(time)}>
      {t('common.save')}
    </Button>
  )
  return (
    <Sheet title={title} onClose={onClose} footer={footer}>
      <div className="flex flex-col items-center gap-1.5">
        <label htmlFor={inputId} className="sr-only">
          {title}
        </label>
        <input
          id={inputId}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          value={draft ?? time}
          aria-describedby={hintId}
          onFocus={(event) => {
            setDraft(time)
            event.currentTarget.select()
          }}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
          className="h-[88px] w-full min-w-0 rounded-md bg-transparent text-center type-display-xl"
        />
        <span id={hintId} className="type-body text-muted-foreground">
          {t('entry.times.hint')}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="xl" aria-label={t('form.time.earlier', { label: title, minutes: TIME_STEP })} onClick={() => setTime(addMinutes(time, -TIME_STEP))}>
          {`−${fmt.unit(TIME_STEP, 'min')}`}
        </Button>
        <Button variant="secondary" size="xl" aria-label={t('form.time.later', { label: title, minutes: TIME_STEP })} onClick={() => setTime(addMinutes(time, TIME_STEP))}>
          {`+${fmt.unit(TIME_STEP, 'min')}`}
        </Button>
      </div>
    </Sheet>
  )
}

/** "Ndrysho ditët" te hapi 7 (V224a): nga ditët që do të kishe; ruhen me "Gati". */
function DaysSheet({ count, days, onClose, onSave }: { count: number; days: number[]; onClose: () => void; onSave: (days: number[]) => void }) {
  const { t } = useI18n()
  const labelId = useId()
  const [draft, setDraft] = useState(days)
  return (
    <Sheet
      title={t('programs.switch.pickDays')}
      description={t('programs.switch.pickHint', { count, chosen: draft.length })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={draft.length === 0} onClick={() => onSave(draft)}>
          {t('programs.switch.pickDone')}
        </Button>
      }
    >
      <span id={labelId} className="sr-only">
        {t('programs.switch.pickDays')}
      </span>
      <DayPicker value={draft} onChange={setDraft} labelledBy={labelId} />
    </Sheet>
  )
}

/** Zgjedhja e një opsioni (gjuha, gjinia, qëllimi, vendi): i zgjedhuri në bojë, 44 px prekja. */
function OptionButton({ pressed, onClick, className, children }: { pressed: boolean; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex min-h-touch items-center justify-center gap-2 rounded-md border px-3 text-center font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        pressed ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-foreground',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Niveli në formën e gjinisë (`programs.levelFemale.*` për gruan). */
function useLevelName() {
  const { t } = useI18n()
  return (level: Level, sex: Sex | null) => t(sex === 'female' ? `programs.levelFemale.${level}` : `programs.level.${level}`)
}

/** Hapi 4 (V102, bordi "Stërvitja jote"): niveli (kërkohet), qëllimi dhe vendi, që japin rekomandimin e hapit 7. */
function TrainingStep({
  sex,
  level,
  goal,
  place,
  onLevel,
  onGoal,
  onPlace,
}: {
  sex: Sex | null
  level: Level | null
  goal: TrainingGoal
  place: Place
  onLevel: (level: Level) => void
  onGoal: (goal: TrainingGoal) => void
  onPlace: (place: Place) => void
}) {
  const { t } = useI18n()
  const levelName = useLevelName()
  const levelLegend = useId()
  const goalLegend = useId()
  const placeLegend = useId()
  const hintId = useId()
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h1 className="type-display-m">{t('entry.training.title')}</h1>
        <p className="type-body text-muted-foreground">{t('entry.training.text')}</p>
      </div>

      <section role="group" aria-labelledby={levelLegend} className="flex flex-col gap-2">
        <h2 id={levelLegend} className="type-label text-muted-foreground">
          {t('entry.training.level')}
        </h2>
        {LEVELS.map((option) => {
          const pressed = level === option
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              aria-label={levelName(option, sex)}
              aria-describedby={`${hintId}-${option}`}
              onClick={() => onLevel(option)}
              className={cn(
                'flex min-h-14 flex-col justify-center rounded-lg border px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                pressed ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-foreground',
              )}
            >
              <span id={`${hintId}-${option}`} className="type-body-strong">
                {t(`programs.levelHint.${option}`)}
              </span>
              <span aria-hidden className={cn('type-caption', pressed ? 'text-background' : 'text-muted-foreground')}>
                {levelName(option, sex)}
              </span>
            </button>
          )
        })}
      </section>

      <section role="group" aria-labelledby={goalLegend} className="flex flex-col gap-2">
        <h2 id={goalLegend} className="type-label text-muted-foreground">
          {t('entry.training.goal')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {TRAINING_GOALS.map((option) => (
            <OptionButton key={option} pressed={goal === option} onClick={() => onGoal(option)} className="min-h-12 text-[15px]">
              {t(`programs.goal.${option}`)}
            </OptionButton>
          ))}
        </div>
      </section>

      <section role="group" aria-labelledby={placeLegend} className="flex flex-col gap-2">
        <h2 id={placeLegend} className="type-label text-muted-foreground">
          {t('entry.training.place')}
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {PLACES.map((option) => (
            <OptionButton key={option} pressed={place === option} onClick={() => onPlace(option)} className="min-h-12 text-[15px]">
              {t(`programs.place.${option}`)}
            </OptionButton>
          ))}
        </div>
      </section>
    </>
  )
}

/**
 * Hapi 7 (V102, bordi "Programi për ty"): çipat e arsyes, programi i rekomanduar, dy alternativat si rreshta që
 * zgjidhen (radio), shënimi i shëndetit dhe, poshtë, "Ndërto timin" / "Importo nga PDF".
 */
function ChooseProgramme({
  recommendation,
  selected,
  onSelect,
  sex,
  level,
  place,
  goal,
  days,
  ownDays,
  onEditDays,
}: {
  recommendation: ReturnType<typeof recommend>
  selected: TemplateId
  onSelect: (id: TemplateId) => void
  sex: Sex | null
  level: Level
  place: Place
  goal: TrainingGoal
  days: number[]
  /** Ditët e zgjedhura te fleta për këtë program; null kur s'u prekën. */
  ownDays: number[] | null
  onEditDays: () => void
}) {
  const { t, lang } = useI18n()
  const levelName = useLevelName()
  const text = useTemplateText()
  const ownTitle = useId()
  const alsoTitle = useId()
  const lower = (value: string) => value.toLocaleLowerCase(lang)
  const summary = (id: TemplateId) => {
    const template = templateById(id)
    const { weeks, days: count } = templateSummary(template)
    return { weeks: t('builder.count.weeks', { count: weeks }), count, days: t('builder.count.days', { count }), place: lower(t(`programs.placeShort.${template.place}`)) }
  }
  const main = summary(recommendation.id)
  // Programi i zgjedhur me tjetër numër ditësh: ditët bëhen ato të programit (V102, `daysForTemplate`).
  const sorted = [...days].sort((a, b) => a - b)
  const fitted = ownDays ?? daysForTemplate(selected, days)
  const changed = ownDays !== null || fitted.join() !== sorted.join()
  const input = { sex, level, goal, place, days: days.length }
  // Qëllimi thuhet vetëm kur ndryshon zgjedhjen (V253h).
  const goalCounts = new Set(TRAINING_GOALS.map((option) => recommend({ ...input, goal: option }).id)).size > 1
  const chips = [levelName(level, sex), t(`programs.placeShort.${place}`), t('builder.count.days', { count: (ownDays ?? days).length }), ...(goalCounts ? [t(`programs.goal.${goal}`)] : [])]
  // Programi i propozuar nën nivelin e zgjedhur thotë pse (V253h): sa ditë duhen për një të nivelit.
  const reaches = (count: number) => LEVELS.indexOf(templateById(recommend({ ...input, days: count }).id).level) >= LEVELS.indexOf(level)
  const moreDays = place === 'gym' && !reaches(days.length) ? [1, 2, 3, 4, 5, 6].find((count) => count > days.length && reaches(count)) : undefined
  // Te adresa, që butoni mbrapa ta mbyllë (V253i).
  const [allOpen, openAll, closeAll] = useSheetParam('lista')
  // Një program i zgjedhur te "Të gjitha" del i zgjedhur te lista, mbi dy alternativat.
  // Kur për në shtëpi s'ka program për nivelin, alternativat e palestrës zëvendësohen me "Ndërto vetë" (V224c).
  const homeOnly = place === 'home' && onlyHomeBelow(level)
  const others = [selected, ...(homeOnly ? [] : recommendation.alternatives)].filter((id, index, list) => id !== recommendation.id && list.indexOf(id) === index)
  // Ditët e marra nga modeli, jo nga të zgjedhurat (full body): rreshti thotë pse.
  const moved = !ownDays && fitted.some((day) => !sorted.includes(day)) && (sorted.length > fitted.length || sorted.some((day) => !fitted.includes(day)))
  const wanted = templateSummary(templateById(selected)).days

  return (
    <>
      <h1 className="type-display-m">{t('entry.programme.title')}</h1>

      <ul className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li key={chip} className="flex h-7 items-center rounded-pill bg-surface-2 px-2.5 text-[13px] leading-[1.2] font-semibold">
            {chip}
          </li>
        ))}
      </ul>

      <div role="radiogroup" aria-label={t('tab.programme')} className="flex flex-col gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={selected === recommendation.id}
          onClick={() => onSelect(recommendation.id)}
          className={cn(
            'flex w-full flex-col items-start gap-2 rounded-xl border-2 bg-surface p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
            selected === recommendation.id ? 'border-foreground' : 'border-subtle',
          )}
        >
          <span className="flex items-center gap-2 type-label text-ember-text">
            <Icon name="zgjedhur" size={18} />
            {t('entry.programme.recommended')}
          </span>
          <span className="type-display-s">{text.name(recommendation.id)}</span>
          <span className="type-caption text-muted-foreground tabular-nums">
            {`${levelName(templateById(recommendation.id).level, sex)} · ${t('entry.programme.meta', { weeks: main.weeks, days: t('builder.count.days', { count: main.count }), place: main.place })}`}
          </span>
          <span className="type-body">{t(`programs.for.${recommendation.id}`)}</span>
        </button>

        {moreDays ? <p className="type-body">{t('entry.programme.levelWhy', { count: days.length, more: moreDays })}</p> : null}

        {homeOnly ? <p className="type-body">{t('entry.programme.onlyHome')}</p> : null}

        <div className="mt-2 flex items-center justify-between gap-3">
          {homeOnly && others.length === 0 ? (
            <span />
          ) : (
            <h2 id={alsoTitle} className="type-label text-muted-foreground">
              {t('entry.programme.alsoTitle')}
            </h2>
          )}
          <button
            type="button"
            onClick={() => openAll()}
            className="-mr-2 flex min-h-touch items-center px-2 type-body-strong text-ember-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('entry.programme.all')}
          </button>
        </div>
        {others.map((id) => {
          const item = summary(id)
          const checked = selected === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onSelect(id)}
              className={cn(
                'flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border bg-surface px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                checked ? 'border-2 border-foreground' : 'border-subtle',
              )}
            >
              <span className="flex min-w-0 flex-col">
                <span className="type-body-strong">{text.name(id)}</span>
                <span className="type-caption text-muted-foreground tabular-nums">{[levelName(templateById(id).level, sex), item.weeks, item.days, item.place].join(' · ')}</span>
              </span>
              {checked ? <Icon name="zgjedhur" size={20} /> : null}
            </button>
          )
        })}
      </div>

      {allOpen ? (
        <Sheet title={t('entry.programme.allTitle')} onClose={() => void closeAll()}>
          <div role="radiogroup" aria-label={t('entry.programme.allTitle')} className="flex flex-col gap-2">
            {PROGRAM_TEMPLATES.map((template) => {
              const item = summary(template.id)
              const checked = selected === template.id
              return (
                <button
                  key={template.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => {
                    onSelect(template.id)
                    void closeAll()
                  }}
                  className={cn(
                    'flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border bg-surface px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                    checked ? 'border-2 border-foreground' : 'border-subtle',
                  )}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="type-body-strong">{text.name(template.id)}</span>
                    <span className="type-caption text-muted-foreground tabular-nums">
                      {[levelName(template.level, sex), item.weeks, item.days, item.place].join(' · ')}
                    </span>
                  </span>
                  {checked ? <Icon name="zgjedhur" size={20} /> : null}
                </button>
              )
            })}
          </div>
        </Sheet>
      ) : null}

      {changed ? (
        <div className="flex flex-col items-start">
          <p role="status" className="type-caption text-muted-foreground tabular-nums">
            {[
              t('entry.programme.days', { count: fitted.length, days: fitted.map((day) => weekdayInSentence(t, lang, day)).join(', ') }) + '.',
              !ownDays && wanted !== sorted.length ? t('entry.programme.daysWhy', { count: wanted }) : null,
              moved ? t('entry.programme.daysRest') : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          <button
            type="button"
            onClick={onEditDays}
            className="flex min-h-touch items-center type-body-strong text-ember-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('programs.switch.editDays')}
          </button>
        </div>
      ) : null}

      {homeOnly && OWN_STARTS.length > 0 ? (
        <section aria-labelledby={ownTitle} className="flex flex-col gap-2.5">
          <h2 id={ownTitle} className="type-label text-muted-foreground">
            {t('entry.programme.buildOwn')}
          </h2>
          <OwnStarts />
        </section>
      ) : null}

      <p className="flex items-start gap-2 type-caption text-muted-foreground">
        <Icon name="paralajmerim" size={18} />
        <span>{t('programs.health')}</span>
      </p>

      {!homeOnly && OWN_STARTS.length > 0 ? (
        <section aria-labelledby={ownTitle} className="flex flex-col gap-2.5">
          <h2 id={ownTitle} className="type-label text-muted-foreground">
            {t('entry.programme.orStartOwn')}
          </h2>
          <OwnStarts />
        </section>
      ) : null}
    </>
  )
}

/** "Ndërto timin" dhe "Importo nga PDF" si pllaka (bordi "Programi"). */
function OwnStarts() {
  const { t } = useI18n()
  const navigate = useNavigate()
  return (
    <div className="grid grid-cols-2 gap-2">
      {OWN_STARTS.map((option) => (
        <button
          key={option.to}
          type="button"
          onClick={() => navigate(option.to)}
          className={cn(surfaceClass, 'flex min-h-[100px] flex-col items-start justify-between gap-3 rounded-lg p-3.5 text-left')}
        >
          <Icon name={option.icon} size={24} />
          <span className="flex flex-col gap-1">
            <span className="type-title">{t(option.title)}</span>
            <span className="type-caption text-muted-foreground">{t(option.text)}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

/**
 * Hapi 5 (V32, bordi "Hapat e parë · Objektivat"): viti i lindjes, gjatësia, aktiviteti dhe
 * qëllimi, me objektivat që dalin menjëherë. Pesha dhe gjinia vijnë nga hapi 1, seancat nga ditët e hapit 2, qëllimi nga hapi 4.
 */
function TargetsStep({
  source,
  onSource,
  targets,
  weightKg,
  sessionsPerWeek,
  yearText,
  yearChecked,
  onYear,
  onYearBlur,
  onChange,
}: {
  source: TargetsSource
  onSource: (source: TargetsSource) => void
  targets: TargetsInput
  weightKg: number
  sessionsPerWeek: number
  yearText: string
  yearChecked: boolean
  onYear: (text: string) => void
  onYearBlur: () => void
  onChange: (patch: Partial<TargetsInput>) => void
}) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const yearId = useId()
  const heightId = useId()
  const yearErrorId = useId()
  const [heightText, setHeightText] = useState(targets.heightCm === null ? '' : String(targets.heightCm))
  const [today] = useState(() => localDate(new Date()))
  const year = Number(today.slice(0, 4))
  const set = onChange
  const yearError = yearChecked && parseBirthYear(yearText, year).invalid
  const result = personalTargets(targets, { weightKg, sessionsPerWeek, date: today })
  const fieldClass = 'h-[50px] w-full rounded-md border border-border bg-surface-2 px-3 font-display text-[22px] font-extrabold text-foreground tabular-nums placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="type-display-m">{t('entry.targets.title')}</h1>
        <p className="type-body text-muted-foreground">{t('entry.targets.text')}</p>
      </div>
      <Segmented<TargetsSource>
        label={t('food.targets.source')}
        value={source}
        onChange={onSource}
        options={[
          { value: 'personal', label: t('food.targets.source.personal') },
          { value: 'jim', label: t('food.targets.source.jim') },
        ]}
      />
      {source === 'jim' ? (
        <>
          <TargetsCard result={{ training: JIM_TOTALS.training, rest: JIM_TOTALS.rest }} />
          <p className="text-[13px] leading-[1.4] text-muted-foreground">{t('entry.targets.jimNote', { ...jimRange(weightUnit), unit: weightUnit })}</p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 items-end gap-2">
            <label htmlFor={yearId} className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
              {t('food.targets.birthYear')}
              <input
                id={yearId}
                inputMode="numeric"
                maxLength={4}
                placeholder={t('entry.targets.example', { value: String(year - DEFAULT_AGE) })}
                value={yearText}
                aria-invalid={yearError ? true : undefined}
                aria-describedby={yearError || yearText === '' ? yearErrorId : undefined}
                onChange={(event) => onYear(event.target.value.replace(/\D/g, ''))}
                onBlur={onYearBlur}
                className={cn(fieldClass, yearError && 'border-danger')}
              />
            </label>
            <label htmlFor={heightId} className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
              {t('entry.targets.height')}
              <input
                id={heightId}
                inputMode="numeric"
                maxLength={3}
                placeholder={t('entry.targets.example', { value: '175' })}
                value={heightText}
                onChange={(event) => {
                  const next = event.target.value.replace(/\D/g, '')
                  setHeightText(next)
                  const parsed = Number(next)
                  set({ heightCm: parsed >= 120 && parsed <= 230 ? parsed : null })
                }}
                className={fieldClass}
              />
            </label>
          </div>
          {yearError ? (
            <p id={yearErrorId} role="alert" className="-mt-2 type-caption text-danger">
              {t('entry.targets.yearError', { min: String(birthYearRange(year).min), max: String(birthYearRange(year).max) })}
            </p>
          ) : yearText === '' ? (
            <p id={yearErrorId} className="-mt-2 type-caption text-muted-foreground">
              {t('entry.targets.noYear', { age: DEFAULT_AGE })}
            </p>
          ) : null}
          <ActivityPicker
            columns={2}
            legend={<span className="text-[13px] text-muted-foreground">{t('entry.targets.activity')}</span>}
            value={targets.activity}
            onChange={(activity) => set({ activity })}
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted-foreground">{t('food.targets.goal')}</span>
            <Segmented
              label={t('food.targets.goal')}
              value={targets.goal ?? DEFAULT_GOAL}
              onChange={(goal) => set({ goal, ratePct: null })}
              options={GOAL_ORDER.map((value) => ({ value, label: t(`food.targets.goal.${value}`) }))}
            />
          </div>
          {result ? (
            <section aria-label={t('entry.targets.title')} className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-surface p-3.5 tabular-nums">
              {[
                { label: t('food.targets.trainingShort'), value: fmt.number(result.training.kcal), unit: 'kcal' },
                { label: t('food.targets.restShort'), value: fmt.number(result.rest.kcal), unit: 'kcal' },
                { label: t('food.protein'), value: fmt.unit(result.rest.proteinG, 'g'), unit: t('entry.targets.everyDay') },
              ].map((item, index) => (
                <span key={item.label} className={cn('flex flex-col gap-0.5', index > 0 && 'border-l border-border pl-2.5')}>
                  <span className="text-xs text-muted-foreground">{item.label}</span>
                  <span className="font-display text-[30px] leading-none font-extrabold">{item.value}</span>
                  <span className="text-xs text-muted-foreground">{item.unit}</span>
                </span>
              ))}
            </section>
          ) : null}
          <p className="text-[13px] leading-[1.4] text-muted-foreground">{t('entry.targets.note', { weight: shownWeight(weightKg, weightUnit), unit: weightUnit })}</p>
        </>
      )}
    </div>
  )
}
