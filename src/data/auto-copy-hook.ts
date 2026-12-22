import { App } from '@capacitor/app'
import { useEffect } from 'react'
import { copyFiles } from '@/lib/copy-files'
import { localDate } from '@/lib/calendar'
import { currentUserId, db, store } from './app-data'
import { AUTO_COPY_KEY, AUTO_COPY_OFF_KEY, type CopyState, createAutoCopy } from './auto-copy'
import { onDayClosed } from './day-closed'
import { buildExport } from './export'
import { onTrainingSaved } from './training-saved'

// Kopja automatike në app (V165): pas "Mbyll stërvitjen" dhe kardios, pas "U krye" te "Mbyll ditën", dhe në hapjen e
// parë të një dite (nisja dhe kthimi në plan të parë). Vetëm me `writeDevice`, pa `store.subscribe`: gjendja e kopjes
// është vetë një `writeDevice`, ndaj një dëgjim i store-it do të bënte cikël.

/** Pas ngjarjes kopja pret pak, që shkrimi të mos ngadalësojë ekranin. */
export const COPY_DELAY_MS = 5000

const lastCopy = async () => ((await store.readDevice(AUTO_COPY_KEY)) as CopyState | undefined) ?? null

const autoCopy = createAutoCopy({
  files: copyFiles,
  build: () => buildExport(db, { version: __APP_VERSION__, userId: currentUserId(), now: () => store.now() }),
  now: () => store.now(),
  userId: () => currentUserId(),
  setting: async () => ({ off: (await store.readDevice(AUTO_COPY_OFF_KEY)) === true, last: await lastCopy() }),
  remember: (state) => store.writeDevice(AUTO_COPY_KEY, state),
})

/** "Ruaj një kopje tani": shkruan edhe me çelësin fikur. */
export const copyNow = () => autoCopy.copy({ manual: true })

/** A mungon kopja e sotme për përdoruesin e hyrë. */
async function dueToday() {
  const last = await lastCopy()
  return !last?.at || last.userId !== currentUserId() || localDate(new Date(last.at)) !== localDate(store.now())
}

export function useAutoCopy(ready: boolean) {
  useEffect(() => {
    if (!ready) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void autoCopy.copy(), COPY_DELAY_MS)
    }
    const daily = () =>
      void dueToday()
        .then((due) => {
          if (due) later()
        })
        .catch(() => {})
    daily()
    const stopTraining = onTrainingSaved((event) => {
      if (event.kind !== 'removed') later()
    })
    const stopDay = onDayClosed(later)
    const resume = App.addListener('resume', daily)
    return () => {
      clearTimeout(timer)
      stopTraining()
      stopDay()
      void resume.then((handle) => handle.remove())
    }
  }, [ready])
}
