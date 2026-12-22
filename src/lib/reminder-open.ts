import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { store } from '@/data/app-data'
import { currentFoodDate } from '@/data/nutrition'
import { reminderRoute } from '@/reminders/plan'
import { reminderOpen } from './reminders-native'

// Prekja e një njoftimi (V43, V176a): app-i hap vendin e tij (`reminderRoute`), në
// nisje (app-i i mbyllur), kur njoftimi vjen me app-in të hapur dhe kur kthehet në plan të parë.
// Plugin-i e mban çelësin deri sa JS-i ta marrë një herë (RemindersPlugin.consumeOpen). Vetëm në telefon.

export function useReminderOpen(ready: boolean) {
  const navigate = useNavigate()
  useEffect(() => {
    if (!ready || !Capacitor.isNativePlatform()) return
    const open = async () => {
      const key = await reminderOpen.consume()
      // Dita e ushqimit (V46) lexohet vetëm kur rruga varet prej saj: njoftimi i një dite tjetër hap ditën e vet.
      const today = key && /^(meal|supplements|water)\|/.test(key) ? await currentFoodDate(store, store.now()) : null
      const route = reminderRoute(key, today)
      if (route) navigate(route)
    }
    const stop = reminderOpen.listen(() => void open().catch(() => undefined))
    void open().catch(() => undefined)
    const resume = App.addListener('resume', () => void open().catch(() => undefined))
    return () => {
      stop()
      void resume.then((handle) => handle.remove())
    }
  }, [ready, navigate])
}
