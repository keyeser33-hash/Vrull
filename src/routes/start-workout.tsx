import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { startWorkout } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { prepareRestNotifications, restNotificationsPrompt } from '@/lib/rest-alarm'

// Fillimi i stërvitjes (V2-E3-30; bordi "Sot · Fillimi i stërvitjes", SPEC §3a), i përbashkët për Sot,
// Programin dhe Progresin bosh. Butoni nuk zbehet gjatë fillimit: tregon një rreth që rrotullohet dhe
// "Po fillon" (me `aria-busy`), dhe pas 3 s "Po përgatis seancën". Para kërkesës së parë për lejen e
// njoftimeve del fleta "Njoftimi i pushimit" (adresa `?njoftimi=1`, që butoni mbrapa e mbyll); zgjedhja
// ruhet në telefon dhe fleta nuk del më. Pa leje (ose pa u pyetur) stërvitja nis pa njoftime.

/** Zgjedhja e fletës ('allowed' | 'declined'), në telefon; e lexon edhe "Fillo" i widget-it (V155). */
export const REST_CHOICE_KEY = 'rest-notify-choice'
const SHEET_PARAM = 'njoftimi'
/** Pas kësaj kohe fillimi thotë se po përgatit seancën. */
export const SLOW_START_MS = 3000

type Prepare = () => Promise<unknown>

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
  const asking = mine && shown
  /** Puna pas nisjes ("Fillo kështu", V181), që mbetet edhe kur del më parë fleta e njoftimeve. */
  const prepare = useRef<Prepare | null>(null)
  // Një fletë e mbyllur me butonin mbrapa e lë nisësin si në fillim, që i dyti i ekranit të mos e nxjerrë edhe atë.
  useEffect(() => {
    if (shown) return
    setMine(false)
    prepare.current = null
  }, [shown])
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
    const then = prepare.current
    await startWorkout(store)
    await then?.()
    navigate('/seanca', { replace: (asking || then !== null) && sheetOpen.current })
  }

  /**
   * Nis stërvitjen. `then` bëhet pasi seanca hapet dhe para se të dalë ekrani i saj. Kur adresa ka një fletë (e
   * thirrësit ose kjo e njoftimeve), ekrani tjetër zë vendin e saj dhe butoni mbrapa kthen te Sot, jo te fleta.
   */
  async function start(then?: Prepare) {
    if (starting.current) return
    starting.current = true
    prepare.current = then ?? null
    setBusy(true)
    try {
      const choice = await store.readDevice(REST_CHOICE_KEY)
      if (choice === undefined && (await restNotificationsPrompt())) {
        setMine(true)
        // Zëvendësohet vetëm një hyrje që ka tashmë një fletë; përndryshe fleta merr hyrjen e vet, që "Mbyll" të ketë ku të kthehet.
        setParams({ [SHEET_PARAM]: '1' }, { replace: sheetOpen.current })
        return
      }
      await run(choice !== 'declined', choice === undefined)
    } finally {
      starting.current = false
      setBusy(false)
    }
  }

  async function choose(allow: boolean) {
    if (starting.current) return
    starting.current = true
    setBusy(true)
    try {
      await store.writeDevice(REST_CHOICE_KEY, allow ? 'allowed' : 'declined')
      await run(allow, true)
    } finally {
      starting.current = false
      setBusy(false)
    }
  }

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
  const sheet = asking ? (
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
  ) : null

  /** Për butonin që nis stërvitjen: `aria-busy` gjatë fillimit (pa `disabled`, që ta zbehte) dhe prekja. */
  const buttonProps = { 'aria-busy': busy || undefined, onClick: () => void start() }
  return { busy, start, label, sheet, buttonProps }
}
