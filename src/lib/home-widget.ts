import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import type { HomeWidgetPort, OpenAction } from '@/widget/widget-sync'
import type { WidgetTap } from '@/widget/widget-data'
import type { WidgetSnapshot } from '@/widget/widget-state'

// Plugin-i lokal i widget-it "Vrull sot" (V155): android/app/src/main/java/al/traininghub/app/HomeWidgetPlugin.java.
// "Uji dhe proteina" (V255) vizatohet nga e njëjta pamje dhe e njëjta radhë.
// Telefoni ruan pamjen dhe radhën e gotave te SharedPreferences ("vrull_widget"), që widget-i të vizatohet dhe "+250 ml"
// të punojë edhe kur procesi është vrarë (HomeWidgetProvider.java).

interface HomeWidgetPlugin {
  /** Ruan pamjen, heq nga radha gotat e zbatuara dhe vizaton çdo widget, në një hap. */
  update(options: { snapshot: WidgetSnapshot; ack: string[] }): Promise<void>
  pending(): Promise<{ taps: WidgetTap[] }>
  /** Butoni i widget-it ("start", "resume", "open", "nutrition") ose shkurtorja (V193) që u prek, një herë; null kur s'ka. */
  consumeOpen(): Promise<{ action: OpenAction | null }>
  addListener(event: 'action' | 'open', listener: () => void): Promise<PluginListenerHandle>
}

const HomeWidget = registerPlugin<HomeWidgetPlugin>('HomeWidget')

const listen = (event: 'action' | 'open', listener: () => void) => {
  const handle = HomeWidget.addListener(event, listener)
  return () => void handle.then((value) => value.remove()).catch(() => undefined)
}

export const nativeHomeWidget: HomeWidgetPort = {
  update: (snapshot, ack) => HomeWidget.update({ snapshot, ack }),
  pending: async () => (await HomeWidget.pending()).taps,
  onTap: (listener) => listen('action', listener),
  consumeOpen: async () => (await HomeWidget.consumeOpen()).action,
  onOpen: (listener) => listen('open', listener),
}
