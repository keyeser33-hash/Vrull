import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { NutritionDay } from '@/data/nutrition'
import { AskDock } from './ask-dock'

// Enter para përgjigjes së kërkimit (V206): e pret, por jo më shumë se rreth 1 s; pastaj kutia.
const data = vi.hoisted(() => ({ finds: (() => new Promise<boolean>(() => undefined)) as () => Promise<boolean> }))
vi.mock('@/catalog/use-catalog', () => ({ commonFoods: async () => [] }))
vi.mock('@/data/app-data', () => ({ store: {} }))
vi.mock('@/data/ai-box', () => ({ findsDish: () => data.finds() }))
vi.mock('./use-meal-photo', () => ({ useMealPhoto: () => ({ disabled: false, open: () => undefined, input: null }) }))

const day = { date: '2026-12-09', isToday: true, meals: [], supplementHours: [], next: null } as unknown as NutritionDay

afterEach(cleanup)

async function typed(text: string) {
  const router = createMemoryRouter(
    [
      { path: '/ushqimi', element: <AskDock day={day} toast={null} onClearToast={() => undefined} /> },
      { path: '/kutia', element: null },
      { path: '/ushqimi/shto/:meal', element: null },
    ],
    { initialEntries: ['/ushqimi'] },
  )
  render(<RouterProvider router={router} />)
  await userEvent.setup().type(screen.getByRole('textbox'), text)
  return router
}

describe('AskDock: Enter para përgjigjes', () => {
  it('pa përgjigje, pas rreth 1 s hapet kutia', async () => {
    const router = await typed('byrek me kungull{Enter}')
    expect(router.state.location.pathname).toBe('/ushqimi')
    await waitFor(() => expect(router.state.location.pathname).toBe('/kutia'), { timeout: 3000 })
  })

  it('përgjigjja që vjen pas Enter-it vendos', async () => {
    data.finds = () => new Promise((resolve) => setTimeout(() => resolve(true), 200))
    const router = await typed('byrek me kungull{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ushqimi\/shto\//))
  })
})
