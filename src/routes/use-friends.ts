import { type Dispatch, type SetStateAction, useEffect, useState } from 'react'
import { friendsRemote, store } from '@/data/app-data'
import { cachedFriends, type FriendsView, loadFriends } from '@/data/friends'
import type { I18n } from '@/i18n'

// Java e miqve për të tre ekranet e saj (V180): kopja e fundit e telefonit del menjëherë, leximi nga serveri e zëvendëson
// sapo vjen. `read` thotë nëse leximi mbaroi, që ekrani të dallojë "po lexoj" nga "serveri nuk përgjigjet".

export function useFriends(userId: string | null | undefined): { view: FriendsView | null; read: boolean; setView: Dispatch<SetStateAction<FriendsView | null>> } {
  const [view, setView] = useState<FriendsView | null>(() => {
    const cached = userId ? cachedFriends(store, userId) : null
    return cached?.source === 'cached' ? cached : null
  })
  const [read, setRead] = useState(false)
  useEffect(() => {
    if (!userId) return
    let alive = true
    void loadFriends(friendsRemote, store, userId).then((next) => {
      if (!alive) return
      setView(next)
      setRead(true)
    })
    return () => {
      alive = false
    }
  }, [userId])
  return { view, read, setView }
}

/** Rreshti mbi kopjen e fundit: po lexohet, pa internet, ose serveri nuk përgjigjet, me datën e kopjes kur dihet. */
export function cachedNote({ t, fmt }: I18n, view: FriendsView, read: boolean): string {
  if (!read) return t('server.friends.reading')
  if (!view.readAt) return t(navigator.onLine ? 'server.noAnswer' : 'friends.cached')
  return t(navigator.onLine ? 'server.friends.cached' : 'server.friends.offlineCached', { date: fmt.date(new Date(view.readAt), { weekday: false }) })
}
