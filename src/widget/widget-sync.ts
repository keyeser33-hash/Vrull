import type { I18n } from '@/i18n'
import type { AppliedLog } from '@/data/reminder-actions'
import type { LocalStore } from '@/data/store'
import { applyWidgetTaps, type WidgetTap, widgetSnapshot } from './widget-data'
import { setupSnapshot, type WidgetAction, type WidgetSnapshot } from './widget-state'

// Lidhja e widget-it "Vrull sot" (V155) me telefonin, pa React: çdo rifreskim zbaton fillimisht gotat e radhës, pastaj
// i jep telefonit pamjen e re dhe id-të e zbatuara në një hap, që widget-i të mos i numërojë dy herë (pamja i ka
// tashmë te uji i ditës) dhe të mos i humbasë (radha i mban deri te ky hap).

export interface HomeWidgetPort {
  update(snapshot: WidgetSnapshot, ack: string[]): Promise<void>
  pending(): Promise<WidgetTap[]>
  /** Një "+250 ml" ndërsa app-i jeton. */
  onTap(listener: () => void): () => void
  consumeOpen(): Promise<WidgetAction | null>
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
}

/**
 * Ku hap app-in butoni kryesor i widget-it: "Vazhdo" te seanca; "Fillo" e nis stërvitjen si butoni i Sot dhe hap
 * seancën, përveç herës së parë, kur fleta e njoftimeve del te Sot; "Hap" (dhe një "Fillo" i vjetëruar, p.sh. pasi
 * stërvitja u mbyll nga telefoni tjetër) hap Sot.
 */
export async function openRoute(action: WidgetAction, deps: OpenDeps): Promise<string> {
  if (action === 'open') return '/'
  if (await deps.openSession()) return '/seanca'
  if (action === 'resume' || !(await deps.canStart())) return '/'
  if (await deps.needsRestChoice()) return '/'
  await deps.start()
  return '/seanca'
}
