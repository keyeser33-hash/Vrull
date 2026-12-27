import { Capacitor } from '@capacitor/core'
import type { LocalStore } from '@/data/store'
import { closeForgottenSessions } from '@/data/training'
import { drainSessionActions, type RestControl, type SessionNotificationPort } from './session-notification'

// Mbyllja e seancës së harruar (V97a) me radhën native përpara (V247): setet e ruajtura nga njoftimi ose ora
// hyjnë në bazë para se seanca të mbyllet. E vetmja rrugë e app-it drejt `closeForgottenSessions`.

/** `port` null jashtë telefonit: s'ka radhë. */
export async function closeForgottenAfterDrain(
  store: LocalStore,
  port: SessionNotificationPort | null,
  rest: (sessionId: string) => RestControl,
): Promise<void> {
  const keep = new Set<string>()
  if (port) {
    try {
      await drainSessionActions(store, port, { rest })
      for (const action of await port.pending()) if (action.type === 'save') keep.add(action.sessionId)
    } catch {
      // Radha nuk u lexua: pa ditur çfarë pret aty, asgjë nuk mbyllet këtë herë.
      return
    }
  }
  await closeForgottenSessions(store, keep)
}

export const onPhone = <T>(port: T): T | null => (Capacitor.isNativePlatform() ? port : null)
