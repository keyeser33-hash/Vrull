import { act, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import * as data from '@/data/app-data'
import { language } from '@/i18n/language'
import { appRoutes as routes } from '@/router'

// Store-i i provës: mbi bazën e app-it, me përdorues dhe orë të fiksuar (shkrimet duan përdorues).
const NOW = new Date('2026-12-17T10:30:00.000Z').getTime()
const hoisted = vi.hoisted(() => ({ store: null as unknown as import('@/data/store').LocalStore }))
vi.mock('@/data/app-data', async () => {
  const actual = await vi.importActual<typeof import('@/data/app-data')>('@/data/app-data')
  const { createLocalStore } = await import('@/data/store')
  hoisted.store = createLocalStore(actual.db, { userId: () => 'u1', now: () => new Date('2026-12-17T10:30:00.000Z') })
  return { ...actual, store: hoisted.store, useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(hoisted.store) }
})
const store = { put: (...args: Parameters<typeof hoisted.store.put>) => hoisted.store.put(...args) }

// Rripi i seancës së hapur (V148) te korniza: del me seancë të hapur dhe numëron pushimin nga localStorage.
function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return render(<RouterProvider router={router} />)
}

async function openSession(id: string, patch: Record<string, unknown> = {}) {
  // Rripi tregon vetëm seancën që hap `/seanca`: ajo e treguesit të programit aktiv.
  const at = { run: 1, block_id: 'b1', week: 1, day_id: `day-${id}` }
  await store.put('programs', { id: 'p1', name: 'P' })
  await store.put('user_settings', { id: 'settings', active_program_id: 'p1' })
  await store.put('program_state', { id: 'state', program_id: 'p1', ...at })
  await store.put('program_blocks', { id: 'b1', program_id: 'p1', name: 'Faza 1', weeks: 4, position: 1 })
  await store.put('program_days', { id: `day-${id}`, program_id: 'p1', name: 'Gjoks, triceps, pulpa', position: 1 })
  await store.put('workout_sessions', { id, status: 'in_progress', started_at: '2026-12-17T10:00:00.000Z', program_id: 'p1', ...at, ...patch })
}

const strip = () => document.querySelector('[data-session-strip]')

describe('rripi i seancës së hapur', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    window.localStorage.clear()
    for (const table of ['workout_sessions', 'program_blocks', 'program_days', 'programs', 'program_state', 'user_settings'] as const) await data.db[table].clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    act(() => language.set('sq'))
  })

  it('pa seancë të hapur nuk del', async () => {
    renderAt('/progresi')
    await screen.findByRole('heading', { level: 1, name: 'Progresi' })
    expect(strip()).toBeNull()
  })

  it('me seancë të hapur: minutat, emri i ditës dhe lidhja te /seanca', async () => {
    await openSession('s-open')
    renderAt('/progresi')
    const link = await screen.findByRole('link', { name: /Seanca e hapur/ })
    expect(link).toHaveAttribute('href', '/seanca')
    expect(link).toHaveAttribute('aria-label', 'Seanca e hapur. Gjoks, triceps, pulpa. nisur 30 min më parë. Vazhdo')
    expect(within(link).getByText('30 min')).toBeInTheDocument()
    expect(within(link).getByText('Vazhdo')).toBeInTheDocument()
    expect(document.documentElement.innerHTML).toContain('--session-strip: 56px')
  })

  it('pa asnjë set prej më shumë se 12 orësh nuk del; me një set po', async () => {
    await openSession('s-old', { started_at: '2026-12-16T10:00:00.000Z' })
    const view = renderAt('/progresi')
    await screen.findByRole('heading', { level: 1, name: 'Progresi' })
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    expect(strip()).toBeNull()
    view.unmount()
    await store.put('set_logs', { id: 'set-old', session_id: 's-old', slot_id: null, exercise_id: 'e1', set_number: 1, weight_kg: 50, reps: 5, logged_at: '2026-12-17T10:20:00.000Z' })
    renderAt('/progresi')
    expect(await screen.findByRole('link', { name: /Seanca e hapur/ })).toBeInTheDocument()
    await data.db.set_logs.clear()
  })

  it('pushimi që numëron del nga localStorage, me m:ss', async () => {
    await openSession('s-rest')
    window.localStorage.setItem('th:rest:s-rest', JSON.stringify({ endsAt: NOW + 83_000, totalSeconds: 90, body: '' }))
    renderAt('/')
    const link = await screen.findByRole('link', { name: /Pushimi, mbeten 1:23/ })
    expect(within(link).getByText('Pushimi')).toBeInTheDocument()
    expect(within(link).getByText('1:23')).toBeInTheDocument()
  })

  it('pushimi i mbaruar kthen rripin te "Seanca e hapur"', async () => {
    await openSession('s-done')
    window.localStorage.setItem('th:rest:s-done', JSON.stringify({ endsAt: NOW - 1000, totalSeconds: 90, body: '' }))
    renderAt('/')
    const link = await screen.findByRole('link', { name: /Seanca e hapur/ })
    expect(within(link).getByText('30 min')).toBeInTheDocument()
  })

  // /seanca nuk është këtu: pa program aktiv faqja e seancës kthen te Sot (ku rripi del me të drejtë), dhe nën ngarkesë
  // kjo ndodhte para kontrollit (CI e 0.53.0). Seanca është jashtë kornizës: prova më poshtë e kontrollon te rrugët.
  it.each(['/cilesimet', '/programi/editori/p1'])('%s: nuk del pa tab-bar', async (path) => {
    await openSession('s-hidden')
    renderAt(path)
    await screen.findByRole('main').catch(() => null)
    await act(async () => {})
    expect(strip()).toBeNull()
  })

  it('/seanca dhe mbyllja janë jashtë kornizës, ndaj rripi nuk del atje', () => {
    const screens = routes[0].children ?? []
    const shell = screens.find((route) => route.path === '/')
    const inShell = (shell?.children ?? []).map((route) => route.path)
    expect(inShell.some((path) => path?.startsWith('seanca'))).toBe(false)
    expect(screens.map((route) => route.path)).toEqual(expect.arrayContaining(['/seanca', '/seanca/mbyllja/:sessionId']))
  })

  it('zhduket kur seanca mbyllet', async () => {
    await openSession('s-close')
    renderAt('/progresi')
    await screen.findByRole('link', { name: /Seanca e hapur/ })
    await act(async () => {
      await store.put('workout_sessions', { id: 's-close', status: 'completed' })
    })
    await vi.waitFor(() => expect(strip()).toBeNull())
  })

  it('në anglisht', async () => {
    await openSession('s-en')
    window.localStorage.setItem('th:rest:s-en', JSON.stringify({ endsAt: NOW + 45_000, totalSeconds: 90, body: '' }))
    renderAt('/')
    act(() => language.set('en'))
    const link = await screen.findByRole('link', { name: /Rest, 0:45 left/ })
    expect(within(link).getByText('Rest')).toBeInTheDocument()
    expect(within(link).getByText('Continue')).toBeInTheDocument()
  })
})
