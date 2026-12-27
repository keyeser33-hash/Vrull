import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { pageFoot } from '@/lib/page-foot'
import { formatWeight, fromKg, shownWeight, toKg, useWeightUnit } from '@/lib/weight-unit'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import type { Tone } from '@/body/model-math'
import { DeleteSheet } from '@/components/layout/delete-confirm'
import { BackHeader } from '@/components/layout/page'
import { DateRow } from '@/components/forms/date-row'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { type MeasureContext, measureContext } from '@/data/body'
import { deleteMeasurement, saveMeasurement, type MeasurementValues } from '@/data/progress'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { webglAvailable } from '@/lib/webgl'
import { undoNotice } from '@/lib/undo-notice'
import { useToday } from '@/lib/use-today'
import { type Jump, measureJumps } from '@/progress/measure-check'
import { isDayBefore, stepValue } from '@/progress/measure-form'
import { metricByKey, type MetricKey, type MetricParse, parseMetric } from '@/progress/metrics'
import { tapeEstimate } from '@/progress/tape'
import { oneDecimal, signedDecimal } from './body-format'

// Shto matjen (SPEC §8, V2-E1-14; bordi "Trupi · Shto matjen"). Data (sot, ose një ditë tjetër nga
// historia me ?data=), pesha e trupit me ±0,1 kg dhe katër perimetrat e bordit me ±0,1 cm; "Më
// shumë matje" hap të tjerat (qafa, shpatullat, vithet, parakrahu, pulpa, ana tjetër, % e yndyrës).
// Te një datë e re ruhen vetëm fushat që përdoruesi preku (±, shkrim ose "Njësoj", V199): vlerat e
// fundit dalin si referencë e zbehtë dhe ± nis prej tyre. Te një datë që ka matje, fushat mbajnë
// vlerat e saj, ndryshohen vetëm ato të prekurat dhe një fushë e zbrazur e fshin vlerën. Një vlerë
// shumë larg matjes së fundit pyet një herë para ruajtjes (`progress/measure-check.ts`). Krahu,
// parakrahu, kofsha dhe pulpa kryesore janë ana e djathtë; "ana tjetër" është e majta.

type FieldKey = Extract<Parameters<I18n['t']>[0], `measure.field.${string}`>

const MAIN: { key: MetricKey; label: FieldKey }[] = [
  { key: 'arm_right_cm', label: 'measure.field.arm' },
  { key: 'chest_cm', label: 'measure.field.chest' },
  { key: 'waist_cm', label: 'measure.field.waist' },
  { key: 'thigh_right_cm', label: 'measure.field.thigh' },
]
const MORE: { key: MetricKey; label: FieldKey }[] = [
  { key: 'neck_cm', label: 'measure.field.neck' },
  { key: 'shoulders_cm', label: 'measure.field.shoulders' },
  { key: 'hips_cm', label: 'measure.field.hips' },
  { key: 'forearm_right_cm', label: 'measure.field.forearm' },
  { key: 'calf_right_cm', label: 'measure.field.calf' },
  { key: 'arm_left_cm', label: 'measure.field.armOther' },
  { key: 'forearm_left_cm', label: 'measure.field.forearmOther' },
  { key: 'thigh_left_cm', label: 'measure.field.thighOther' },
  { key: 'calf_left_cm', label: 'measure.field.calfOther' },
  { key: 'body_fat_pct', label: 'measure.field.bodyFat' },
]
const ALL: MetricKey[] = ['weight_kg', ...MAIN.map((field) => field.key), ...MORE.map((field) => field.key)]
const STEP = 0.1
/** Sa kohë pas pyetjes prekjet numërohen ende si pjesë e asaj që e hapi. */
const DOUBLE_TAP_MS = 500
type Texts = Partial<Record<MetricKey, string>>
const THUMB: Tone = { token: '--muted-foreground', alpha: 0.45 }

const day = (date: string) => new Date(`${date}T12:00:00`)
const inputId = (key: MetricKey) => `measure-${key}`

export function MeasurePage() {
  const { t } = useI18n()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  // A u hap faqja drejt (nga rikujtuesi ose widget-i): ndërrimi i datës e ndryshon `location.key`, ndaj mbahet mend.
  const [direct] = useState(() => location.key === 'default')
  const today = useToday()
  const chosen = params.get('data')
  const date = chosen ?? today
  // Çfarë u shkrua te "sot" pa u ruajtur: forma rinis kur ndërrohet dita, dhe pas mesnatës ato vlera kalojnë te dita e re.
  // Një datë e zgjedhur mban vetëm të sajat.
  const [typed, setTyped] = useState<Texts>({})
  /** Vlerësimi me shirit i pranuar, që dallohet nga një numër i shkruar me dorë (V239); mbetet me fushat pas mesnatës. */
  const [accepted, setAccepted] = useState<string | null>(null)
  const context = useLocalQuery(() => measureContext(store, date), [date])
  // Pas ndryshimit të datës, konteksti i vjetër mbetet derisa të vijë i riu: forma pret atë të datës.
  if (!context || context.date !== date) return <h1 className="sr-only">{t('measure.title')}</h1>
  return (
    <MeasureForm
      key={date}
      date={date}
      today={today}
      direct={direct}
      context={context}
      typed={chosen ? undefined : typed}
      accepted={accepted}
      onAccept={setAccepted}
      onType={(key, value) => {
        if (!chosen) setTyped((current) => withText(current, key, value))
      }}
      onDate={(next) => {
        setTyped({})
        setAccepted(null)
        setParams((current) => (current.set('data', next), current), { replace: true })
      }}
    />
  )
}

/** `value` undefined: fusha kthehet e paprekur. */
function withText(texts: Texts, key: MetricKey, value: string | undefined): Texts {
  const { [key]: _old, ...rest } = texts
  return value === undefined ? rest : { ...rest, [key]: value }
}

interface MeasureFormProps {
  date: string
  today: string
  context: MeasureContext
  /** Faqja u hap drejt, pa asgjë para saj te historiku. */
  direct: boolean
  /** Fushat e prekura para se forma të rinisej, mbi vlerat e datës. */
  typed: Texts | undefined
  onType: (key: MetricKey, value: string | undefined) => void
  onDate: (date: string) => void
  accepted: string | null
  onAccept: (text: string) => void
}

function MeasureForm({ date, today, direct, context, typed, onType, onDate, accepted, onAccept }: MeasureFormProps) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const weightUnit = useWeightUnit()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { saved, previous } = context
  // Pesha e trupit shkruhet në njësinë e zgjedhur (V115) dhe ruhet në kg; perimetrat mbeten cm.
  const shown = (key: MetricKey, value: number) => (key === 'weight_kg' ? shownWeight(value, weightUnit) : value)
  const text = (key: MetricKey, value: number | null | undefined) => (typeof value === 'number' ? oneDecimal(i18n, shown(key, value)) : '')
  const parseKey = (key: MetricKey, input: string): MetricParse => {
    const metric = metricByKey(key)!
    if (key !== 'weight_kg' || weightUnit === 'kg') return parseMetric(metric, input)
    const trimmed = input.trim().replace(',', '.')
    if (trimmed === '') return { ok: true, value: null }
    // Pesha e pandryshuar mbetet siç ishte në kg (80,0 kg → 176,4 lb → përsëri 80,0), pa u zhvendosur nga rrumbullakimi.
    const original = [saved?.weight_kg, previous.weight_kg?.value].find((value): value is number => typeof value === 'number' && text('weight_kg', value) === input.trim())
    if (original !== undefined) return { ok: true, value: original }
    const kg = toKg(Number(trimmed), weightUnit)
    if (!/^\d+(\.\d+)?$/.test(trimmed) || kg < metric.min || kg > metric.max) return { ok: false, error: '' }
    return { ok: true, value: kg }
  }
  // Vetëm fushat e prekura; te një datë që ka matje, të tjerat tregojnë vlerat e saj.
  const [texts, setTexts] = useState<Texts>(() => ({ ...typed }))
  const [more, setMore] = useState(() => MORE.some((field) => typeof saved?.[field.key] === 'number' || typed?.[field.key] !== undefined))
  const [live, setLive] = useState<MetricKey | null>(null)
  const [errors, setErrors] = useState<Partial<Record<MetricKey, string>>>({})
  const [question, setQuestion] = useState<{ jumps: Jump[]; values: MeasurementValues } | null>(null)
  // Pyetja bëhet një herë për ato vlera: pas "Ndryshoje", e njëjta vlerë ruhet pa pyetur përsëri.
  const asked = useRef('')
  // Një prekje e dyfishtë mbi "Ruaj matjen" bie mbi butonat e pyetjes: ata nuk marrin prekje derisa pyetja të jetë parë.
  const askedAt = useRef(0)
  const answer = (action: () => void) => () => {
    if (performance.now() - askedAt.current >= DOUBLE_TAP_MS) action()
  }
  const [busy, setBusy] = useState(false)

  const shownText = (key: MetricKey) => texts[key] ?? (saved ? text(key, saved[key]) : '')
  const referenceText = (key: MetricKey) => text(key, previous[key]?.value)
  const valueOf = (key: MetricKey) => {
    const parsed = parseKey(key, shownText(key))
    return parsed.ok ? parsed.value : null
  }
  const change = (key: MetricKey, next: string | undefined) => {
    onType(key, next)
    setTexts((current) => withText(current, key, next))
    setLive(next === undefined ? null : key)
    setQuestion(null)
    setErrors((current) => {
      const { [key]: _field, ...rest } = current
      return rest
    })
  }
  const step = (key: MetricKey, direction: -1 | 1) => {
    if (key === 'weight_kg' && weightUnit === 'lb') {
      // Hapi 0,1 në lb: nga numri i shfaqur, jo nga kg.
      const metric = metricByKey(key)!
      const from = valueOf(key) ?? previous[key]?.value ?? null
      if (from === null) return
      const next = Math.round((fromKg(from, weightUnit) + direction * STEP) * 10) / 10
      const kg = Math.min(metric.max, Math.max(metric.min, toKg(next, weightUnit)))
      change(key, oneDecimal(i18n, shownWeight(kg, weightUnit)))
      return
    }
    const next = stepValue(metricByKey(key)!, valueOf(key), previous[key]?.value ?? null, direction)
    if (next !== null) change(key, oneDecimal(i18n, next))
  }
  /** "Njësoj": konfirmon vlerën e fundit; prekja e dytë e heq. Vetëm te një fushë pa vlerë të ruajtur. */
  const sameFor = (key: MetricKey): Same | null => {
    if (!previous[key] || typeof saved?.[key] === 'number') return null
    const pressed = texts[key] === referenceText(key)
    return { pressed, label: t('measure.sameFor', { name: labelOf(key) }), toggle: () => change(key, pressed ? undefined : referenceText(key)) }
  }
  const labelOf = (key: MetricKey) => (key === 'weight_kg' ? t('measure.weight') : t([...MAIN, ...MORE].find((field) => field.key === key)!.label))

  // Çfarë ruhet: fushat e prekura me tekst, dhe ato të zbrazura që kishin vlerë (fshihen).
  const touched = ALL.filter((key) => texts[key] !== undefined && (texts[key].trim() !== '' || typeof saved?.[key] === 'number'))
  const names = (keys: MetricKey[]) =>
    keys.map((key) => (key === 'weight_kg' ? t('measure.shortWeight') : labelOf(key).toLocaleLowerCase().replace(/, (.*)$/, ' ($1)'))).join(', ')
  const written = touched.filter((key) => shownText(key).trim() !== '')
  const deleted = touched.filter((key) => shownText(key).trim() === '')
  const summary = [written.length ? t('measure.saving', { names: names(written) }) : null, deleted.length ? t('measure.deleting', { names: names(deleted) }) : null]
    .filter(Boolean)
    .join(' · ')

  // Yndyra me shirit (V239): propozohet te fusha bosh, ose sërish kur pranimi i mëparshëm s'përputhet më me shiritin.
  // Një vlerë e ruajtur e barabartë me vlerësimin e perimetrave të ruajtur ka ardhur nga shiriti.
  const estimate = tapeEstimate(context.tape, { waist_cm: valueOf('waist_cm'), neck_cm: valueOf('neck_cm'), hips_cm: valueOf('hips_cm') }, previous)
  const estimateText = estimate ? oneDecimal(i18n, estimate.pct) : null
  const fatText = shownText('body_fat_pct').trim()
  const savedEstimate = saved && tapeEstimate(context.tape, saved, previous)
  const savedByTape = !!savedEstimate && fatText === text('body_fat_pct', saved.body_fat_pct) && fatText === oneDecimal(i18n, savedEstimate.pct)
  const offered = estimateText !== null && estimateText !== fatText && (fatText === '' || fatText === accepted || savedByTape)
  const tapeNote = (): ReactNode => {
    if (offered) {
      return (
        <div className="flex flex-col gap-1.5 pb-2.5">
          <p className="type-caption tabular-nums">{t('tape.propose', { pct: estimateText })}</p>
          {estimate!.older.map(({ key, date: from }) => (
            <p key={key} className="type-caption text-muted-foreground">
              {t(key === 'neck_cm' ? 'tape.olderNeck' : 'tape.olderHips', { date: fmt.date(day(from), { weekday: false }) })}
            </p>
          ))}
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              onAccept(estimateText!)
              change('body_fat_pct', estimateText)
            }}
          >
            {t('tape.use', { pct: estimateText })}
          </Button>
        </div>
      )
    }
    if (accepted !== null && fatText === accepted) return <p className="pb-2.5 type-caption text-muted-foreground">{t('tape.accepted')}</p>
    const { sex, heightCm } = context.tape
    return !estimate && fatText === '' && sex && heightCm !== null ? <p className="pb-2.5 type-caption text-muted-foreground">{t(sex === 'female' ? 'tape.hintFemale' : 'tape.hint')}</p> : null
  }

  async function write(values: MeasurementValues) {
    setBusy(true)
    await saveMeasurement(store, date, values)
    if (location.key === 'default') navigate('/progresi', { replace: true })
    else navigate(-1)
  }

  // Adresa e tanishme për fshirjen, që mbaron më vonë; null kur faqja është lënë.
  const here = useRef<string | null>(location.search)
  useLayoutEffect(() => {
    here.current = location.search
    return () => {
      here.current = null
    }
  }, [location])

  // "Fshi matjen" (V222): një pyetje, pastaj kthehesh nga erdhe me "Zhbëj". Çfarë u shkrua pa u ruajtur humbet.
  async function remove() {
    const undo = await deleteMeasurement(store, date)
    undoNotice.show(t('measure.deleteDone'), undo)
    // "Mbrapa" gjatë fshirjes e ka lënë tashmë fletën ose faqen.
    if (here.current === null) return
    // −2: hyrja e fletës dhe ajo e faqes.
    if (direct) navigate('/progresi', { replace: true })
    else navigate(new URLSearchParams(here.current).has('fshi') ? -2 : -1)
  }

  async function save() {
    const values: MeasurementValues = {}
    const problems: typeof errors = {}
    for (const key of touched) {
      const metric = metricByKey(key)!
      const parsed = parseKey(key, shownText(key))
      const isWeight = key === 'weight_kg'
      if (!parsed.ok) problems[key] = t('measure.range', { name: labelOf(key), min: shown(key, metric.min), max: shown(key, metric.max), unit: isWeight ? weightUnit : metric.unit })
      else values[key] = parsed.value
    }
    setErrors(problems)
    // Një gabim ose pyetje te "Më shumë" e mbyllur duhet të shihet.
    const hidden = (key: string) => MORE.some((field) => field.key === key)
    if (Object.keys(problems).length > 0) {
      if (Object.keys(problems).some(hidden)) setMore(true)
      return
    }
    const jumps = measureJumps(values, previous, date)
    const signature = JSON.stringify(jumps.map((jump) => [jump.key, jump.value]))
    if (jumps.length > 0 && asked.current !== signature) {
      asked.current = signature
      askedAt.current = performance.now()
      if (jumps.some((jump) => hidden(jump.key))) setMore(true)
      setQuestion({ jumps, values })
      return
    }
    await write(values)
  }

  /** "48,9 kg, 40,5 kg më pak se më 22 dhjetor." */
  const jumpText = ({ key, value, before }: Jump) => {
    const amount = (number: number) =>
      key === 'weight_kg' ? formatWeight(fmt, number, weightUnit, { minDigits: 1, maxDigits: 1 }) : `${oneDecimal(i18n, number)}\u00a0cm`
    const delta = Math.abs(shown(key, value) - shown(key, before.value))
    const params = {
      value: key === 'weight_kg' ? amount(value) : `${labelOf(key)} ${amount(value)}`,
      delta: key === 'weight_kg' ? `${oneDecimal(i18n, delta)}\u00a0${weightUnit}` : amount(delta),
      when: isDayBefore(before.date, date) ? t('measure.jumpYesterday') : t('measure.jumpOn', { date: fmt.date(day(before.date), { weekday: false }) }),
    }
    return value < before.value ? t('measure.jumpLess', params) : t('measure.jumpMore', params)
  }

  // Edhe një ditë me vetëm peshën e ka perimetrat e zbehtë.
  const fadedShown = MAIN.some((field) => typeof saved?.[field.key] !== 'number' && previous[field.key])
  const deltaLine = (key: MetricKey, unit: string): ReactNode => {
    const before = previous[key]
    if (!before) return t('measure.none')
    const last = t('measure.last', { date: fmt.date(day(before.date), { weekday: false }), value: oneDecimal(i18n, shown(key, before.value)) })
    const current = valueOf(key)
    if (current === null) return last
    const delta = Math.round((shown(key, current) - shown(key, before.value)) * 10) / 10
    return (
      <>
        {last} ·{' '}
        {delta === 0 ? (
          t('measure.unchanged')
        ) : (
          <span className="font-semibold text-data">
            {signedDecimal(i18n, delta)}
            {' '}
            {unit}
          </span>
        )}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-3.5">
      <BackHeader title={t('measure.title')} back={t('measure.back')} fallback="/progresi" />

      <MeasureDate date={date} today={today} onDate={onDate} />

      <WeightCard
        value={shownText('weight_kg')}
        placeholder={referenceText('weight_kg')}
        same={sameFor('weight_kg')}
        live={live === 'weight_kg'}
        error={errors.weight_kg}
        context={context}
        date={date}
        current={valueOf('weight_kg')}
        onChange={(next) => change('weight_kg', next)}
        onStep={(direction) => step('weight_kg', direction)}
      />

      <section aria-labelledby="measure-perimeters" className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="measure-perimeters" className="type-label text-muted-foreground">
            {t('measure.perimeters')}
          </h2>
          {fadedShown ? <span className="type-caption text-muted-foreground">{t('measure.faded')}</span> : null}
        </div>
        <div className={cn(surfaceClass, 'flex flex-col rounded-lg pr-2.5 pl-3.5')}>
          {MAIN.map((field) => (
            <MetricRow
              key={field.key}
              label={t(field.label)}
              unit={metricByKey(field.key)!.unit}
              id={inputId(field.key)}
              value={shownText(field.key)}
              placeholder={referenceText(field.key)}
              same={sameFor(field.key)}
              live={live === field.key}
              error={errors[field.key]}
              detail={deltaLine(field.key, 'cm')}
              onChange={(next) => change(field.key, next)}
              onStep={(direction) => step(field.key, direction)}
            />
          ))}
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-[60px] items-center justify-between gap-2.5 py-2 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
          >
            <span className="flex flex-col gap-0.5">
              <span className="type-body-strong">{t('measure.more')}</span>
              <span className="type-caption text-muted-foreground">{!more && offered ? t('tape.moreHint', { pct: estimateText }) : t('measure.moreText')}</span>
            </span>
            <Icon name="poshte" size={20} className={cn('shrink-0 text-muted-foreground transition-transform', more && 'rotate-180')} />
          </button>
          {more
            ? MORE.map((field) => {
                const metric = metricByKey(field.key)!
                const row = (
                  <MetricRow
                    key={field.key}
                    label={t(field.label)}
                    unit={metric.unit}
                    id={inputId(field.key)}
                    value={shownText(field.key)}
                    placeholder={referenceText(field.key)}
                    same={sameFor(field.key)}
                    live={live === field.key}
                    error={errors[field.key]}
                    detail={deltaLine(field.key, metric.unit)}
                    onChange={(next) => change(field.key, next)}
                    onStep={(direction) => step(field.key, direction)}
                    top
                  />
                )
                return field.key === 'body_fat_pct' ? (
                  <div key={field.key} className="flex flex-col">
                    {row}
                    {tapeNote()}
                  </div>
                ) : (
                  row
                )
              })
            : null}
        </div>
      </section>

      <section aria-labelledby="measure-how" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg px-3.5 py-3')}>
        <h2 id="measure-how" className="type-label text-muted-foreground">
          {t('measure.how')}
        </h2>
        <ul className="flex flex-col gap-1 type-caption">
          {(['measure.how1', 'measure.how2', 'measure.how3'] as const).map((key) => (
            <li key={key} className="flex gap-2">
              <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-muted-foreground" />
              {t(key)}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex items-center gap-3">
        <ModelThumb />
        <span className="flex flex-col gap-0.5">
          <span className="type-body font-semibold">{t('measure.model')}</span>
          <span className="type-caption text-muted-foreground">{t('measure.modelText')}</span>
        </span>
      </div>

      {saved ? (
        <Button variant="ghost" size="lg" className="mb-2 w-full text-danger" onClick={() => setParams((current) => (current.set('fshi', '1'), current))}>
          {t('measure.delete')}
        </Button>
      ) : null}
      {saved && params.get('fshi') === '1' ? (
        <DeleteSheet
          title={t('measure.delete')}
          lines={[t('measure.deleteText', { date: fmt.date(day(date), { weekday: false }) })]}
          confirm={t('measure.deleteYes')}
          onConfirm={remove}
          onClose={() => (location.key === 'default' ? setParams((current) => (current.delete('fshi'), current), { replace: true }) : navigate(-1))}
        />
      ) : null}

      <div ref={pageFoot} className="sticky bottom-0 -mx-4 -mb-[calc(var(--safe-bottom)+24px)] flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">
        {question ? (
          <>
            <p role="alert" className="type-body tabular-nums">
              {[...question.jumps.map(jumpText), t('measure.jumpAsk')].join(' ')}
            </p>
            {/* "Ndryshoje" rri aty ku ishte "Ruaj matjen": një prekje e dyfishtë nuk e konfirmon vlerën. */}
            <Button variant="primary" size="xl" disabled={busy} onClick={answer(() => void write(question.values))}>
              {t('measure.jumpYes')}
            </Button>
            <Button
              variant="outline"
              size="xl"
              disabled={busy}
              onClick={answer(() => {
                const key = question.jumps[0].key
                setQuestion(null)
                document.getElementById(inputId(key))?.focus()
              })}
            >
              {t('measure.jumpEdit')}
            </Button>
          </>
        ) : (
          <>
            <p aria-live="polite" className="text-center type-caption text-muted-foreground">
              {summary || t(saved ? 'measure.nothingChanged' : 'measure.atLeastOne')}
            </p>
            <Button variant="primary" size="xl" disabled={busy || touched.length === 0} onClick={() => void save()}>
              {t('measure.save')}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

interface Same {
  pressed: boolean
  label: string
  toggle: () => void
}

/** "Njësoj" pranë referencës (V199): konfirmon vlerën e fundit për këtë datë. */
function SameButton({ pressed, label, toggle }: Same) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={toggle}
      className={cn(
        'h-touch min-w-touch shrink-0 rounded-md border px-3 type-body font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
        pressed ? 'border-foreground bg-foreground text-background' : 'border-surface-border bg-surface-2 text-foreground',
      )}
    >
      {t('measure.same')}
    </button>
  )
}

/** Data e matjes, deri sot. */
function MeasureDate({ date, today, onDate }: { date: string; today: string; onDate: (date: string) => void }) {
  const { t, fmt } = useI18n()
  const shown = `${fmt.weekday(day(date))} ${fmt.date(day(date), { weekday: false, year: true })}`
  return <DateRow label={t('measure.date')} shown={date === today ? t('measure.today', { date: shown }) : shown} date={date} max={today} onDate={onDate} className={surfaceClass} />
}

const weightClass = 'font-display text-[72px] leading-none font-extrabold tracking-[-0.02em] tabular-nums'

function WeightCard({
  value,
  placeholder,
  same,
  live,
  error,
  context,
  date,
  current,
  onChange,
  onStep,
}: {
  value: string
  placeholder: string
  same: Same | null
  live: boolean
  error?: string
  context: MeasureContext
  date: string
  current: number | null
  onChange: (value: string) => void
  onStep: (direction: -1 | 1) => void
}) {
  const i18n = useI18n()
  const weightUnit = useWeightUnit()
  const { t, fmt } = i18n
  const id = inputId('weight_kg')
  const helpId = useId()
  const errorId = useId()
  const controls = useRef<HTMLDivElement>(null)
  const needed = useRef<HTMLSpanElement>(null)
  // `height` 0: fusha mban 72 px.
  const [{ stacked, height }, setFit] = useState({ stacked: false, height: 0 })
  useLayoutEffect(() => {
    const grid = controls.current
    const number = needed.current
    if (!grid || !number) return
    // Dy butonat 64 px dhe dy hapësirat 8 px.
    // Lartësia lexohet nga numri: `px` dhe `em` nuk e ndjekin zmadhimin e shkronjave.
    const measure = () => setFit({ stacked: grid.clientWidth > 0 && number.offsetWidth > grid.clientWidth - 144, height: number.offsetHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Edhe kur fonti mbërrin pas vizatimit të parë.
    const observer = new ResizeObserver(measure)
    observer.observe(number)
    return () => observer.disconnect()
  }, [value, placeholder])
  const before = context.previous.weight_kg
  const yesterday = before ? isDayBefore(before.date, date) : false
  const when = before ? fmt.date(day(before.date), { weekday: false }) : ''
  const kg = (number: number) => formatWeight(fmt, number, weightUnit, { minDigits: 1, maxDigits: 1 })
  const comparison = (() => {
    if (!before || current === null) return null
    const delta = Math.round((shownWeight(current, weightUnit) - shownWeight(before.value, weightUnit)) * 10) / 10
    if (delta === 0) return yesterday ? t('measure.sameYesterday') : t('measure.sameOn', { date: when })
    const signed = `${signedDecimal(i18n, delta)} ${weightUnit}`
    return yesterday ? t('measure.diffYesterday', { delta: signed }) : t('measure.diffOn', { delta: signed, date: when })
  })()
  const help = before
    ? [comparison, context.average !== null ? t('measure.average', { value: kg(context.average) }) : null].filter(Boolean).join(' · ')
    : t('measure.noWeight')
  return (
    <section className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-xl px-3.5 pt-3.5 pb-3')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="type-title">
          {t('measure.weight')}
        </label>
        {before ? (
          <span className="ml-auto flex items-center gap-2">
            <span className="type-caption text-muted-foreground tabular-nums">
              {t('measure.previous', { when: yesterday ? t('measure.yesterday') : when, value: kg(before.value) })}
            </span>
            {same ? <SameButton {...same} /> : null}
          </span>
        ) : null}
      </div>
      {/* Kur numri s'nxë mes butonave (shkronja të mëdha, V225b), rri mbi ta. */}
      <div ref={controls} data-stacked={stacked || undefined} className={cn('grid items-center gap-2', stacked ? 'grid-cols-2' : 'grid-cols-[64px_minmax(0,1fr)_64px]')}>
        <StepButton label={t('ui.stepper.lowerWeight', { step: STEP, unit: weightUnit })} onClick={() => onStep(-1)} large>
          −{fmt.number(STEP)}
        </StepButton>
        <div className={cn('flex min-w-0 flex-col items-center', stacked && 'order-first col-span-2')}>
          <span ref={needed} aria-hidden className={cn(weightClass, 'invisible absolute whitespace-nowrap')}>
            {value || placeholder}
          </span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            value={value}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${helpId} ${errorId}` : helpId}
            style={{ height: Math.max(72, height) }}
            onChange={(event) => onChange(event.currentTarget.value)}
            className={cn(
              weightClass,
              'w-full rounded-sm bg-transparent text-center outline-none focus-visible:outline-2 focus-visible:outline-foreground',
              live ? 'text-ember-text' : 'text-foreground',
            )}
          />
          <span aria-hidden className="type-body text-muted-foreground">
            {weightUnit}
          </span>
        </div>
        <StepButton label={t('ui.stepper.raiseWeight', { step: STEP, unit: weightUnit })} onClick={() => onStep(1)} large>
          +{fmt.number(STEP)}
        </StepButton>
      </div>
      <span id={helpId} className="text-center type-caption text-muted-foreground tabular-nums">
        {help}
      </span>
      {error ? (
        <p id={errorId} role="alert" className="text-center type-caption text-danger">
          {error}
        </p>
      ) : null}
    </section>
  )
}

function MetricRow({
  id,
  label,
  unit,
  value,
  placeholder,
  same,
  live,
  error,
  detail,
  onChange,
  onStep,
  top,
}: {
  id: string
  label: string
  unit: string
  value: string
  placeholder: string
  same: Same | null
  live: boolean
  error?: string
  detail: ReactNode
  onChange: (value: string) => void
  onStep: (direction: -1 | 1) => void
  /** Rreshtat e "Më shumë" kanë ndarësin sipër (pas butonit që i hap). */
  top?: boolean
}) {
  const { t, fmt } = useI18n()
  const detailId = useId()
  const errorId = useId()
  const step = fmt.number(STEP)
  return (
    <div className={cn('flex flex-col justify-center gap-1 py-2.5', top ? 'border-t border-border' : 'border-b border-border')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="min-w-0 type-body-strong">
          {label}
        </label>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <StepButton label={t('measure.stepDown', { name: label, step, unit })} onClick={() => onStep(-1)}>
            −
          </StepButton>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            value={value}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${detailId} ${errorId}` : detailId}
            onChange={(event) => onChange(event.currentTarget.value)}
            className={cn(
              // Fusha merr gjerësinë e numrit kur telefoni i zmadhon shkronjat; "105,0" nuk pritet (V225b).
              'h-auto min-h-11 w-[76px] min-w-[76px] px-1.5 supports-[field-sizing:content]:w-auto supports-[field-sizing:content]:[field-sizing:content] rounded-sm border border-border bg-background text-center font-display text-[26px] font-extrabold tabular-nums outline-none focus-visible:border-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground',
              live ? 'text-ember-text' : 'text-foreground',
            )}
          />
          <StepButton label={t('measure.stepUp', { name: label, step, unit })} onClick={() => onStep(1)}>
            +
          </StepButton>
        </span>
      </div>
      {/* Referenca nën fushë; "Njësoj" mbetet edhe pas shkrimit, që rreshti të mos lëvizë nën gisht. */}
      <div className="flex items-center justify-between gap-2">
        <span id={detailId} className="min-w-0 text-[13px] leading-[1.35] text-muted-foreground tabular-nums">
          {detail}
        </span>
        {same ? <SameButton {...same} /> : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="type-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function StepButton({ label, onClick, large, children }: { label: string; onClick: () => void; large?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-sm bg-surface-2 font-display font-bold text-foreground tabular-nums outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground transition-transform duration-100 ease-out motion-safe:active:scale-[0.97]',
        large ? 'h-14 rounded-md border border-surface-border text-xl' : 'size-11 text-[22px]',
      )}
    >
      {children}
    </button>
  )
}

/** Trupi 3D i prerë te shpatullat, gri, si pamje e vogël pranë tekstit; pa WebGL nuk shfaqet. */
function ModelThumb() {
  const host = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [three] = useState(webglAvailable)
  useEffect(() => {
    const element = host.current
    if (!three || !element) return
    let cancelled = false
    let made: string | null = null
    void import('@/components/body/body-still')
      .then(({ renderBodyStills }) => renderBodyStills(element, [{ paint: () => THUMB }], { width: 148, height: 165 }))
      .then(([still]) => {
        made = still.url
        if (cancelled) URL.revokeObjectURL(still.url)
        else setUrl(still.url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [three])
  if (!three) return null
  return (
    <span ref={host} aria-hidden className={cn(surfaceClass, 'relative h-[72px] w-14 shrink-0 overflow-hidden rounded-md')}>
      {url ? <img src={url} alt="" width={148} height={165} className="absolute -top-0.5 -left-[46px] max-w-none" /> : null}
    </span>
  )
}
