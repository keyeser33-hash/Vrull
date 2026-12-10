import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Ring } from '@/components/ui/ring'
import { RollingNumber } from '@/components/ui/rolling-number'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import type { TodayView } from '@/data/today'
import { addWater, undoWater, waterDay } from '@/data/water'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { GLASS_ML } from '@/nutrition/water'
import { SHEET, useOpenSheet } from './sheet-params'
import { useTodayWeather } from './use-today-weather'

// Matësit e drejtpërdrejtë te Sot (V57, SPEC §0.3f; bordi "Sot", drejtimi A): kaloritë (çfarë mbetet), proteina (gramë)
// dhe uji (litra), secila me unazën e vet. Kaloritë dhe proteina hapin Ushqimin. Uji: një prekje shton 250 ml
// me njoftimin "U shtua 250 ml · Zhbëj"; shtypja e gjatë hap 250, 330, 500 ml dhe "Sasi tjetër".

const UNDO_MS = 6000
const LONG_PRESS_MS = 450
const MOVE_SLOP = 10
const WATER_SIZES = [250, 330, 500] as const
const MIN_ML = 50
const MAX_ML = 2000

// Drejtimi A "Qartësi" (05.12.2026): të tria në një kartë, secila me unazën e vet kundrejt objektivit, numrin në mes,
// emrin dhe objektivin poshtë. Kaloritë mbeten "çfarë mbetet"; unaza tregon sa u ha.
const meterClass =
  'flex min-w-0 flex-col items-center gap-0.5 rounded-lg px-1 text-center text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'
const numberClass = 'font-display text-[19px] leading-none font-extrabold whitespace-nowrap tabular-nums'
const unitClass = 'font-text text-xs leading-none font-normal text-muted-foreground'
const nameClass = 'mt-1.5 text-sm leading-[1.2] font-semibold'
const noteClass = 'text-xs leading-[1.2] whitespace-nowrap text-muted-foreground tabular-nums'

export function TodayMeters({ view }: { view: TodayView }) {
  const { t, fmt } = useI18n()
  const { kcal, targetKcal, proteinG, targetProteinG } = view.food
  const left = targetKcal === null ? kcal : targetKcal - kcal
  return (
    <section aria-label={t('sot.meters.label')} className={cn(surfaceClass, 'grid grid-cols-3 gap-1 rounded-xl px-1 py-2')}>
      <Link
        to="/ushqimi"
        aria-label={targetKcal === null ? t('sot.cal.spokenNoTarget', { eaten: fmt.number(kcal) }) : t('sot.cal.spoken', { eaten: fmt.number(kcal), target: fmt.number(targetKcal) })}
        className={meterClass}
      >
        <Ring ratio={targetKcal ? kcal / targetKcal : 0} size={54} stroke={5}>
          <span className={numberClass}>
            <RollingNumber value={Math.abs(left)} />
          </span>
        </Ring>
        <span className={nameClass}>{t('sot.cal.title')}</span>
        <span className={noteClass}>{targetKcal === null ? t('sot.cal.noTarget') : left >= 0 ? t('sot.cal.left') : t('sot.cal.over')}</span>
      </Link>
      <Link
        to="/ushqimi"
        aria-label={targetProteinG === null ? t('sot.protein.spokenNoTarget', { protein: fmt.number(proteinG) }) : t('sot.protein.spoken', { protein: fmt.number(proteinG), target: fmt.number(targetProteinG) })}
        className={meterClass}
      >
        <Ring ratio={targetProteinG ? proteinG / targetProteinG : 0} size={54} stroke={5}>
          <span className={numberClass}>
            <RollingNumber value={proteinG} />
          </span>
          <span className={unitClass}>g</span>
        </Ring>
        <span className={nameClass}>{t('sot.protein.title')}</span>
        <span className={noteClass}>{targetProteinG === null ? t('sot.protein.ofNoTarget') : t('sot.meters.of', { target: fmt.unit(targetProteinG, 'g') })}</span>
      </Link>
      <WaterTile date={view.date} />
    </section>
  )
}

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Gota e ujit brenda unazës (V141, vala 2 e animacioneve): uji ngrihet deri te pjesa e objektivit (320 ms
 * ease-out) dhe vala sipër tij lëviz një herë, 600 ms, kur shton ujë; jo kur zhbën. Me lëvizje të
 * reduktuar niveli ndryshon pa lëvizje dhe vala rri. Ngjyra `data` në 25%, që numri të lexohet mbi të.
 */
function WaterGlass({ ratio, ml }: { ratio: number; ml: number }) {
  const wave = useRef<HTMLSpanElement>(null)
  const last = useRef(ml)
  useEffect(() => {
    const grew = ml > last.current
    last.current = ml
    const element = wave.current
    if (!grew || !element || typeof element.animate !== 'function' || reducedMotion()) return
    element.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], { duration: 600, easing: 'ease-out' })
  }, [ml])
  const shown = Math.max(0, Math.min(Number.isFinite(ratio) ? ratio : 0, 1))
  return (
    <span data-water-level className="absolute inset-x-0 bottom-0 bg-data/25 transition-[height] duration-320 ease-out motion-reduce:transition-none" style={{ height: `${shown * 100}%` }}>
      {shown > 0 ? (
        <span ref={wave} data-water-wave className="absolute bottom-full left-0 flex h-1 w-[200%]">
          <svg viewBox="0 0 88 4" preserveAspectRatio="none" className="size-full fill-data/25">
            <path d="M0 4V2Q5.5 0 11 2T22 2T33 2T44 2T55 2T66 2T77 2T88 2V4Z" />
          </svg>
        </span>
      ) : null}
    </span>
  )
}

const litres = (fmt: { number: (value: number, options?: { minDigits?: number; maxDigits?: number }) => string }, ml: number) => fmt.number(ml / 1000, { minDigits: 1, maxDigits: 2 })

/** Një shtim ose zhbërje që leximi i bazës nuk e ka sjellë ende: nga `base` te `base + ml`. */
interface PendingWater {
  base: number
  ml: number
}

/** Leximi ende pa shtimin: totali është mes bazës dhe totalit të pritur (pa e arritur). */
function waiting(total: number, pending: PendingWater): boolean {
  const expected = pending.base + pending.ml
  return pending.ml >= 0 ? total >= pending.base && total < expected : total <= pending.base && total > expected
}

function WaterTile({ date }: { date: string }) {
  const { t, fmt } = useI18n()
  const weather = useTodayWeather(date)
  const day = useLocalQuery(() => waterDay(store, date), [date])
  const open = useOpenSheet()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [added, setAdded] = useState<{ id: string; ml: number } | null>(null)
  // Prekja shfaqet menjëherë (V57: numri rrotullohet me prekjen). Te Sot leximi i ujit mund të vonojë disa sekonda
  // pas një shkrimi, sepse çdo shkrim rinis të gjitha leximet e ekranit; totali i pritur mbetet deri sa leximi ta arrijë.
  const [pending, setPending] = useState<PendingWater | null>(null)
  // Leximi e arriti totalin e pritur (ose uji ndryshoi nga një vend tjetër): pritja mbaron, gjatë vizatimit.
  if (pending && day && !waiting(day.totalMl, pending)) setPending(null)
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const fired = useRef(false)
  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [added])
  useEffect(() => () => clearTimeout(press.current?.timer), [])

  const bump = (ml: number) => {
    if (!day) return
    setPending((current) => (current && waiting(day.totalMl, current) ? { base: current.base, ml: current.ml + ml } : { base: day.totalMl, ml }))
  }
  async function add(ml: number) {
    bump(ml)
    try {
      setAdded({ id: await addWater(store, date, store.now(), ml), ml })
    } catch {
      setPending(null)
    }
  }
  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  const down = (event: PointerEvent) => {
    fired.current = false
    cancel()
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        fired.current = true
        press.current = null
        open('uji')
      }, LONG_PRESS_MS),
    }
  }
  const move = (event: PointerEvent) => {
    if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > MOVE_SLOP) cancel()
  }
  if (!day) return <div aria-hidden className={cn(meterClass, 'min-h-[132px]')} />

  const shownMl = pending && waiting(day.totalMl, pending) ? pending.base + pending.ml : day.totalMl
  const total = litres(fmt, shownMl)
  const target = day.targetMl === null ? null : litres(fmt, day.targetMl)
  const heatParams = weather.maxC !== null && day.weatherExtraMl > 0 ? { extra: litres(fmt, day.weatherExtraMl), temp: fmt.number(Math.round(weather.maxC)) } : null
  const heat = heatParams ? t('weather.heat', heatParams) : null
  const sheet = params.get(SHEET)
  const close = () => navigate(-1)
  const pick = (ml: number) => {
    void add(ml).then(close)
  }
  return (
    <>
      <button
        type="button"
        aria-label={`${target === null ? t('sot.water.spokenNoTarget', { total }) : t('sot.water.spoken', { total, target })}. ${t('sot.water.add', { ml: GLASS_ML })}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onContextMenu={(event) => {
          event.preventDefault()
          cancel()
          fired.current = true
          open('uji')
        }}
        onClick={() => {
          if (fired.current) {
            fired.current = false
            return
          }
          void add(GLASS_ML)
        }}
        className={cn(meterClass, 'touch-manipulation select-none')}
      >
        <Ring
          ratio={day.targetMl ? shownMl / day.targetMl : 0}
          size={54}
          stroke={5}
          tone="data"
          inner={<WaterGlass ratio={day.targetMl ? shownMl / day.targetMl : 0} ml={shownMl} />}
          badge={
            <span aria-hidden className="block rounded-pill border border-subtle bg-surface px-1.5 py-px text-[11px] leading-4 font-semibold whitespace-nowrap tabular-nums">
              +{fmt.unit(GLASS_ML, 'ml')}
            </span>
          }
        >
          <span className={numberClass}>
            <RollingNumber value={shownMl / 1000} format={() => total} />
          </span>
        </Ring>
        <span className={nameClass}>{t('sot.water.title')}</span>
        <span className={noteClass}>{target === null ? '' : t('sot.meters.of', { target: `${target}\u00a0L` })}</span>
        {heat && heatParams ? (
          <span aria-label={t('weather.heat.spoken', heatParams)} className={cn(noteClass, 'whitespace-normal')}>
            {heat}
          </span>
        ) : null}
      </button>
      {added ? (
        <div role="status" className="fixed inset-x-4 bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom)+84px)] z-30 mx-auto flex min-h-button max-w-[448px] items-center justify-between gap-3 rounded-md bg-foreground py-1 pr-1.5 pl-4 text-background">
          <span className="text-[15px] font-semibold tabular-nums">{t('sot.water.added', { ml: fmt.number(added.ml) })}</span>
          <Button
            variant="ghost"
            className="text-background underline underline-offset-[3px]"
            onClick={async () => {
              bump(-added.ml)
              setAdded(null)
              await undoWater(store, added.id)
            }}
          >
            {t('sot.water.undo')}
          </Button>
        </div>
      ) : null}
      {sheet === 'uji' ? (
        <Sheet title={t('sot.water.menu')} onClose={close}>
          <div className="grid grid-cols-1 gap-2 pb-4">
            {WATER_SIZES.map((ml) => (
              <Button key={ml} variant="secondary" size="lg" onClick={() => pick(ml)}>
                {fmt.unit(ml, 'ml')}
              </Button>
            ))}
            <Button variant="outline" size="lg" onClick={() => open('uji-sasia', {}, true)}>
              {t('sot.water.custom')}
            </Button>
          </div>
        </Sheet>
      ) : null}
      {sheet === 'uji-sasia' ? <CustomAmount onClose={close} onAdd={pick} /> : null}
    </>
  )
}

function CustomAmount({ onClose, onAdd }: { onClose: () => void; onAdd: (ml: number) => void }) {
  const { t, fmt } = useI18n()
  const [text, setText] = useState('')
  const ml = Number(text.replace(',', '.'))
  const valid = text.trim() !== '' && Number.isInteger(ml) && ml >= MIN_ML && ml <= MAX_ML
  return (
    <Sheet
      title={t('sot.water.custom')}
      onClose={onClose}
      footer={
        <Button variant="secondary" size="lg" className="w-full" disabled={!valid} onClick={() => onAdd(ml)}>
          {t('sot.water.customAdd')}
        </Button>
      }
    >
      <label className="flex flex-col gap-2 pb-4">
        <span className="type-label text-muted-foreground">{t('sot.water.customLabel')}</span>
        <input
          inputMode="numeric"
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={t('sot.water.customLabel')}
          aria-describedby="sot-water-range"
          className="min-h-button rounded-md border border-subtle bg-surface-2 px-3 text-[19px] tabular-nums text-foreground"
        />
        <span id="sot-water-range" className={cn('type-caption', text !== '' && !valid ? 'text-danger' : 'text-muted-foreground')}>
          {t('sot.water.customRange', { min: fmt.number(MIN_ML), max: fmt.number(MAX_ML) })}
        </span>
      </label>
    </Sheet>
  )
}
