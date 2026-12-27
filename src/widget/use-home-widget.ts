import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useContext, useEffect, useRef } from 'react'
import { UNSAFE_DataRouterContext as DataRouterContext, useLocation, useNavigate } from 'react-router'
import { scheduler, store } from '@/data/app-data'
import { currentFoodDate, nutritionDay } from '@/data/nutrition'
import type { AppPhase } from '@/data/phase'
import { appliedLog } from '@/data/reminder-actions'
import { todayView } from '@/data/today'
import { sessionSnapshot } from '@/data/free-session'
import { startWorkout } from '@/data/training'
import { currentI18n, language } from '@/i18n'
import { closeForgottenAfterDrain } from '@/lib/close-forgotten'
import { nativeHomeWidget } from '@/lib/home-widget'
import { prepareRestNotifications, restNotificationsPrompt } from '@/lib/rest-alarm'
import { safeStorage } from '@/lib/safe-storage'
import { nativeSessionPort } from '@/lib/session-notification-native'
import { restControl } from '@/lib/use-rest-timer'
import { addFoodNowPath } from '@/nutrition/food-route'
import { REST_CHOICE_KEY } from '@/routes/start-workout'
import { createWidgetSync, openRoute, openStep } from './widget-sync'

// Widget-i "Vrull sot" (V155) në app: pamja rifreskohet pas çdo ndryshimi të bazës (me vonesë 1,5 s, që disa shkrime
// njëri pas tjetrit japin një rifreskim), pas sinkronizimit, kur ndërrohet gjuha, kur app-i shkon në sfond (menjëherë)
// dhe kur prekja "+250 ml" vjen me app-in të hapur. Butoni kryesor i widget-it hap seancën ose Sot; shkurtoret e ikonës
// (V193) vijnë nga e njëjta rrugë dhe hapin vendin e tyre. Vetëm në telefon.

/** Pas kaq kohe pa shkrime të reja, widget-i rifreskohet (V155: ≤ 2 s). */
export const WIDGET_REFRESH_MS = 1500

/** Çfarë krijoi çdo gotë e widget-it, që asnjë të mos zbatohet dy herë (si prekjet te rikujtuesit). */
const widgetApplied = appliedLog(safeStorage, 'vrull.widgetTaps')

export function useHomeWidget(phase: AppPhase) {
  // Te ruteri i të dhënave `navigate` nuk ndryshon mes vizatimeve.
  const navigate = useNavigate()
  // Ku është app-i kur vjen prekja: gjendja e ruterit, jo ajo e vizatuar, që mbetet pas sa zgjat kalimi mes faqeve.
  // Përndryshe "Hap" gjatë kalimit Sot → Progresi e gjente app-in ende te Sot dhe nuk bënte asgjë.
  const router = useContext(DataRouterContext)?.router
  const location = useLocation()
  const drawn = useRef(location)
  useEffect(() => {
    drawn.current = location
  }, [location])

  // Pa app-in gati (hyrja, marrja e të dhënave, hapat e para) prekja hidhet: "Fillo stërvitjen" nuk duhet ta nisë
  // stërvitjen minuta më vonë, sapo të mbarojë hyrja (V193). Vetëm gjatë leximit të parë ('loading') prekja pret.
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || phase === 'loading' || phase === 'ready') return
    const drop = () => void nativeHomeWidget.consumeOpen().catch(() => undefined)
    drop()
    const stopOpen = nativeHomeWidget.onOpen(drop)
    const resume = App.addListener('resume', drop)
    return () => {
      stopOpen()
      void resume.then((handle) => handle.remove())
    }
  }, [phase])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sync = createWidgetSync({ store, port: nativeHomeWidget, i18n: currentI18n, applied: widgetApplied })
    if (phase === 'signed_out' || phase === 'onboarding') {
      const setup = () => void sync.setup().catch(() => undefined)
      setup()
      return language.subscribe(setup)
    }
    if (phase !== 'ready') return

    let timer: ReturnType<typeof setTimeout> | undefined
    const now = () => {
      clearTimeout(timer)
      void sync.refresh().catch(() => undefined)
    }
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(now, WIDGET_REFRESH_MS)
    }
    const open = async () => {
      const action = await nativeHomeWidget.consumeOpen()
      if (!action) return
      const route = await openRoute(action, {
        // Si te Sot: seanca e harruar e djeshme mbyllet (V97a), dhe një e hapur pa sete e rinis orën (`startWorkout`).
        openSession: async () => {
          await closeForgottenAfterDrain(store, nativeSessionPort, restControl)
          const open = await sessionSnapshot(store)
          if (!open?.session) return null
          return open.free ? open.session.id : startWorkout(store)
        },
        canStart: async () => (await todayView(store)).mode === 'train',
        needsRestChoice: async () => (await store.readDevice(REST_CHOICE_KEY)) === undefined && (await restNotificationsPrompt()),
        start: async () => {
          if ((await store.readDevice(REST_CHOICE_KEY)) !== 'declined') void prepareRestNotifications()
          await startWorkout(store)
        },
        addFood: async () => {
          const now = store.now()
          return addFoodNowPath(await nutritionDay(store, await currentFoodDate(store, now), now))
        },
      })
      const step = openStep(router?.state.location ?? drawn.current, route)
      if (step !== 'stay') navigate(route, { replace: step === 'replace' })
    }

    now()
    void open().catch(() => undefined)
    const stopStore = store.subscribe(later)
    const stopSync = scheduler.subscribe(() => {
      if (!scheduler.getStatus().syncing) later()
    })
    const stopLanguage = language.subscribe(now)
    const stopTap = nativeHomeWidget.onTap(now)
    const stopOpen = nativeHomeWidget.onOpen(() => void open().catch(() => undefined))
    const pause = App.addListener('pause', now)
    const resume = App.addListener('resume', () => {
      now()
      void open().catch(() => undefined)
    })
    return () => {
      clearTimeout(timer)
      stopStore()
      stopSync()
      stopLanguage()
      stopTap()
      stopOpen()
      void pause.then((handle) => handle.remove())
      void resume.then((handle) => handle.remove())
    }
  }, [phase, navigate, router])
}
