import { Capacitor } from '@capacitor/core'
import { Haptics } from '@capacitor/haptics'
import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react'
import { useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { photos } from '@/data/app-data'
import { type PhotoDay, type Pose, POSES } from '@/data/photos'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { compressPhoto, cropToJpeg } from '@/lib/image'
import { useKeepAwake } from '@/lib/keep-awake'
import { PHOTO_TIMERS, type PhotoTimer, photoTimer } from '@/lib/photo-timer'
import { useToday } from '@/lib/use-today'
import { centerCrop, ghostPhoto, nextPose } from '@/progress/photo-compare'
import { goalDate } from './goal-format'
import { usePhotoCamera } from './use-photo-camera'
import { usePhotoUrl } from './use-photo-url'

// Kamera e fotove të progresit me hijen e së kaluarës (V192; /progresi/fotot?kamera=<poza>). Një kornizë 3:4 me pamjen
// e drejtpërdrejtë dhe, mbi të, fotoja e fundit e së njëjtës pozë nga një ditë më e hershme. Pas marrjes fotoja shihet e
// ngrirë, ruhet me "Ruaje", dhe kamera kalon te poza tjetër pa foto sot. Te kamera e përparme pasqyrohet vetëm pamja
// (videoja dhe hija bashkë), kurrë skedari. "Zgjidh nga galeria" është gjithnjë këtu, dhe kryesore kur kamera s'hapet.

/** Raporti i kornizës, i njëjti me pllakat dhe krahasimin e fotove. */
const ASPECT = 3 / 4

const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'
/** Zgjedhja e bërë: mbushje `foreground` me tekst `background`, si segmentet e tjera. */
const chosenClass = 'border-foreground bg-foreground text-background'

/** Një foto e sapomarrë ose e zgjedhur, para se të ruhet; data është ajo e marrjes. */
interface Shot {
  blob: Blob
  url: string
  date: string
  source: 'camera' | 'gallery'
}

/** Dridhja në fund të numërimit, pasi kuadri u mor (që të mos e turbullojë): thotë që mund të lëvizësh. */
async function shotPulse() {
  if (Capacitor.isNativePlatform()) await Haptics.vibrate({ duration: 250 }).catch(() => undefined)
}

/** Pozat, me ✓ te ato që kanë foto sot. */
function PosePicker({ value, done, disabled, onChange }: { value: Pose; done: PhotoDay['photos']; disabled: boolean; onChange: (pose: Pose) => void }) {
  const { t } = useI18n()
  return (
    <div role="group" aria-label={t('photoCamera.poses')} className="grid shrink-0 grid-cols-3 gap-2 pt-0.5">
      {POSES.map((pose) => {
        const label = t(`photos.pose.${pose}`)
        return (
          <button
            key={pose}
            type="button"
            aria-pressed={pose === value}
            aria-label={done[pose] ? t('photoCamera.poseDone', { pose: label }) : undefined}
            disabled={disabled}
            onClick={() => onChange(pose)}
            className={cn(
              'flex h-touch items-center justify-center gap-1.5 rounded-pill border text-[15px] font-semibold',
              focusClass,
              pose === value ? chosenClass : 'border-subtle bg-surface text-muted-foreground disabled:opacity-50',
            )}
          >
            {done[pose] ? <Icon name="zgjedhur" size={16} /> : null}
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** Hija me datën e saj; një prekje e fik ose e ndez. */
function GhostToggle({ date, on, onToggle }: { date: string; on: boolean; onToggle: () => void }) {
  const { t } = useI18n()
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} className={cn('flex h-touch min-w-0 items-center gap-2.5 rounded-md border px-3 text-left', focusClass, on ? chosenClass : 'border-subtle bg-surface text-foreground')}>
      <Icon name="syri" size={20} />
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] leading-[18px] font-semibold">{t('photoCamera.ghost')}</span>
        <span className="truncate text-[13px] leading-4 tabular-nums">{date}</span>
      </span>
    </button>
  )
}

function TimerPicker({ value, disabled, onChange }: { value: PhotoTimer; disabled: boolean; onChange: (seconds: PhotoTimer) => void }) {
  const { t, fmt } = useI18n()
  return (
    <div role="group" aria-label={t('photoCamera.timer')} className={cn(surfaceClass, 'flex shrink-0 items-center rounded-md')}>
      <Icon name="ne-pritje" size={18} className="mr-1 ml-2.5 text-muted-foreground" />
      {PHOTO_TIMERS.map((seconds) => (
        <button
          key={seconds}
          type="button"
          aria-pressed={value === seconds}
          disabled={disabled}
          onClick={() => onChange(seconds)}
          className={cn('h-touch min-w-touch rounded-[11px] px-1.5 text-[15px] font-semibold tabular-nums', focusClass, value === seconds ? 'bg-foreground text-background' : 'text-muted-foreground')}
        >
          {fmt.unit(seconds, 's')}
        </button>
      ))}
    </div>
  )
}

export function PhotoCameraScreen({ pose, timeline }: { pose: Pose; timeline: PhotoDay[] }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const titleId = useId()
  const navigate = useNavigate()
  const location = useLocation()
  const [, setParams] = useSearchParams()
  // E hapur drejt nga adresa: s'ka faqe para saj, ndaj mbyllja shkon te fotot dhe jo jashtë app-it.
  const [direct] = useState(location.key === 'default')
  const leaving = useRef(false)
  const close = () => {
    leaving.current = true
    return direct ? navigate('/progresi/fotot', { replace: true }) : navigate(-1)
  }
  const goTo = (next: Pose) => setParams({ kamera: next }, { replace: true })

  const today = useToday()
  const ghost = ghostPhoto(timeline, pose, today)
  const ghostUrl = usePhotoUrl(ghost)

  // Sekondat që mbeten deri te fotoja; null kur nuk numëron.
  const [left, setLeft] = useState<number | null>(null)
  const { camera, problem, ready, onFrame, noFront, switchFacing, retry, onGallery } = usePhotoCamera(() => setLeft(null))
  const [timer, setTimer] = useState(photoTimer.get)
  const [ghostOn, setGhostOn] = useState(true)
  // Mbi foton e marrë hija nis e fikur, që të shihet çfarë ruhet; një prekje e kthen për krahasim.
  const [compareOn, setCompareOn] = useState(false)
  const [shot, setShot] = useState<Shot | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<'photoCamera.failed' | 'photos.saveFailed' | null>(null)

  // Butoni mbrapa mbi një foto të paruajtur kthen te kamera, si "Bëje përsëri": pas një kohëmatësi rihapja do të donte
  // edhe një herë pozën. "Mbyll kamerën" dhe mbrapa gjatë ruajtjes dalin vërtet.
  const blocker = useBlocker(({ historyAction }) => historyAction === 'POP' && shot !== null && !saving && !leaving.current)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    setShot(null)
    blocker.reset()
  }, [blocker])

  const panel = useRef<HTMLDivElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const shutterButton = useRef<HTMLButtonElement>(null)
  const preview = useRef<HTMLVideoElement>(null)
  const capturing = useRef(false)
  const mounted = useRef(false)

  useKeepAwake(true)

  useEffect(() => {
    mounted.current = true
    panel.current?.focus()
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (preview.current) preview.current.srcObject = camera?.stream ?? null
  }, [camera])

  // Shkrepësi dhe "Ruaje" zëvendësojnë njëri-tjetrin: fokusi shkon te i riu, që lexuesi i ekranit dhe tastiera të mos mbeten
  // pa vend. Pa shkrepës gati (kamera s'është hapur) merr fokusin vetë dialogu.
  const shotUrl = shot?.url
  const reviewed = useRef(false)
  useEffect(() => {
    if (shotUrl) saveButton.current?.focus()
    else if (reviewed.current) (shutterButton.current?.disabled === false ? shutterButton : panel).current?.focus()
    reviewed.current = Boolean(shotUrl)
  }, [shotUrl])

  // Adresa e fotos së mëparshme lirohet kur vjen një e re ose kur mbyllet kamera.
  useEffect(() => (shot ? () => URL.revokeObjectURL(shot.url) : undefined), [shot])

  function review(blob: Blob, source: Shot['source']) {
    setCompareOn(false)
    setFailure(null)
    setShot({ blob, source, url: URL.createObjectURL(blob), date: localDate(new Date()) })
  }

  async function capture() {
    const video = preview.current
    // Përmasat vijnë nga videoja, jo nga pista: telefoni në këmbë e kthen kuadrin.
    if (!video?.videoWidth || !video.videoHeight || capturing.current) return
    capturing.current = true
    try {
      const blob = await cropToJpeg(video, centerCrop(video.videoWidth, video.videoHeight, ASPECT))
      if (timer > 0) void shotPulse()
      if (mounted.current) review(blob, 'camera')
    } catch {
      setFailure('photoCamera.failed')
    } finally {
      capturing.current = false
    }
  }

  // `capture` i rivizatimit të fundit, për numërimin.
  const captureLatest = useRef(capture)
  useEffect(() => {
    captureLatest.current = capture
  })
  useEffect(() => {
    if (left === null) return
    const id = window.setTimeout(() => {
      setLeft(left > 1 ? left - 1 : null)
      if (left === 1) void captureLatest.current()
    }, 1000)
    return () => window.clearTimeout(id)
  }, [left])

  function shutter() {
    setFailure(null)
    if (left !== null) setLeft(null)
    else if (timer === 0) void capture()
    else setLeft(timer)
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    onGallery(false)
    if (file) review(file, 'gallery')
  }

  async function save() {
    if (!shot) return
    setSaving(true)
    setFailure(null)
    try {
      const image = await compressPhoto(shot.blob)
      await photos.add({ date: shot.date, pose, ...image })
      const next = nextPose(await photos.timeline(), shot.date, pose)
      // Butoni mbrapa gjatë ruajtjes: fotoja u ruajt dhe kamera mbetet e mbyllur.
      if (!mounted.current) return
      if (next) {
        setShot(null)
        goTo(next)
      } else close()
    } catch {
      setFailure('photos.saveFailed')
    } finally {
      setSaving(false)
    }
  }

  const counting = left !== null
  // Fotoja nga galeria ka përmasat e veta dhe ruhet e tërë, ndaj shihet e tërë dhe pa hije.
  const fromGallery = shot?.source === 'gallery'
  const ghostShown = shot ? compareOn && !fromGallery : ghostOn
  // Lexuesi i ekranit e dëgjon numërimin në nisje dhe te 3, jo çdo sekondë, dhe pastaj foton.
  const spoken = left !== null ? t('photoCamera.countdown', { time: fmt.unit(left > 3 ? timer : 3, 's') }) : shot ? t('photoCamera.taken') : ''
  const pickerInput = <input type="file" accept="image/*" className="sr-only" onClick={() => onGallery(true)} onChange={pick} />
  const pickerClass = 'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground'

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground outline-none"
    >
      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <div className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col">
        <header className="grid h-14 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center px-2">
          <Button variant="ghost" size="icon" aria-label={t('videos.close')} className="rounded-pill" onClick={close}>
            <Icon name="mbyll-vrull" size={22} />
          </Button>
          <h1 id={titleId} className="truncate text-center type-title">
            {t('photoCamera.title')}
          </h1>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
          <PosePicker value={pose} done={timeline.find((day) => day.date === today)?.photos ?? {}} disabled={counting || shot !== null} onChange={goTo} />

          {/* Korniza merr vendin që mbetet dhe rri gjithnjë 3:4, që ajo që duket të jetë ajo që ruhet. */}
          <div className="flex min-h-[240px] flex-1 items-center justify-center [container-type:size]">
            <div className="relative aspect-[3/4] w-[min(100cqw,75cqh)] overflow-hidden rounded-xl bg-surface-2">
              {/* Videoja dhe hija pasqyrohen bashkë, që të mbeten njëra mbi tjetrën; fotoja e marrë tregohet siç ruhet. */}
              <div data-testid="photo-frame" className={cn('absolute inset-0', camera?.facing === 'user' && !shot && '-scale-x-100')}>
                <video ref={preview} muted autoPlay playsInline aria-label={t('videos.camera')} onLoadedData={onFrame} className={cn('size-full object-cover', !camera && 'hidden')} />
                {shot ? <img src={shot.url} alt={t('photoCamera.taken')} className={cn('absolute inset-0 size-full', fromGallery ? 'object-contain' : 'object-cover')} /> : null}
                {ghostUrl && ghostShown && (camera || shot) ? <img data-testid="photo-ghost" src={ghostUrl} alt="" className="absolute inset-0 size-full object-cover opacity-35" /> : null}
              </div>
              {camera || shot ? null : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                  <Icon name="kamera-foto" size={32} className="text-muted-foreground" />
                  {problem ? (
                    <p role="alert" className="type-body">
                      {t(`photoCamera.${problem}`)}
                    </p>
                  ) : (
                    <p className="type-caption text-muted-foreground">{t('photoCamera.opening')}</p>
                  )}
                </div>
              )}
              {left !== null ? (
                // Numri lexohet nga dy metra mbi çdo sfond: i bardhë me hije të errët, pa kuti që fsheh trupin.
                <div
                  role="timer"
                  aria-label={t('photoCamera.countdown', { time: fmt.unit(left, 's') })}
                  className="absolute inset-0 flex items-center justify-center font-display text-[240px] leading-none font-extrabold text-on-ink tabular-nums [text-shadow:0_0_6px_var(--ink),0_0_40px_var(--ink)]"
                >
                  {fmt.number(left)}
                </div>
              ) : null}
            </div>
          </div>

          {failure ? (
            <p role="alert" className="text-center type-body text-danger">
              {t(failure)}
            </p>
          ) : noFront && !shot ? (
            <p role="status" className="text-center type-caption text-muted-foreground">
              {t('photoCamera.noFront')}
            </p>
          ) : null}

          {/* E njëjta lartësi në çdo gjendje, që korniza të mos lëvizë kur merret fotoja. */}
          <div className="flex min-h-[130px] shrink-0 flex-col justify-end gap-3">
            {problem && !shot ? (
              <>
                <label className={cn(buttonVariants({ variant: 'primary', size: 'xl' }), pickerClass)}>
                  {pickerInput}
                  {t('photoCamera.gallery')}
                </label>
                {problem === 'unsupported' ? null : (
                  <Button variant="outline" size="lg" className="w-full" onClick={retry}>
                    {t('common.retry')}
                  </Button>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  {ghost && ghostUrl && !fromGallery ? (
                    <GhostToggle date={goalDate(i18n, ghost.date, today)} on={ghostShown} onToggle={() => (shot ? setCompareOn : setGhostOn)((on) => !on)} />
                  ) : (
                    <p className="min-w-0 flex-1 type-caption text-muted-foreground">
                      {shot ? null : ghostUrl === null ? t('photoCamera.ghostWaiting') : ghost ? null : t('photoCamera.first')}
                    </p>
                  )}
                  {shot ? null : (
                    <TimerPicker
                      value={timer}
                      disabled={counting}
                      onChange={(seconds) => {
                        photoTimer.set(seconds)
                        setTimer(seconds)
                      }}
                    />
                  )}
                </div>
                {shot ? (
                  <div className="grid h-[72px] grid-cols-2 items-center gap-2.5">
                    <Button variant="outline" size="xl" disabled={saving} onClick={() => setShot(null)}>
                      {t(shot.source === 'camera' ? 'photoCamera.retake' : 'common.cancel')}
                    </Button>
                    <Button ref={saveButton} variant="primary" size="xl" disabled={saving} onClick={() => void save()}>
                      {t(saving ? 'photos.saving' : 'photoCamera.save')}
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] items-center gap-3">
                    <label className={cn('flex min-h-touch items-center gap-2 rounded-md text-sm leading-[18px] font-semibold', pickerClass, counting && 'pointer-events-none opacity-50')}>
                      {pickerInput}
                      <Icon name="galeria" size={24} />
                      <span className="min-w-0">{t('photoCamera.gallery')}</span>
                    </label>
                    <button
                      ref={shutterButton}
                      type="button"
                      aria-label={t(counting ? 'photoCamera.stop' : 'photoCamera.shoot')}
                      disabled={!ready}
                      onClick={shutter}
                      className={cn('flex size-[72px] items-center justify-center rounded-pill border-4 border-foreground disabled:opacity-50', focusClass)}
                    >
                      <span aria-hidden className={cn('bg-foreground transition-all duration-240', counting ? 'size-7 rounded-sm' : 'size-[52px] rounded-pill')} />
                    </button>
                    <Button variant="secondary" size="icon" ground="page" aria-label={t('videos.switch')} className="size-[52px] justify-self-end rounded-pill" disabled={counting || noFront} onClick={switchFacing}>
                      <Icon name="kamera-kthe" size={24} />
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
