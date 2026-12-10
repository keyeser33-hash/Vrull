import { createMemoryRouter, NavigationType } from 'react-router'
import { installPageMotion, morphFrom, pageMotion, type Place } from './page-motion'

// Kalimet mes faqeve (vala 1 e animacioneve, 10.12.2026; DESIGN.md › Lëvizja): tab-et zbehen, detaji hyn
// nga e djathta dhe kthehet nga e majta, rreshti rritet në faqen e vet.

const at = (pathname: string, tab: Place['tab'] = null): Place => ({ pathname, tab })

describe('pageMotion', () => {
  it('detaji hyn nga e djathta (PUSH) dhe kthehet nga e majta (POP)', () => {
    expect(pageMotion(at('/programi', 'programme'), at('/programi/biblioteka', 'programme'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/programi/biblioteka', 'programme'), at('/programi', 'programme'), NavigationType.Pop)).toBe('back')
  })

  it('drejtimi vjen nga historia, jo nga thellësia e adresës', () => {
    // /programi/a/1/d ka më shumë pjesë se /ushtrimi/x, por ushtrimi hapet më thellë.
    expect(pageMotion(at('/programi/a/1/d', 'programme'), at('/ushtrimi/x', 'programme'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/programi/a/1/d', 'programme'), NavigationType.Pop)).toBe('back')
  })

  it('nga një tab te tjetri zbehet, edhe me butonin mbrapa', () => {
    expect(pageMotion(at('/', 'today'), at('/ushqimi', 'food'), NavigationType.Push)).toBe('tab')
    expect(pageMotion(at('/ushqimi', 'food'), at('/', 'today'), NavigationType.Pop)).toBe('tab')
    // Nga thellë te një tab tjetër me tab-bar-in.
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/miqte', 'friends'), NavigationType.Push)).toBe('tab')
  })

  it('tab-i i vet nga thellë kthen mbrapa te rrënja e tij', () => {
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/programi', 'programme'), NavigationType.Push)).toBe('back')
  })

  it('zëvendësimi (tab-et e Progresit, ridrejtimet) zbehet', () => {
    expect(pageMotion(at('/progresi', 'progress'), at('/progresi/trupi', 'progress'), NavigationType.Replace)).toBe('tab')
  })

  it('e njëjta adresë (fletët me ?ndrysho=, filtrat) nuk lëviz', () => {
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/ushtrimi/x', 'programme'), NavigationType.Push)).toBe('none')
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/ushtrimi/x', 'programme'), NavigationType.Pop)).toBe('none')
  })

  it('seanca jashtë kornizës: hyn përpara, mbyllja çon te Sot me zbehje, mbrapa rrëshqet', () => {
    expect(pageMotion(at('/', 'today'), at('/seanca'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/seanca'), at('/seanca/mbyllja/s1'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/seanca/mbyllja/s1'), at('/', 'today'), NavigationType.Push)).toBe('tab')
    expect(pageMotion(at('/seanca'), at('/', 'today'), NavigationType.Pop)).toBe('back')
  })

  it('cilësimet pa tab-bar: përpara dhe mbrapa, edhe te Sot nga ku u hapën', () => {
    expect(pageMotion(at('/', 'today'), at('/cilesimet'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/cilesimet'), at('/cilesimet/pamja'), NavigationType.Push)).toBe('forward')
    expect(pageMotion(at('/cilesimet/pamja'), at('/cilesimet'), NavigationType.Pop)).toBe('back')
    expect(pageMotion(at('/cilesimet'), at('/', 'today'), NavigationType.Pop)).toBe('back')
  })

  it('mbrapa nga një detaj te rrënja e një tab-i tjetër rrëshqet mbrapa', () => {
    expect(pageMotion(at('/ushtrimi/x', 'programme'), at('/', 'today'), NavigationType.Pop)).toBe('back')
  })
})

describe('installPageMotion', () => {
  const html = document.documentElement
  const original = document.startViewTransition

  beforeEach(() => {
    // jsdom nuk ka View Transitions; mjafton që funksioni të ekzistojë.
    document.startViewTransition = vi.fn() as unknown as typeof document.startViewTransition
  })
  afterEach(() => {
    document.startViewTransition = original
    delete html.dataset.nav
    html.removeAttribute('data-nav-bar')
  })

  const routes = [
    { path: '/', handle: { tab: 'today' }, element: null },
    { path: '/programi', handle: { tab: 'programme' }, element: null },
    { path: '/programi/biblioteka', handle: { tab: 'programme' }, element: null },
    { path: '/ushqimi', handle: { tab: 'food' }, element: null },
    { path: '/cilesimet', handle: { tab: null }, element: null },
  ]

  it('çdo navigim që ndryshon faqen merr kalimin, dhe <html> mban drejtimin para fotografimit', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    const navigate = vi.spyOn(router, 'navigate')
    installPageMotion(router)
    await router.navigate('/programi/biblioteka')
    expect(navigate).toHaveBeenLastCalledWith('/programi/biblioteka', expect.objectContaining({ viewTransition: true }))
    expect(html.dataset.nav).toBe('forward')
    await router.navigate(-1)
    expect(html.dataset.nav).toBe('back')
    await router.navigate('/ushqimi')
    expect(html.dataset.nav).toBe('tab')
    router.dispose()
  })

  it('mbrapa (POP) merr kalimin nga React Router-i, sepse përpara e pati', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    installPageMotion(router)
    const transitions: unknown[] = []
    const stop = router.subscribe((_state, { viewTransitionOpts }) => transitions.push(viewTransitionOpts))
    await router.navigate('/programi/biblioteka')
    await router.navigate(-1)
    expect(router.state.location.pathname).toBe('/programi')
    // React Router-i i ndërron vendet (currentLocation/nextLocation) për mbrapa; mjafton që kalimi të jetë.
    expect(transitions.at(-1)).toBeTruthy()
    stop()
    router.dispose()
  })

  it('adresa e plotë e së njëjtës faqe (kërkimi me replace) nuk merr kalim', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/ushqimi'] })
    const navigate = vi.spyOn(router, 'navigate')
    installPageMotion(router)
    await router.navigate('/ushqimi?vakti=1', { replace: true })
    expect(navigate).toHaveBeenLastCalledWith('/ushqimi?vakti=1', { replace: true })
    await router.navigate({ pathname: '/ushqimi', search: '?vakti=2' })
    expect(navigate).toHaveBeenLastCalledWith({ pathname: '/ushqimi', search: '?vakti=2' }, undefined)
    expect(html.dataset.nav).toBe('none')
    router.dispose()
  })

  it('kërkimi në të njëjtën faqe (?ndrysho=) nuk merr kalim', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    const navigate = vi.spyOn(router, 'navigate')
    installPageMotion(router)
    await router.navigate('?ndrysho=video')
    expect(navigate).toHaveBeenLastCalledWith('?ndrysho=video', undefined)
    expect(html.dataset.nav).toBe('none')
    router.dispose()
  })

  it('tab-bar-i lëviz me faqen kur njëra anë nuk e ka', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] })
    installPageMotion(router)
    await router.navigate('/programi')
    expect(html.hasAttribute('data-nav-bar')).toBe(false)
    await router.navigate('/cilesimet')
    expect(html.hasAttribute('data-nav-bar')).toBe(true)
    router.dispose()
  })

  it('rreshti i prekur rritet në faqen e vet: emri i kalimit vetëm te një element', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    installPageMotion(router)
    const first = document.createElement('a')
    const second = document.createElement('a')
    morphFrom(first)
    morphFrom(second)
    expect(first.style.viewTransitionName).toBe('')
    expect(second.style.viewTransitionName).toBe('vrull-morph')
    await router.navigate('/programi/biblioteka')
    expect(html.dataset.nav).toBe('morph')
    // Navigimi tjetër pa rresht kthehet te rrëshqitja.
    await router.navigate('/cilesimet')
    expect(html.dataset.nav).toBe('forward')
    router.dispose()
  })

  it('me faqen të fshehur (ekrani i fikur, njoftimi, leja e sistemit) navigimi nuk merr kalim', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    const navigate = vi.spyOn(router, 'navigate')
    installPageMotion(router)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    try {
      await router.navigate('/programi/biblioteka')
      expect(navigate).toHaveBeenLastCalledWith('/programi/biblioteka', undefined)
    } finally {
      delete (document as { visibilityState?: unknown }).visibilityState
    }
    router.dispose()
  })

  it('pa View Transitions (WebView i vjetër, jsdom) nuk ndryshon asgjë', async () => {
    document.startViewTransition = undefined as unknown as typeof document.startViewTransition
    const router = createMemoryRouter(routes, { initialEntries: ['/programi'] })
    const navigate = router.navigate
    installPageMotion(router)
    expect(router.navigate).toBe(navigate)
    const row = document.createElement('a')
    morphFrom(row)
    expect(row.style.viewTransitionName).toBe('')
    router.dispose()
  })
})

describe('prekja gjatë kalimit', () => {
  const original = document.startViewTransition
  const originalHit = document.elementFromPoint
  afterEach(() => {
    document.startViewTransition = original
    document.elementFromPoint = originalHit
  })

  it('ndal kalimin dhe klikon elementin poshtë gishtit, por jo pas një rrëshqitjeje', async () => {
    let finish = () => {}
    const skip = vi.fn()
    const fake = () => ({ skipTransition: skip, finished: new Promise<void>((resolve) => (finish = resolve)), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() })
    document.startViewTransition = vi.fn(fake) as unknown as typeof document.startViewTransition
    const router = createMemoryRouter([{ path: '/', element: null }], { initialEntries: ['/'] })
    installPageMotion(router)
    const button = document.createElement('button')
    const clicked = vi.fn()
    button.addEventListener('click', clicked)
    document.body.append(button)
    document.elementFromPoint = vi.fn(() => button)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => (callback(0), 0))

    document.startViewTransition(() => {})
    document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, bubbles: true }))
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 102, clientY: 101, bubbles: true }))
    expect(skip).toHaveBeenCalledTimes(1)
    finish()
    await vi.waitFor(() => expect(clicked).toHaveBeenCalledTimes(1))

    // Rrëshqitja (gishti lëviz mbi 10 px) nuk klikon.
    document.startViewTransition(() => {})
    document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, clientX: 100, clientY: 100, bubbles: true }))
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, clientX: 100, clientY: 160, bubbles: true }))
    finish()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(clicked).toHaveBeenCalledTimes(1)
    button.remove()
    router.dispose()
  })

  it('kalimi i ndërprerë me faqen të dukshme (tastiera, ekrani që fiket) nuk del si gabim te React Router-i', async () => {
    // WebView-i e ndal kalimin me InvalidStateError kur ndryshon madhësia e ekranit (tastiera, kyçja,
    // dialogu i sistemit) ndërsa faqja thotë ende `visible`. React Router-i e hedh sërish çdo refuzim
    // të `ready` që nuk është AbortError ose me faqen të fshehur: gabim JavaScript te prova e Android-it
    // (0.46.0, 0.48.0). Këtu kontrolli i React Router-it (`handleSkippedViewTransition`) kopjohet si është.
    const aborted = new DOMException('Transition was aborted because of invalid state. Viewport size changed', 'InvalidStateError')
    const fake = () => ({ skipTransition: vi.fn(), finished: Promise.resolve(), ready: Promise.reject(aborted), updateCallbackDone: Promise.resolve() })
    document.startViewTransition = vi.fn(fake) as unknown as typeof document.startViewTransition
    const router = createMemoryRouter([{ path: '/', element: null }], { initialEntries: ['/'] })
    installPageMotion(router)
    const transition = document.startViewTransition(() => {})
    const routerHandler = transition.ready.catch((reason) => {
      if (!(document.visibilityState === 'hidden' || (typeof reason === 'object' && reason !== null && 'name' in reason && reason.name === 'AbortError'))) throw reason
    })
    await expect(routerHandler).resolves.toBeUndefined()
    // Një gabim tjetër (jo ndërprerja) mbetet i dukshëm.
    const broken = new Error('update failed')
    document.startViewTransition = vi.fn(() => ({ skipTransition: vi.fn(), finished: Promise.resolve(), ready: Promise.reject(broken), updateCallbackDone: Promise.resolve() })) as unknown as typeof document.startViewTransition
    installPageMotion(router)
    await expect(document.startViewTransition(() => {}).ready).rejects.toBe(broken)
    router.dispose()
  })

  it('fusha e tekstit merr fokusin, dhe elementi pa rol merr klikimin që i takon', async () => {
    let finish = () => {}
    const fake = () => ({ skipTransition: vi.fn(), finished: new Promise<void>((resolve) => (finish = resolve)), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() })
    document.startViewTransition = vi.fn(fake) as unknown as typeof document.startViewTransition
    const router = createMemoryRouter([{ path: '/', element: null }], { initialEntries: ['/'] })
    installPageMotion(router)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => (callback(0), 0))
    const tap = async (id: number) => {
      document.startViewTransition(() => {})
      document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, clientX: 50, clientY: 50, bubbles: true }))
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, clientX: 50, clientY: 50, bubbles: true }))
      finish()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }

    const input = document.createElement('input')
    document.body.append(input)
    document.elementFromPoint = vi.fn(() => input)
    await tap(3)
    expect(document.activeElement).toBe(input)

    const card = document.createElement('div')
    const text = document.createElement('span')
    const clicked = vi.fn()
    card.addEventListener('click', clicked)
    card.append(text)
    document.body.append(card)
    document.elementFromPoint = vi.fn(() => text)
    await tap(4)
    expect(clicked).toHaveBeenCalledTimes(1)

    // Ikona (SVG) brenda tab-it: klikimi shkon te elementi HTML që e mban.
    const tab = document.createElement('button')
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const tabClicked = vi.fn()
    tab.addEventListener('click', tabClicked)
    icon.append(path)
    tab.append(icon)
    document.body.append(tab)
    document.elementFromPoint = vi.fn(() => path)
    await tap(5)
    expect(tabClicked).toHaveBeenCalledTimes(1)
    tab.remove()
    input.remove()
    card.remove()
    router.dispose()
  })
})
