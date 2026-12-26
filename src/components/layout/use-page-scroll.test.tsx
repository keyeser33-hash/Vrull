import { act, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { PageGate, useGatePart } from './page-gate'
import { RESTORE_LIMIT_MS, usePageScroll } from './use-page-scroll'

// Vala 25, R5 (V225d): "mbrapa" kthen te rreshti i prekur. jsdom s'ka paraqitje: lartësia e dokumentit dhe
// lëvizja e dritares jepen këtu, dhe `scrollTo` pritet te fundi i dokumentit si te shfletuesi.
const page = { y: 0, height: 4000 }

function scrollWindow(y: number) {
  page.y = y
  fireEvent.scroll(window)
}

const gate = vi.hoisted(() => ({ settle: () => {} }))
function Slow() {
  const [settled, setSettled] = useState(false)
  gate.settle = () => setSettled(true)
  useGatePart(settled)
  return <p>Pjesa</p>
}

function Shell() {
  usePageScroll()
  return <Outlet />
}

function renderApp() {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          { path: '/progresi', element: <p>Progresi</p> },
          { path: '/matja', element: <p>Matja</p> },
          { path: '/porta', element: <PageGate skeleton={<p>Skeleti</p>}><Slow /></PageGate> },
        ],
      },
      { path: '/seanca', element: <p>Seanca</p> },
    ],
    { initialEntries: ['/progresi'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const frames = (ms = 100) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('usePageScroll', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
    page.y = 0
    page.height = 4000
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => page.y)
    vi.spyOn(window, 'scrollTo').mockImplementation(((_x: number, y: number) => {
      page.y = Math.max(0, Math.min(y, page.height - window.innerHeight))
    }) as typeof window.scrollTo)
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => page.height)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('një faqe e re nis nga kreu, dhe "mbrapa" kthen te vendi i lënë, edhe dy hapa', async () => {
    const router = renderApp()
    scrollWindow(1232)
    await act(() => router.navigate('/matja'))
    expect(page.y).toBe(0)
    scrollWindow(300)
    await act(() => router.navigate('/porta'))
    act(() => gate.settle())
    await act(() => router.navigate(-1))
    await frames()
    expect(page.y).toBe(300)
    await act(() => router.navigate(-1))
    await frames()
    expect(page.y).toBe(1232)
  })

  it('pret sa dokumenti të jetë mjaft i lartë', async () => {
    const router = renderApp()
    scrollWindow(2676)
    await act(() => router.navigate('/matja'))
    page.height = 900
    await act(() => router.navigate(-1))
    await frames(200)
    expect(page.y).toBe(0)
    page.height = 4000
    await frames()
    expect(page.y).toBe(2676)
  })

  it('pas kufirit të kohës shkon sa mundet dhe nuk lëviz më', async () => {
    const router = renderApp()
    scrollWindow(2676)
    await act(() => router.navigate('/matja'))
    page.height = 1500
    await act(() => router.navigate(-1))
    await frames(RESTORE_LIMIT_MS + 100)
    expect(page.y).toBe(1500 - window.innerHeight)
    page.height = 4000
    await frames(500)
    expect(page.y).toBe(1500 - window.innerHeight)
  })

  it.each(['pointerDown', 'touchStart', 'wheel', 'keyDown'] as const)('ndalet sapo njeriu lëviz vetë (%s)', async (event) => {
    const router = renderApp()
    scrollWindow(1000)
    await act(() => router.navigate('/matja'))
    page.height = 900
    await act(() => router.navigate(-1))
    fireEvent[event](window)
    page.height = 4000
    await frames(500)
    expect(page.y).toBe(0)
  })

  it('me portë pret që faqja të mbushet, edhe kur skeleti e ka lartësinë', async () => {
    const router = renderApp()
    await act(() => router.navigate('/porta'))
    act(() => gate.settle())
    scrollWindow(700)
    await act(() => router.navigate('/matja'))
    await act(() => router.navigate(-1))
    await frames(RESTORE_LIMIT_MS + 200)
    expect(page.y).toBe(0)
    act(() => gate.settle())
    await frames()
    expect(page.y).toBe(700)
  })

  it('një fletë (?parametër) nuk e lëviz faqen, as kur hapet as kur mbyllet', async () => {
    const router = renderApp()
    scrollWindow(640)
    vi.mocked(window.scrollTo).mockClear()
    await act(() => router.navigate('/progresi?pesha=1'))
    expect(page.y).toBe(640)
    await act(() => router.navigate(-1))
    await frames()
    expect(window.scrollTo).not.toHaveBeenCalled()
    // Nga fleta te një faqe dhe mbrapa: vendi është ai nën fletë.
    await act(() => router.navigate('/progresi?pesha=1'))
    await act(() => router.navigate('/matja'))
    await act(() => router.navigate(-1))
    await frames()
    expect(page.y).toBe(640)
  })

  it('edhe kur app-i del jashtë kornizës dhe kthehet', async () => {
    const router = renderApp()
    scrollWindow(1100)
    await act(() => router.navigate('/seanca'))
    page.y = 0
    await act(() => router.navigate(-1))
    await frames()
    expect(page.y).toBe(1100)
    expect(window.history.scrollRestoration).toBe('manual')
  })

  it('"mbrapa" dhe menjëherë një `replace` i së njëjtës faqe: kthimi vazhdon (kutia e AI-së)', async () => {
    const router = renderApp()
    scrollWindow(274)
    await act(() => router.navigate('/matja'))
    page.height = 300
    await act(() => router.navigate(-1))
    await act(() => router.navigate('/progresi', { replace: true, state: { boxed: 1 } }))
    page.height = 4000
    await frames()
    expect(page.y).toBe(274)
  })

  it('një `replace` te një faqe tjetër nis nga kreu', async () => {
    const router = renderApp()
    scrollWindow(616)
    await act(() => router.navigate('/matja', { replace: true }))
    expect(page.y).toBe(0)
  })

  it('kur lista u shkurtua pak, nuk pritet kufiri: shkon te fundi i ri', async () => {
    const router = renderApp()
    scrollWindow(2802)
    await act(() => router.navigate('/matja'))
    page.height = 2781 + window.innerHeight
    await act(() => router.navigate(-1))
    await frames(250)
    expect(page.y).toBe(2781)
  })
})
