import { createBrowserRouter, RouterProvider } from 'react-router'
import { LogoIntro } from '@/components/layout/logo-intro'
import { store } from '@/data/app-data'
import { liveSessions } from '@/data/session-days'
import { localDate } from '@/lib/calendar'
import { installPageMotion } from '@/lib/page-motion'
import { routes } from '@/router'

const router = createBrowserRouter(routes)
// Kalimet mes faqeve: para `RouterProvider`, që drejtimi të vendoset para fotografimit të faqes.
installPageMotion(router)

/** Një stërvitje e nisur sot: hapja vjen nga njoftimi i seancës ose kthimi te seti, pa logon (V141). */
async function sessionOpen() {
  const user = store.userId()
  if (!user) return false
  const sessions = await liveSessions(store, await store.where('workout_sessions', 'date', localDate(new Date())))
  return sessions.some((row) => row.status === 'in_progress' && row.user_id === user)
}

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      <LogoIntro sessionOpen={sessionOpen} />
    </>
  )
}
