import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { workoutMinutes } from '@/program/week-plan'

// "Përshtate për sot" (V181) në ekran: nga Sot para nisjes, dhe nga lista e ushtrimeve të seancës së hapur. Shortcut to
// Size, java 0, dita e parë; e hënë 7 dhjetor 2026, 18:00.

const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, prompt: false }))
vi.mock('@/lib/webgl', () => ({ webglAvailable: () => false }))
vi.mock('@/lib/rest-alarm', () => ({ prepareRestNotifications: async () => {}, restNotificationsPrompt: async () => data.prompt, restFinishedInApp: async () => {} }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, updater: {}, useAppUpdate: () => ({ status: 'idle' }), useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function open(path = '/') {
  const [{ TodayPage }, { SessionPage }] = await Promise.all([import('./today'), import('./session')])
  const router = createMemoryRouter(
    [
      { path: '/', element: <TodayPage /> },
      { path: '/seanca', element: <SessionPage /> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const plan = async () => (await (await import('@/data/training')).trainingSnapshot(data.store))!.plan.slots

describe('"Përshtate për sot" (V181)', () => {
  beforeEach(async () => {
    localStorage.clear()
    data.prompt = false
    const { createDatabase } = await import('@/data/db')
    const { createLocalStore } = await import('@/data/store')
    const { completeOnboarding } = await import('@/data/profile')
    data.store = createLocalStore(createDatabase(`adapt-screen-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 11, 7, 18, 0) })
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.store.now())
  })
  afterEach(() => {
    cleanup()
    language.set('sq')
  })

  it('nga Sot: "30 min" tregon çfarë ndryshon, "Fillo kështu" nis seancën e përshtatur, dhe mbrapa kthen te Sot', async () => {
    const user = userEvent.setup()
    const before = await plan()
    const router = await open()
    await user.click(await screen.findByRole('button', { name: 'Përshtate për sot' }))
    const sheet = await screen.findByRole('dialog', { name: 'Përshtate për sot' })
    expect(await within(sheet).findByText('Zgjidh sipër çfarë është ndryshe sot.')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Fillo stërvitjen' })).toBeEnabled()
    await user.click(within(within(sheet).getByRole('group', { name: 'Sa kohë ke' })).getByRole('button', { name: /^30\smin$/ }))
    expect(within(sheet).getByText(new RegExp(`^Nga ${workoutMinutes(before)} në (25|30) minuta$`))).toBeInTheDocument()
    expect(within(sheet).getByText('Sot jo:')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Fillo kështu' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    expect(workoutMinutes(await plan())).toBeLessThanOrEqual(30)
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.location.search).toBe('')
  })

  it('me fletën e njoftimeve para nisjes së parë përshtatja nuk humbet', async () => {
    data.prompt = true
    const user = userEvent.setup()
    const router = await open()
    await user.click(await screen.findByRole('button', { name: 'Përshtate për sot' }))
    const sheet = await screen.findByRole('dialog', { name: 'Përshtate për sot' })
    await user.click(await within(sheet).findByRole('button', { name: /^20\smin$/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Fillo kështu' }))
    const ask = await screen.findByRole('dialog', { name: 'Njoftimi i pushimit' })
    expect(screen.getAllByRole('dialog')).toEqual([ask])
    await user.click(within(ask).getByRole('button', { name: 'Jo tani, fillo pa to' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/seanca'))
    expect(workoutMinutes(await plan())).toBeLessThanOrEqual(20)
    await router.navigate(-1)
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/'))
  })

  it('te seanca: supi që dhemb ndërron shtypjen, rreshti e thotë, dhe "Kthe planin e plotë" e zhbën', async () => {
    const user = userEvent.setup()
    const { startWorkout } = await import('@/data/training')
    await startWorkout(data.store)
    const before = (await plan()).map((slot) => [slot.exerciseId, slot.sets])
    await open('/seanca')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    const openAdapt = async () => {
      await user.click(screen.getByRole('button', { name: /^Ushtrimet e seancës/ }))
      await user.click(await within(screen.getByRole('dialog', { name: 'Ushtrimet e sotme' })).findByRole('button', { name: /^Përshtate për sot/ }))
      return screen.findByRole('dialog', { name: 'Përshtate për sot' })
    }
    let sheet = await openAdapt()
    const apply = await within(sheet).findByRole('button', { name: 'Përshtate' })
    expect(apply).toBeDisabled()
    const pain = within(sheet).getByRole('group', { name: 'Diçka të dhemb' })
    // Një vend që stërvitja e sotme nuk e ngarkon: thuhet, jo një buton që nuk bën gjë.
    await user.click(within(pain).getByRole('button', { name: 'Supi' }))
    expect(within(sheet).getByText(/^Hiqen ose ndërrohen ushtrimet që e ngarkojnë\. Ndal nëse dhemb/)).toBeInTheDocument()
    expect(within(sheet).getByText(/^në vend të Bench Press/)).toBeInTheDocument()
    await user.click(apply)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Bench Press' })).not.toBeInTheDocument())
    expect(screen.getByText('Vetëm sot')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Ushtrimet e seancës/ }))
    expect(await within(screen.getByRole('dialog', { name: 'Ushtrimet e sotme' })).findByRole('button', { name: /^Përshtate për sot\s*Supi/ })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    sheet = await openAdapt()
    expect(await within(sheet).findByRole('button', { name: 'Supi' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(sheet).getByRole('button', { name: 'Kthe planin e plotë' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    expect((await plan()).map((slot) => [slot.exerciseId, slot.sets])).toEqual(before)
  })

  it('te seanca me sete të bëra: kur nuk mbetet asgjë, fleta thotë ta mbyllësh me ato që bëre', async () => {
    const user = userEvent.setup()
    const { saveSet, startWorkout } = await import('@/data/training')
    const sessionId = await startWorkout(data.store)
    const slots = await plan()
    // Mbetet vetëm shtypja me një set të bërë: supi që dhemb e mbyll me të.
    await saveSet(data.store, { sessionId, slot: slots[0], setNumber: 1, weightKg: 60, reps: 10 })
    for (const slot of slots.slice(1)) for (let setNumber = 1; setNumber <= slot.sets; setNumber++) await saveSet(data.store, { sessionId, slot, setNumber, weightKg: 20, reps: 12 })
    await open('/seanca')
    await user.click(await screen.findByRole('button', { name: /^Ushtrimet e seancës/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Ushtrimet e sotme' })).findByRole('button', { name: /^Përshtate për sot/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Përshtate për sot' })
    await user.click(await within(sheet).findByRole('button', { name: 'Supi' }))
    expect(within(sheet).getByRole('status')).toHaveTextContent('Me këto zgjedhje nuk mbetet asnjë ushtrim tjetër. Hiq një nga ato që të dhembin, ose mbyll stërvitjen me setet e bëra.')
    expect(within(sheet).getByRole('button', { name: 'Përshtate' })).toBeDisabled()
  })

  it('anglisht, dhe një dhimbje që stërvitja e sotme nuk e ngarkon', async () => {
    language.set('en')
    const user = userEvent.setup()
    await open()
    await user.click(await screen.findByRole('button', { name: 'Adjust for today' }))
    const sheet = await screen.findByRole('dialog', { name: 'Adjust for today' })
    await user.click(await within(sheet).findByRole('button', { name: 'Knee' }))
    expect(within(sheet).getByText('With these choices the workout stays as planned.')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Start workout' })).toBeEnabled()
  })

  it('pranë butonit ndryshimet thuhen me emra dhe çojnë te pjesa e plotë (V217)', async () => {
    const user = userEvent.setup()
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView')
    await open()
    await user.click(await screen.findByRole('button', { name: 'Përshtate për sot' }))
    const sheet = await screen.findByRole('dialog', { name: 'Përshtate për sot' })
    await user.click(within(await within(sheet).findByRole('group', { name: 'Diçka të dhemb' })).getByRole('button', { name: 'Supi' }))
    const summary = within(sheet).getByRole('button', { name: /Të ndërruara|I ndërruar|[Mm]e më pak sete|Sot jo:/ })
    expect(summary).toHaveClass('min-h-touch')
    await user.click(summary)
    expect(scrolled.mock.contexts.at(-1)).toBe(within(sheet).getByRole('region', { name: 'Çfarë ndryshon' }))
    expect(sheet.contains(document.activeElement)).toBe(true)
    scrolled.mockRestore()
  })
})
