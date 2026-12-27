import type { I18n } from '@/i18n'
import type { AppliedLog } from '@/data/reminder-actions'
import type { LocalStore } from '@/data/store'
import { applyWidgetTaps, type WidgetTap, widgetSnapshot } from './widget-data'
import { setupSnapshot, type WidgetAction, type WidgetSnapshot } from './widget-state'

// Lidhja e widget-it "Vrull sot" (V155) me telefonin, pa React: çdo rifreskim zbaton fillimisht gotat e radhës, pastaj
// i jep telefonit pamjen e re dhe id-të e zbatuara në një hap, që widget-i të mos i numërojë dy herë (pamja i ka
// tashmë te uji i ditës) dhe të mos i humbasë (radha i mban deri te ky hap).

/** Shkurtoret e ikonës (V193): id-të te `res/xml/shortcuts.xml`; `ShortcutActivity.java` pranon vetëm këto. */
export const SHORTCUT_ACTIONS = ['start', 'food', 'weigh', 'photo'] as const
/** Prekjet jashtë app-it që e hapin: butoni i widget-it, proteina te widget-i i vogël (V255) dhe shkurtoret. */
export type OpenAction = WidgetAction | 'nutrition' | (typeof SHORTCUT_ACTIONS)[number]

export interface HomeWidgetPort {
  update(snapshot: WidgetSnapshot, ack: string[]): Promise<void>
  pending(): Promise<WidgetTap[]>
  /** Një "+250 ml" ndërsa app-i jeton. */
  onTap(listener: () => void): () => void
  /** Prekja që hapi app-in (widget-i ose një shkurtore e ikonës), një herë; null kur s'ka. */
  consumeOpen(): Promise<OpenAction | null>
  onOpen(listener: () => void): () => void
}

export interface WidgetSyncOptions {
  store: LocalStore
  port: HomeWidgetPort
  i18n: () => I18n
  applied: AppliedLog
}

export function createWidgetSync({ store, port, i18n, applied }: WidgetSyncOptions) {
  let chain: Promise<void> = Promise.resolve()
  const queue = (work: () => Promise<void>) => {
    chain = chain.then(work, work)
    return chain
  }
  return {
    /** App-i gati: gotat e radhës, pastaj pamja nga baza. Rifreskimet radhiten, njëri pas tjetrit. */
    refresh: () =>
      queue(async () => {
        const handled = await applyWidgetTaps(store, await port.pending(), applied)
        await port.update(await widgetSnapshot(store, i18n()), handled)
      }),
    /** Para hapave të parë ose pa hyrje: "Hape Vrullin për të nisur"; gotat (s'ka buton uji këtu) presin app-in gati. */
    setup: () => queue(() => port.update(setupSnapshot(i18n(), store.now().getTime()), [])),
  }
}

export interface OpenDeps {
  /** Seanca e hapur, ose null. */
  openSession(): Promise<string | null>
  /** Sot ka stërvitje të radhës pa seancë (`mode: 'train'`). */
  canStart(): Promise<boolean>
  /** Fleta "Njoftimi i pushimit" duhet të dalë para lejes: nisja bëhet nga Sot. */
  needsRestChoice(): Promise<boolean>
  start(): Promise<void>
  /** "Shto ushqim" te vakti i çastit (`addFoodNowPath`). */
  addFood(): Promise<string>
}

/**
 * Ku hap app-in një prekje e widget-it ose e shkurtores. "Vazhdo" te seanca; "Fillo" e nis stërvitjen si butoni i Sot
 * dhe hap seancën, përveç herës së parë, kur fleta e njoftimeve del te Sot; "Hap" (dhe një "Fillo" i vjetëruar, p.sh.
 * pasi stërvitja u mbyll nga telefoni tjetër) hap Sot. "Shto ushqim", "Shëno peshën" dhe "Foto progresi" (V193) hapin
 * vendin e tyre dhe nuk e prekin seancën; proteina te widget-i i vogël hap Ushqimin (V255). Një veprim i panjohur hap Sot: MainActivity pranon intent-e nga çdo app.
 */
export async function openRoute(action: OpenAction, deps: OpenDeps): Promise<string> {
  switch (action) {
    case 'food':
      return deps.addFood()
    case 'nutrition':
      return '/ushqimi'
    case 'weigh':
      return '/progresi/matja'
    case 'photo':
      return '/progresi/fotot?kamera=front'
    case 'start':
    case 'resume':
      if (await deps.openSession()) return '/seanca'
      if (action === 'resume' || !(await deps.canStart())) return '/'
      if (await deps.needsRestChoice()) return '/'
      await deps.start()
      return '/seanca'
    default:
      return '/'
  }
}

/**
 * Si kalohet nga ekrani i hapur te `route`, që butoni mbrapa të kthejë te Sot ose aty ku ishte përdoruesi:
 * - 'stay': i njëjti ekran është tashmë i hapur, edhe me një fletë mbi të ose me kamerën te një pozë tjetër. Asgjë nuk
 *   humbet dhe historia nuk e merr dy herë;
 * - 'replace': i njëjti ekran me një fletë tjetër, që ajo e re ia zë vendin;
 * - 'push': një ekran tjetër, ose i njëjti ekran për një ditë tjetër (`?data=`), sepse prekja vlen për sot.
 */
export function openStep(here: { pathname: string; search: string }, route: string): 'stay' | 'replace' | 'push' {
  const [pathname, query] = route.split('?')
  const now = new URLSearchParams(here.search)
  const wanted = new URLSearchParams(query)
  if (here.pathname !== pathname || now.get('data') !== wanted.get('data')) return 'push'
  if ([...wanted.keys()].every((key) => now.has(key))) return 'stay'
  return here.search ? 'replace' : 'push'
}
