import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { friendsRemote, store } from '@/data/app-data'
import { cachedFriends, type FriendsView, loadFriends } from '@/data/friends'
import { onSynced } from '@/data/server-state'
import type { I18n } from '@/i18n'
import { useOnline } from '@/lib/use-online'

// Java e miqve për të tre ekranet e saj (V180): kopja e fundit e telefonit del menjëherë, leximi nga serveri e zëvendëson
// sapo vjen. `read` thotë nëse leximi mbaroi, që ekrani të dallojë "po lexoj" nga "serveri nuk përgjigjet". Kopja nuk mbetet
// kur serveri kthehet: rrjeti që vjen dhe një sinkronizim i mbaruar mirë e lexojnë javën përsëri.

export interface Friends {
  view: FriendsView | null
  read: boolean
  /** Lexon përsëri; me `name`, kur përdoruesi sapo e vuri ose e ndryshoi emrin. */
  reload: (name?: string) => Promise<void>
  /** Ndryshon pamjen para përgjigjes së serverit ("Bravo"). */
  change: (update: (view: FriendsView) => FriendsView) => void
}

export function useFriends(userId: string | null | undefined): Friends {
  const [view, setView] = useState<FriendsView | null>(() => {
    const cached = userId ? cachedFriends(store, userId) : null
    return cached?.source === 'cached' ? cached : null
  })
  const [read, setRead] = useState(false)
  // `back`: serveri u kthye ndërsa një lexim ishte në punë; nëse ai dështon, provohet edhe një herë.
  const state = useRef({ ticket: 0, running: false, live: false, back: false })

  const load = useCallback(
    async function load(name?: string): Promise<void> {
      if (!userId) return
      const now = state.current
      const ticket = ++now.ticket
      now.running = true
      now.back = false
      const next = await loadFriends(friendsRemote, store, userId, name)
      // Vetëm leximi i nisur i fundit vlen: një më i vjetër që vonohet nuk e kthen ekranin pas.
      if (ticket !== now.ticket) return
      now.running = false
      now.live = next.source === 'live'
      setView(next)
      if (!now.live && now.back) return load()
      setRead(true)
    },
    [userId],
  )
  const reload = useCallback(
    (name?: string) => {
      setRead(false)
      return load(name)
    },
    [load],
  )

  useEffect(() => {
    const now = state.current
    void load()
    const again = () => {
      if (now.running) now.back = true
      else void reload()
    }
    // Java e lexuar nuk rilexohet pas çdo sinkronizimi: vetëm kopja e priste serverin.
    const stop = onSynced(() => {
      if (now.running || !now.live) again()
    })
    window.addEventListener('online', again)
    return () => {
      now.ticket++
      stop()
      window.removeEventListener('online', again)
    }
  }, [load, reload])

  const change = useCallback((update: (view: FriendsView) => FriendsView) => setView((current) => current && update(current)), [])
  // Rrjeti bie me faqen hapur (V225i): java e lexuar bëhet kopje menjëherë, që butonat të presin.
  const online = useOnline()
  const shown = useMemo(
    () => (view?.source === 'live' && !online && userId ? { ...view, source: 'cached' as const, readAt: cachedFriends(store, userId).readAt } : view),
    [view, online, userId],
  )
  return { view: shown, read, reload, change }
}

/** Rreshti mbi kopjen e fundit: po lexohet, pa internet, duhet hyrë përsëri, ose serveri nuk përgjigjet, me datën e kopjes kur dihet. */
export function cachedNote({ t, fmt }: I18n, view: FriendsView, read: boolean, online: boolean): string {
  if (!read) return t('server.friends.reading')
  if (!view.readAt) return t(!online ? 'friends.cached' : view.signedOut ? 'server.signedOut' : 'server.noAnswer')
  return t(!online ? 'server.friends.offlineCached' : view.signedOut ? 'server.friends.signedOutCached' : 'server.friends.cached', { date: fmt.date(new Date(view.readAt), { weekday: false }) })
}
