import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { closeBefore, type OpenBefore, openBefore } from '@/data/free-session'
import { startWorkout } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { prepareRestNotifications, restNotificationsPrompt } from '@/lib/rest-alarm'
import { OpenWorkoutSheet } from './open-workout-sheet'

// Fillimi i stërvitjes (V2-E3-30; bordi "Sot · Fillimi i stërvitjes", SPEC §3a), i përbashkët për Sot,
// Programin dhe Progresin bosh. Butoni nuk zbehet gjatë fillimit: tregon një rreth që rrotullohet dhe
// "Po fillon" (me `aria-busy`), dhe pas 3 s "Po përgatis seancën". Para kërkesës së parë për lejen e
// njoftimeve del fleta "Njoftimi i pushimit" (adresa `?njoftimi=1`, që butoni mbrapa e mbyll); zgjedhja
// ruhet në telefon dhe fleta nuk del më. Pa leje (ose pa u pyetur) stërvitja nis pa njoftime.
// Me të njëjtën rrugë nis edhe stërvitja e lirë (V231). Kur një e lirë është e hapur dhe nis ajo e programit, ose
// anasjelltas, fleta `?nisur=1` pyet më parë për të hapurën (V231e).

/** Zgjedhja e fletës ('allowed' | 'declined'), në telefon; e lexon edhe "Fillo" i widget-it (V155). */
export const REST_CHOICE_KEY = 'rest-notify-choice'
const SHEET_PARAM = 'njoftimi'
/** Fleta "Ke një stërvitje të hapur" (V231e). */
const OPEN_PARAM = 'nisur'
/** Pas kësaj kohe fillimi thotë se po përgatit seancën. */
export const SLOW_START_MS = 3000

type Prepare = () => Promise<unknown>

/** Çfarë nis butoni: puna pas nisjes dhe, te stërvitja e lirë, vetë nisja (pa të, stërvitja e radhës e programit). */
export interface StartWork {
  then?: Prepare
  free?: () => Promise<unknown>
}

export type WorkoutStarter = ReturnType<typeof useStartWorkout>

export function useStartWorkout() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  // Sot ka dy nisës (karta e javës së parë dhe karta e stërvitjes): fletën e tregon vetëm ai që u prek, që pas
  // përgjigjes të bëhet puna e tij dhe të mos dalin dy fletë njëra mbi tjetrën.
  const [mine, setMine] = useState(false)
  const shown = params.get(SHEET_PARAM) === '1'
  const openShown = params.get(OPEN_PARAM) === '1'
  const asking = mine && (shown || openShown)
  /** Seanca e hapur për të cilën pyet fleta. */
  const [before, setBefore] = useState<OpenBefore | null>(null)
  /** Çfarë nis: mbetet edhe kur dalin më parë fletët ("Fillo kështu", V181; stërvitja e lirë, V231). */
  const work = useRef<StartWork>({})
  // Një fletë e mbyllur me butonin mbrapa e lë nisësin si në fillim, që i dyti i ekranit të mos e nxjerrë edhe atë.
  useEffect(() => {
    if (shown || openShown) return
    setMine(false)
    work.current = {}
  }, [shown, openShown])
  /** Një nisje në një kohë: prekja e dytë mund të vijë para se `busy` të vizatohet (V217). */
  const starting = useRef(false)
  /** A ka ende një fletë te adresa: mbyllja gjatë fillimit e ndryshon atë që duhet zëvendësuar. */
  const sheetOpen = useRef(false)
  useEffect(() => {
    sheetOpen.current = params.size > 0
  }, [params])

  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setSlow(true), SLOW_START_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [busy])

  async function run(allow: boolean, asked: boolean) {
    // Lejet e timer-it kërkohen kur nevojiten: në stërvitjen e parë (SPEC §3a). Kur përdoruesi e ka lejuar tashmë,
    // kontrolli i lejeve vazhdon në sfond: seanca nuk pret plugin-in native.
    if (allow && asked) await prepareRestNotifications()
    else if (allow) void prepareRestNotifications()
    const { then, free } = work.current
    await (free ? free() : startWorkout(store))
    await then?.()
    navigate('/seanca', { replace: (asking || Boolean(then ?? free)) && sheetOpen.current })
  }

  /** Një fletë mbi adresën: zëvendësohet vetëm një hyrje që ka tashmë një fletë, që "Mbyll" të ketë ku të kthehet. */
  function ask(param: string) {
    setMine(true)
    setParams({ [param]: '1' }, { replace: sheetOpen.current })
  }

  /** Leja e njoftimeve, një herë për telefon, pastaj nisja. */
  async function begin() {
    const choice = await store.readDevice(REST_CHOICE_KEY)
    if (choice === undefined && (await restNotificationsPrompt())) return ask(SHEET_PARAM)
    await run(choice !== 'declined', choice === undefined)
  }

  /** Një punë në një kohë, me butonin që punon. */
  async function guarded(task: () => Promise<unknown>) {
    if (starting.current) return
    starting.current = true
    setBusy(true)
    try {
      await task()
    } finally {
      starting.current = false
      setBusy(false)
    }
  }

  /**
   * Nis stërvitjen. `then` bëhet pasi seanca hapet dhe para se të dalë ekrani i saj. Kur adresa ka një fletë (e
   * thirrësit ose një nga këto), ekrani tjetër zë vendin e saj dhe butoni mbrapa kthen te Sot, jo te fleta.
   */
  const start = (then?: Prepare, free?: StartWork['free']) =>
    guarded(async () => {
      work.current = { then, free }
      const open = await openBefore(store, free ? 'free' : 'programme')
      if (open) {
        setBefore(open)
        return ask(OPEN_PARAM)
      }
      await begin()
    })

  const choose = (allow: boolean) =>
    guarded(async () => {
      await store.writeDevice(REST_CHOICE_KEY, allow ? 'allowed' : 'declined')
      await run(allow, true)
    })

  /** "Mbylle dhe nis": e hapura mbyllet te seti i fundit (V97a), pastaj nis kjo. */
  const replaceOpen = (open: OpenBefore) =>
    guarded(async () => {
      await closeBefore(store, open.id)
      await begin()
    })

  const close = () => navigate(-1)
  const label = (idle: ReactNode): ReactNode =>
    busy ? (
      <>
        <Icon name="ngarkim" size={20} className="motion-safe:animate-spin" />
        {slow ? t('today.preparing') : t('today.starting')}
      </>
    ) : (
      idle
    )
  const sheet = !asking ? null : openShown ? (
    before ? <OpenWorkoutSheet open={before} busy={busy} onResume={() => navigate('/seanca', { replace: true })} onReplace={() => void replaceOpen(before)} onClose={close} /> : null
  ) : (
    <Sheet
      title={t('today.notify.title')}
      description={t('today.notify.text')}
      onClose={close}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="xl" className="w-full" aria-busy={busy || undefined} onClick={() => void choose(true)}>
            {busy ? label(null) : t('today.notify.allow')}
          </Button>
          <Button variant="ghost" size="lg" className="w-full" onClick={() => void choose(false)}>
            {t('today.notify.skip')}
          </Button>
        </div>
      }
    />
  )

  /** Për butonin që nis stërvitjen: `aria-busy` gjatë fillimit (pa `disabled`, që ta zbehte) dhe prekja. */
  const buttonProps = { 'aria-busy': busy || undefined, onClick: () => void start() }
  return { busy, start, label, sheet, buttonProps }
}
