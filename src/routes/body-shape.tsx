import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { Link } from 'react-router'
import { baselineKind, SHAPE_MEASURES, type ShapeChange, type ShapeComparison, type ShapeScales } from '@/body/body-shape'
import type { Tone } from '@/body/model-math'
import { BodyFigure } from '@/components/body/body-figure'
import type { Still } from '@/components/body/body-still'
import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { shapeView } from '@/data/body'
import type { I18n } from '@/i18n'
import { programBlockName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { webglAvailable } from '@/lib/webgl'
import { oneDecimal, signedDecimal } from './body-format'
import { BodyFatSection } from './body-fat'

// Trupi sipas matjeve (V12, V2-E1-14; bordi "Trupi sipas matjeve"). Dy pamje të modelit 3D, Java 0
// dhe sot, ku muskujt e çdo zone ndjekin raportin e perimetrit (body/body-shape.ts); në mes, ndryshimi
// në cm me vijat te zona. Poshtë, perimetrat nga baza te matja e fundit dhe "Shto matjen e sotme".
// Pamjet renderohen një herë si imazhe (body-still.ts), pa një kontekst WebGL për secilën.

const IMAGE = { width: 118, height: 300 }
/** Muskujt gri, që pamjet të lexohen si formë, pa ngjyrat e volumit ose të rikuperimit. */
const NEUTRAL: Tone = { token: '--muted-foreground', alpha: 0.45 }
/** Etiketa me një rresht (`min-h-[22px]`) dhe hapi më i vogël mes dy qendrave. */
const LABEL_HEIGHT = 22
const LABEL_GAP = 24

type MeasureKey = Extract<Parameters<I18n['t']>[0], `bodyModel.measure.${string}`>
const measureName = ({ t }: I18n, id: string) => t(`bodyModel.measure.${id}` as MeasureKey)
/** Mesatarja e dy anëve e thotë te emri ("Krahët, mesatarja", V221d); te figura mjafton shumësi. */
const pairName = ({ t }: I18n, change: ShapeChange) => (change.keys.length > 1 ? t(`bodyModel.pair.${change.id}` as PairKey) : null)
type PairKey = Extract<Parameters<I18n['t']>[0], `bodyModel.pair.${string}`>
type WhereKey = Extract<Parameters<I18n['t']>[0], `bodyModel.shape.where.${string}`>
/** Katër perimetrat e matjes së parë, me radhën e formës "Shto matjen". */
const FIRST_MEASURES = ['arm', 'chest', 'waist', 'thigh'] as const
const BodyModel = lazy(() => import('@/components/body/body-model'))
const dayText = ({ fmt }: I18n, date: string) => fmt.date(new Date(`${date}T12:00:00`), { weekday: false })

export function BodyShapePage() {
  const i18n = useI18n()
  const { t } = i18n
  const view = useLocalQuery(() => shapeView(store), [])
  const [three] = useState(webglAvailable)
  const header = <BackHeader title={t('bodyModel.shape.title')} subtitle={t('bodyModel.shape.intro')} back={t('bodyModel.layers.back')} fallback="/progresi/trupi" />
  const add = (
    <Link to="/progresi/matja" className={cn(buttonVariants({ variant: 'primary', size: 'xl' }), 'w-full')}>
      {t('bodyModel.shape.add')}
    </Link>
  )
  if (!view) {
    return (
      <div className="flex flex-col gap-2.5">
        {header}
        <div aria-hidden className="h-[360px] rounded-xl bg-surface" />
      </div>
    )
  }
  const { comparison } = view
  if (!comparison) {
    return (
      <div className="flex flex-col gap-3.5">
        {header}
        <BaseModel weightKg={view.weightKg} measured={view.hasCircumference} three={three} />
        <section aria-labelledby="shape-first" className="flex flex-col">
          <h2 id="shape-first" className="mb-0.5 type-label text-muted-foreground">
            {t('bodyModel.shape.firstTitle', { count: FIRST_MEASURES.length })}
          </h2>
          <ul className="flex flex-col">
            {FIRST_MEASURES.map((id) => (
              <li key={id} className="flex min-h-[50px] flex-col justify-center border-b border-border py-1">
                <span className="type-body-strong">{measureName(i18n, id)}</span>
                <span className="type-caption text-muted-foreground">{t(`bodyModel.shape.where.${id}` as WhereKey)}</span>
              </li>
            ))}
          </ul>
        </section>
        <p className="type-caption text-muted-foreground">{t('bodyModel.shape.empty')}</p>
        <BodyFatSection view={view.bodyFat} />
        {add}
      </div>
    )
  }
  const label = baselineKind(comparison.from, view.start) === 'start' && view.startLabel ? programBlockName(t, view.startLabel, view.startTemplate) : t('bodyModel.shape.first')
  const from = dayText(i18n, comparison.from)
  const to = dayText(i18n, comparison.to)

  return (
    <div className="flex flex-col gap-2.5">
      {header}

      <section aria-label={t('bodyModel.shape.compare', { from: label })} className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-xl p-3')}>
        <div aria-hidden className="grid grid-cols-[minmax(0,118px)_minmax(0,1fr)_minmax(0,118px)] items-center text-center">
          <span className="font-display text-xl font-bold text-muted-foreground">{label}</span>
          <span className="text-xs text-muted-foreground">{t('bodyModel.shape.change')}</span>
          <span className="font-display text-xl font-extrabold">{t('bodyModel.shape.today')}</span>
        </div>
        {three ? <ShapeStage comparison={comparison} scales={view.scales} fromAlt={t('bodyModel.shape.fromAlt', { label, date: from })} /> : null}
        <p className="text-center type-caption text-muted-foreground">{t('bodyModel.shape.note', { label, from, to })}</p>
      </section>

      <section aria-labelledby="shape-list" className="flex flex-col">
        <h2 id="shape-list" className="mb-0.5 type-label text-muted-foreground">
          {t('bodyModel.shape.list', { from, to })}
        </h2>
        <ul className="flex flex-col">
          {comparison.changes.map((change) => (
            <li key={change.id}>
              <Link
                to={`/progresi/${change.keys[0]}`}
                className="flex min-h-[50px] items-center justify-between gap-2.5 border-b border-border py-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="type-body-strong">{pairName(i18n, change) ? t('bodyModel.mean', { name: pairName(i18n, change)! }) : measureName(i18n, change.id)}</span>
                  <span className="type-caption text-muted-foreground tabular-nums">
                    {t('bodyModel.shape.values', { from: oneDecimal(i18n, change.from.value), to: i18n.fmt.unit(change.to.value, 'cm', { minDigits: 1, maxDigits: 1 }) })}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-display text-[22px] font-bold text-data tabular-nums">{`${signedDecimal(i18n, change.delta)} cm`}</span>
                  <Icon name="hap" size={18} className="text-muted-foreground" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <BodyFatSection view={view.bodyFat} />

      <Group>
        <LinkRow to="/progresi/trupi/koha" label={t('bodytime.title')} detail={t('bodytime.open')} />
      </Group>

      {add}
    </div>
  )
}

/** Gjendja bosh: modeli bazë (muskujt gri, pa ngjyra) me peshën, në kartë, dhe nën të sa matje ka. */
function BaseModel({ weightKg, measured, three }: { weightKg: number | null; measured: boolean; three: boolean }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const label = t('bodyModel.shape.baseAlt')
  return (
    <section aria-label={label} className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
      <div className="relative h-[300px]">
        {three ? (
          <Suspense fallback={null}>
            <BodyModel className="h-full" paint={() => NEUTRAL} onPick={() => {}} label={label} />
          </Suspense>
        ) : (
          <BodyFigure primary={[]} scale={2} className="h-full justify-center" label={label} paint={() => null} />
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 border-t border-border px-3.5 py-2.5">
        <span className="type-body-strong tabular-nums">
          {weightKg === null ? t('bodyModel.shape.baseNoWeight') : t('bodyModel.shape.base', { weight: formatWeight(fmt, weightKg, weightUnit, { minDigits: 1, maxDigits: 1 }) })}
        </span>
        <span className="type-caption text-muted-foreground">{measured ? t('bodyModel.shape.oneCm') : t('bodyModel.shape.noCm')}</span>
      </div>
    </section>
  )
}

/**
 * Dy pamjet me etiketat në mes. Pikat e zonave vijnë nga vetë renderimi (body-still.ts), ndaj vijat
 * bien te muskujt edhe kur forma ndryshon; etiketat afër njëra-tjetrës shtyhen poshtë.
 */
function ShapeStage({ comparison, scales, fromAlt }: { comparison: ShapeComparison; scales: ShapeScales; fromAlt: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const stage = useRef<HTMLDivElement>(null)
  const [stills, setStills] = useState<Still[] | null>(null)
  const [width, setWidth] = useState(332)
  const scaleKey = JSON.stringify(scales)

  useEffect(() => {
    const element = stage.current
    if (!element) return
    setWidth(element.clientWidth || 332)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(element.clientWidth || 332))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = stage.current
    if (!element) return
    let cancelled = false
    let made: Still[] = []
    const shape = JSON.parse(scaleKey) as ShapeScales
    void import('@/components/body/body-still')
      .then(({ renderBodyStills }) => renderBodyStills(element, [{ paint: () => NEUTRAL }, { paint: () => NEUTRAL, shape }], IMAGE))
      .then((result) => {
        made = result
        if (cancelled) result.forEach((still) => URL.revokeObjectURL(still.url))
        else setStills(result)
      })
      // Pa model (p.sh. WebView-i pa kontekst WebGL): mbeten numrat dhe lista.
      .catch(() => {})
    return () => {
      cancelled = true
      made.forEach((still) => URL.revokeObjectURL(still.url))
    }
  }, [scaleKey])

  const rightX = width - IMAGE.width
  // Me ekran të ngushtë ose shkronja të mëdha etiketa thyhet në dy rreshta (V225b): hapësira ndjek lartësinë e secilës.
  const [heights, setHeights] = useState<Record<string, number>>({})
  const { labels, height } = placeLabels(stills ? comparison.changes : [], stills ?? [], rightX, heights)
  // Lartësia e etiketës ndryshon edhe pa ndryshuar asgjë te React-i (shkronja që ngarkohen vonë, madhësia e
  // shkronjave të telefonit), ndaj matet sa herë ndryshon vetë etiketa, përndryshe mbivendosen.
  useLayoutEffect(() => {
    const spans = [...(stage.current?.querySelectorAll<HTMLElement>('[data-shape-label]') ?? [])]
    const measure = () => {
      const next = Object.fromEntries(spans.map((span) => [span.dataset.shapeLabel!, span.offsetHeight]))
      setHeights((current) => (spans.some((span) => current[span.dataset.shapeLabel!] !== span.offsetHeight) ? next : current))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    spans.forEach((span) => observer.observe(span))
    return () => observer.disconnect()
  }, [stills, width, i18n.lang])

  return (
    <div ref={stage} className="relative w-full" style={{ height }}>
      {stills ? (
        <>
          <img src={stills[0].url} alt={fromAlt} width={IMAGE.width} height={IMAGE.height} className="absolute top-0 left-0 opacity-60" />
          <img src={stills[1].url} alt={t('bodyModel.shape.todayAlt')} width={IMAGE.width} height={IMAGE.height} className="absolute top-0 right-0" />
          <svg aria-hidden width={width} height={height} className="absolute inset-0 text-muted-foreground">
            {labels.map((item) => (
              <g key={item.change.id}>
                <path
                  d={`M${item.left[0]} ${item.left[1]}L${IMAGE.width} ${item.y}M${rightX} ${item.y}L${item.right[0]} ${item.right[1]}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <circle cx={item.left[0]} cy={item.left[1]} r={3} className="fill-foreground" />
                <circle cx={item.right[0]} cy={item.right[1]} r={3} className="fill-foreground" />
              </g>
            ))}
          </svg>
          {labels.map((item) => (
            <span
              key={item.change.id}
              aria-hidden
              data-shape-label={item.change.id}
              className="absolute flex min-h-[22px] -translate-y-1/2 flex-wrap content-center items-center justify-center gap-x-1 leading-tight"
              // 6 px mbi secilën pamje: aty figura ka vetëm sfond.
              style={{ left: IMAGE.width - 6, right: IMAGE.width - 6, top: item.y }}
            >
              <span className="min-w-0 text-center text-[13px] wrap-anywhere text-muted-foreground">{pairName(i18n, item.change) ?? measureName(i18n, item.change.id)}</span>
              <span className="font-display text-[17px] font-bold text-data tabular-nums">{signedDecimal(i18n, item.change.delta)}</span>
            </span>
          ))}
        </>
      ) : null}
    </div>
  )
}

/**
 * Pikat e çdo zone te të dy pamjet (ana nga mesi) dhe lartësia e etiketës, pa mbivendosje: një kalim poshtë
 * i shtyn të ngjeshurat, një kalim lart i ngre kur fundi mbushet. `height` rritet kur etiketat s'nxënë te figura.
 */
function placeLabels(changes: ShapeChange[], stills: Still[], rightX: number, heights: Record<string, number>) {
  const labels = changes.flatMap((change) => {
    const anchor = SHAPE_MEASURES.find((measure) => measure.id === change.id)!.anchor
    const left = stills[0].points[change.id]
    const right = stills[1].points[change.id]
    if (!left || !right) return []
    // Te pamja majtas, ana më afër mesit është ajo djathtas; te pamja djathtas, ajo majtas.
    const a = anchor === 'mid' ? left.mid : (left.sides.at(-1) ?? left.mid)
    const b = anchor === 'mid' ? right.mid : (right.sides[0] ?? right.mid)
    const tall = Math.max(LABEL_HEIGHT, heights[change.id] ?? 0)
    return [{ change, tall, left: a, right: [b[0] + rightX, b[1]] as [number, number], y: (a[1] + b[1]) / 2 }]
  })
  labels.sort((a, b) => a.y - b.y)
  const step = (a: { tall: number }, b: { tall: number }) => Math.max(LABEL_GAP, (a.tall + b.tall) / 2 + 2)
  labels.forEach((label, index) => {
    const previous = labels[index - 1]
    label.y = Math.max(label.y, previous ? previous.y + step(previous, label) : label.tall / 2)
  })
  const needed = labels.reduce((sum, label, index) => sum + (index ? step(labels[index - 1], label) : label.tall / 2), 0) + (labels.at(-1)?.tall ?? 0) / 2
  const height = Math.max(IMAGE.height, needed)
  for (let index = labels.length - 1; index >= 0; index--) {
    const next = labels[index + 1]
    labels[index].y = Math.min(labels[index].y, next ? next.y - step(labels[index], next) : height - labels[index].tall / 2)
  }
  return { labels, height }
}
