import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { RollingNumber } from '@/components/ui/rolling-number'
import { type StoryPage, StoryViewer } from '@/components/ui/story-viewer'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { yearReviewOf } from '@/data/year-review'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { cn } from '@/lib/cn'
import { saveImageToGallery, shareImage } from '@/lib/gallery-native'
import { formatWeight, useWeightUnit, type WeightUnit } from '@/lib/weight-unit'
import { hoursOf, isReviewYear, liftedAmount, type YearReview } from '@/progress/year-review'
import { monthName } from '@/report/sections'
import { pngBase64, renderWeekCard } from '@/share/render'
import { yearCardContent, yearRangeText } from '@/share/year-card'
import { markYearSeen } from '@/today/stories'

// Viti yt në Vrull (V157, SPEC §0.3v; /progresi/viti/:viti): story me 6 faqe mbi kornizën, si "Month in Sport" i
// Strava-s: (1) kreu me vitin në prush mbi vijat e shpejtësisë; (2) stërvitjet dhe orët; (3) pesha e ngritur;
// (4) rekordet dhe rritja më e madhe; (5) vargu dhe muaji më i fortë; (6) karta për ndarje me "Ruaj në galeri" dhe
// "Ndaj" (si karta e javës). Kalimi me prekje majtas/djathtas, rrëshqitje dhe ← →; pa kalim me kohë. Numrat e mëdhenj
// rrotullohen nga 0 kur hyn faqja (`RollingNumber`); me lëvizje të reduktuar vetëm zbehen. Faqja e fundit ka
// zgjedhje, ndaj prekja nuk e mbyll (mbrapa me butonin). Hapja e shënon vitin të parë (rrethi te Sot).

const atNoon = (date: string) => new Date(`${date}T12:00:00`)
const ROLL = { '--roll-delay': '150ms' } as CSSProperties

export function YearReviewPage() {
  const i18n = useI18n()
  const { t } = i18n
  const unit = useWeightUnit()
  const navigate = useNavigate()
  const location = useLocation()
  const { year = '' } = useParams()
  const valid = isReviewYear(year)
  const review = useLocalQuery(() => (valid ? yearReviewOf(store, Number(year)) : Promise.resolve(null)), [year])
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (review) void markYearSeen(store, review.year)
  }, [review])

  const close = () => (location.key === 'default' ? navigate('/', { replace: true }) : navigate(-1))

  // Gjatë leximit vetëm sfondi i story-t, që ekrani të mos dridhet.
  if (review === undefined) return <div aria-hidden className="fixed inset-0 z-50 bg-background" />
  if (review === null) {
    return (
      <div className="flex flex-col gap-[18px]">
        <BackHeader title={t('year.title')} back={t('body.backToProgress')} fallback="/progresi" />
        <p className="type-body text-muted-foreground">{t('year.notFound')}</p>
      </div>
    )
  }
  const pages = yearPages(review, i18n, unit, () => setIndex(0))
  return (
    <StoryViewer
      title={t('year.title')}
      subtitle={yearRangeText(i18n, review)}
      counter={`${Math.min(index, pages.length - 1) + 1} / ${pages.length}`}
      pages={pages}
      index={index}
      onIndex={setIndex}
      onClose={close}
    />
  )
}

function yearPages(review: YearReview, i18n: I18n, unit: WeightUnit, replay: () => void): StoryPage[] {
  const { t, fmt } = i18n
  const lifted = liftedAmount(review.volumeKg, unit)
  const weight = (kg: number) => formatWeight(fmt, kg, unit, { maxDigits: 1 })
  const gain = review.topGain
  return [
    {
      key: 'cover',
      label: t('year.title'),
      children: (
        <div className="relative flex flex-1 flex-col overflow-hidden px-5 pt-8 pb-8">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-speed-lines mask-fade-down" />
          <div className="relative my-auto flex flex-col gap-4 pb-16">
            <h1 className="font-display text-[148px] leading-[0.85] font-extrabold tracking-[-0.02em] text-ember-text tabular-nums">{review.year}</h1>
            <p className="max-w-[300px] type-body-l">{review.current ? t('year.cover.lead') : t('year.cover.leadPast', { year: String(review.year) })}</p>
          </div>
          <p className="relative flex items-center gap-1.5 type-caption text-muted-foreground">
            {t('year.cover.hint')}
            <Icon name="hap" size={16} />
          </p>
        </div>
      ),
    },
    {
      key: 'sessions',
      label: t('year.sessions.kicker'),
      children: (
        <YearPage kicker={t('year.sessions.kicker')}>
          <BigNumber value={review.sessions} unit={t('year.sessions.unit', { count: review.sessions })} />
          <div className="flex flex-col gap-1.5">
            {review.minutes > 0 ? <p className="type-title tabular-nums">{t('year.sessions.hours', { count: hoursOf(review.minutes) })}</p> : null}
            <p className="type-body text-muted-foreground">{t('year.sessions.first', { date: fmt.date(atNoon(review.firstSession)) })}</p>
          </div>
        </YearPage>
      ),
    },
    {
      key: 'volume',
      label: t('year.volume.kicker'),
      children: (
        <YearPage kicker={t('year.volume.kicker')}>
          <BigNumber value={lifted.value} format={(value) => fmt.number(value, { maxDigits: 1 })} unit={lifted.unit === 't' ? t('year.volume.tonnes') : lifted.unit} />
          <p className="type-body text-muted-foreground">{t('year.volume.sets', { count: review.workSets })}</p>
        </YearPage>
      ),
    },
    {
      key: 'records',
      label: t('year.records.kicker'),
      children: (
        <YearPage kicker={t('year.records.kicker')}>
          <BigNumber value={review.records} unit={t('year.records.unit', { count: review.records })} />
          {gain ? (
            <Fact label={t('year.records.gain')}>
              <span className="type-display-s">{gain.name}</span>
              <span className="type-body tabular-nums">{t('year.records.gainLine', { from: weight(gain.fromKg), to: weight(gain.toKg) })}</span>
              <span className="type-title text-data tabular-nums">+{weight(gain.toKg - gain.fromKg)}</span>
            </Fact>
          ) : review.records === 0 ? (
            <p className="type-body text-muted-foreground">{t('year.records.none')}</p>
          ) : null}
        </YearPage>
      ),
    },
    {
      key: 'streak',
      label: t('year.streak.kicker'),
      children: (
        <YearPage kicker={t('year.streak.kicker')}>
          <BigNumber value={review.bestStreak} unit={t('year.streak.unit', { count: review.bestStreak })} />
          {review.bestStreak === 0 ? <p className="type-body text-muted-foreground">{t('year.streak.none')}</p> : null}
          <Fact label={t('year.streak.month')}>
            <span className="type-display-s">{t('year.streak.monthLine', { month: monthName(i18n, review.bestMonth.month), count: review.bestMonth.sessions })}</span>
          </Fact>
        </YearPage>
      ),
    },
    {
      key: 'share',
      label: t('year.share.kicker'),
      open: true,
      children: <YearShare review={review} unit={unit} onReplay={replay} />,
    },
  ]
}

/** Një faqe: etiketa sipër, numri i madh dhe faktet pak mbi mesin e ekranit, si një poster. */
function YearPage({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col px-5 pt-8 pb-24">
      <p className="type-label text-muted-foreground">{kicker}</p>
      <div className="my-auto flex flex-col gap-7 pt-8">{children}</div>
    </div>
  )
}

/** Numri që është vetë faqja, me njësinë poshtë; i gjatë ("107 233") një madhësi më poshtë, që të nxërë në 390 px. */
function BigNumber({ value, unit, format }: { value: number; unit: string; format?: (value: number) => string }) {
  const { fmt } = useI18n()
  const text = format ? format(value) : fmt.number(value)
  return (
    <div className="flex flex-col gap-2">
      <RollingNumber value={value} from={0} format={format} style={ROLL} className={cn('w-fit', Array.from(text).length > 5 ? 'type-display-xl' : 'type-display-hero')} />
      <span className="type-title text-muted-foreground">{unit}</span>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-xl px-4 py-3.5')}>
      <span className="type-label text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

type Status = 'saved' | 'downloaded' | 'denied' | 'failed' | null

/** Faqja e fundit: parapamja e kartës 1080 × 1350, "Ruaj në galeri" dhe "Ndaj" (veprimi kryesor), "Shiko nga fillimi". */
function YearShare({ review, unit, onReplay }: { review: YearReview; unit: WeightUnit; onReplay: () => void }) {
  const i18n = useI18n()
  const { t, lang } = i18n
  const content = yearCardContent(review, i18n, { brand: APP_NAME, unit })
  const key = `${lang}|${content.spoken}`
  const [image, setImage] = useState<{ key: string; url: string; base64: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  useEffect(() => {
    let cancelled = false
    void renderWeekCard(content, lang)
      .then((canvas) => {
        if (cancelled || !canvas) return
        const base64 = pngBase64(canvas)
        if (base64) setImage({ key, url: `data:image/png;base64,${base64}`, base64 })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Karta rivizatohet kur ndryshon teksti (gjuha, njësia ose të dhënat), jo në çdo vizatim.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const ready = image && image.key === key ? image : null
  const name = `vrull-viti-${review.year}.png`
  async function run(action: () => Promise<Status>) {
    setBusy(true)
    setStatus(null)
    try {
      setStatus(await action())
    } catch {
      setStatus('failed')
    } finally {
      setBusy(false)
    }
  }

  const preview = t('week.share.preview', { text: content.spoken })
  return (
    <div className="flex flex-1 flex-col gap-3.5 px-5 pt-3 pb-4">
      <p className="type-label text-muted-foreground">{t('year.share.kicker')}</p>
      <figure className="m-0 flex justify-center">
        {ready ? (
          <img src={ready.url} alt={preview} className="aspect-[4/5] w-full max-w-[296px] rounded-lg border border-border" />
        ) : (
          <div role="img" aria-label={preview} className="aspect-[4/5] w-full max-w-[296px] rounded-lg border border-border bg-surface" />
        )}
      </figure>
      <p className="type-caption text-muted-foreground">{t('week.share.privacy')}</p>
      {status ? (
        <p role="status" className="type-body text-foreground">
          {t(status === 'saved' ? 'week.share.saved' : status === 'downloaded' ? 'week.share.downloaded' : status === 'denied' ? 'week.share.denied' : 'week.share.failed')}
        </p>
      ) : null}
      <div className="mt-auto flex flex-col gap-1">
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="outline" className="h-button-l rounded-md px-2 text-lg leading-none whitespace-normal" disabled={!ready || busy} onClick={() => ready && void run(() => saveImageToGallery(ready.base64, name))}>
            <Icon name="shkarko-vrull" size={20} />
            {t('week.share.save')}
          </Button>
          <Button
            variant="primary"
            className="h-button-l rounded-md px-3 text-2xl"
            disabled={!ready || busy}
            onClick={() =>
              ready &&
              void run(async () => {
                await shareImage(ready.base64, name, t('year.title'))
                return null
              })
            }
          >
            <Icon name="ndaj" size={22} />
            {t('week.share.share')}
          </Button>
        </div>
        <Button variant="ghost" className="min-h-touch self-center" onClick={onReplay}>
          <Icon name="rrotullo" size={18} />
          {t('year.share.again')}
        </Button>
      </div>
    </div>
  )
}
