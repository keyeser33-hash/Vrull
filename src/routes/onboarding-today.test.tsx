import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { OnboardingPage } from './onboarding'

// V152: pas hapave të parë me "Të miat", Sot (leximi që nis sapo porta kalon) tregon objektivat personale, jo
// totalet e Jimit të shkallëzuara. Ora e fiksuar (MESIMET, clock-guard).
const data = vi.hoisted(() => ({ store: null as unknown }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  data.store = createLocalStore(createDatabase(`onboarding-today-${crypto.randomUUID()}`), {
    userId: () => '11111111-1111-4111-8111-111111111111',
  })
  return { store: data.store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(data.store as never) }
})

describe('hapat e parë dhe Sot', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-18T12:30:00'))
  })
  afterAll(() => vi.useRealTimers())

  it('Sot lexon objektivat personale që nga leximi i parë pas portës', async () => {
    const { todayView } = await import('@/data/today')
    const { nutritionDay, currentFoodDate } = await import('@/data/nutrition')
    const store = data.store as Parameters<typeof todayView>[0]
    // Si porta: sapo profili është i plotësuar, Sot e lexon; leximi i parë pas portës është ai që ndahet nga rileximet.
    const reads: { kcal: number | null; protein: number | null }[] = []
    let gateOpen = false
    store.subscribe(() => {
      void (async () => {
        const settings = (await store.all('user_settings'))[0]
        if (!settings?.onboarded_at) return
        const first = !gateOpen
        gateOpen = true
        if (!first) return
        const view = await todayView(store)
        reads.push({ kcal: view.food.targetKcal, protein: view.food.targetProteinG })
      })()
    })

    const router = createMemoryRouter([{ path: '/fillimi', element: <OnboardingPage /> }, { path: '/', element: <h1>Sot</h1> }], { initialEntries: ['/fillimi'] })
    render(<RouterProvider router={router} />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Pesha sot'), '88')
    await user.click(screen.getByRole('button', { name: 'Burrë' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Mesatar' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.type(screen.getByLabelText('Viti i lindjes'), '1996')
    await user.type(screen.getByLabelText('Gjatësia, cm'), '185')
    await user.click(screen.getByRole('radio', { name: /^Lëviz pak/ }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Vazhdo' }))
    await user.click(screen.getByRole('button', { name: 'Fillo programin' }))

    await vi.waitFor(() => expect(reads).toHaveLength(1))
    const final = await nutritionDay(store, await currentFoodDate(store, store.now()), store.now())
    expect(final.targetsSource).toBe('personal')
    expect(reads[0]).toEqual({ kcal: Math.round(final.targets!.kcal), protein: Math.round(final.targets!.proteinG) })
  })
})
