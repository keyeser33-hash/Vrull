import { act, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { ShapeScales } from '@/body/body-shape'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Trupi sipas matjeve (bordi "Matjet"): Java 0 nga nisja e programit, perimetrat te matja e fundit
// dhe forma e modelit "Sot". Pranimi i E1-14: matja e re ndryshon trupin sipas matjeve.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, now: new Date('2026-10-25T17:00:00') }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`shape-ui-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => data.now })
  data.store = store
  return {
    store,
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

vi.mock('@/lib/webgl', () => ({ webglAvailable: () => true }))
// Renderimi i modelit kërkon WebGL: këtu ruhet forma që mori çdo pamje dhe kthehen pika fikse.
const renders = vi.hoisted(() => ({ shapes: [] as ShapeScales[][], y: 120 }))
vi.mock('@/components/body/body-still', () => ({
  renderBodyStills: async (_element: Element, frames: { shape?: ShapeScales }[]) => {
    renders.shapes.push(frames.map((frame) => frame.shape ?? {}))
    const points = { mid: [59, renders.y] as [number, number], sides: [[30, renders.y - 10] as [number, number], [90, renders.y - 10] as [number, number]] }
    return frames.map((_, index) => ({ url: `blob:trupi-${index}`, points: { arm: points, chest: points, waist: points, thigh: points } }))
  },
}))

// Modeli bazë i gjendjes bosh: shikuesi i trupit (three.js) nuk ngarkohet në jsdom.
vi.mock('@/components/body/body-model', () => ({ default: ({ label }: { label: string }) => <div role="img" aria-label={label} /> }))

describe('Trupi sipas matjeve', () => {
  // Viti i datave shfaqet vetëm kur s'është i sotmi, ndaj ora ngrihet.
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T10:00:00') }))
  afterEach(() => {
    language.set('sq')
    vi.useRealTimers()
  })

  async function renderPage() {
    const { BodyShapePage } = await import('./body-shape')
    render(<RouterProvider router={createMemoryRouter([{ path: '/progresi/trupi/matjet', element: <BodyShapePage /> }], { initialEntries: ['/progresi/trupi/matjet'] })} />)
  }

  it('pa matje (V2-E3-30): modeli bazë, lista e katër perimetrave të matjes së parë dhe "Shto matjen e sotme"', async () => {
    await import('@/data/app-data')
    await renderPage()
    expect(await screen.findByText('Me matjen e dytë modeli tregon ndryshimin nga matja e parë, me ngjyrë te çdo pjesë.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Sipas matjeve' })).toBeInTheDocument()
    expect(screen.getByText('Modeli ndjek perimetrat e tua.')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Modeli bazë i trupit' })).toBeInTheDocument()
    expect(screen.getByText('Modeli bazë')).toBeInTheDocument()
    expect(screen.getByText('Pa centimetër ende')).toBeInTheDocument()
    const first = screen.getByRole('region', { name: 'Matja e parë · 4 perimetra' })
    expect(within(first).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Krahute pjesa më e gjerë',
      'Gjoksinën sqetull',
      'Belipasi nxjerr frymën',
      'Kofshate pjesa më e gjerë',
    ])
    expect(screen.getByRole('link', { name: 'Shto matjen e sotme' })).toHaveAttribute('href', '/progresi/matja')
  })

  it('pa matje me peshë: "Modeli bazë · 80,0 kg"; anglisht', async () => {
    language.set('en')
    const { saveMeasurement } = await import('@/data/progress')
    await import('@/data/app-data')
    await saveMeasurement(data.store, '2026-10-25', { weight_kg: 80 })
    await renderPage()
    expect(await screen.findByText('Base model · 80.0 kg')).toBeInTheDocument()
    expect(screen.getByText('No tape measurements yet')).toBeInTheDocument()
    const first = screen.getByRole('region', { name: 'First measurement · 4 measures' })
    expect(within(first).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Armat the widest part', 'Chestunder the armpit', 'Waistafter breathing out', 'Thighat the widest part'])
    expect(screen.getByText('With the second measurement the model shows the change since the first measurement, coloured on each part.')).toBeInTheDocument()
  })

  it('yndyra e trupit: vlera e fundit, masa pa yndyrë dhe historia (V239)', async () => {
    const { saveMeasurement } = await import('@/data/progress')
    await saveMeasurement(data.store, '2026-10-25', { weight_kg: 80, body_fat_pct: 15 })
    await renderPage()
    const section = await screen.findByRole('region', { name: 'Yndyra e trupit' })
    expect(within(section).getByText('15,0%')).toBeInTheDocument()
    expect(within(section).getByText(/^Pa yndyrë: 68\skg$/)).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Të gjitha vlerat e yndyrës' })).toHaveAttribute('href', '/progresi/body_fat_pct')
  })

  it('Java 0 dhe matja e fundit: perimetrat, pamjet dhe forma; matja e re ndryshon trupin', async () => {
    const { completeOnboarding } = await import('@/data/profile')
    const { startWorkout } = await import('@/data/training')
    const { saveMeasurement } = await import('@/data/progress')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [0, 1, 2, 4], trainingTime: '17:00', wakeTime: '07:00', sleepTime: '23:00' })
    await saveMeasurement(data.store, '2026-10-25', { weight_kg: 80, arm_right_cm: 34, chest_cm: 98, waist_cm: 84.5, thigh_right_cm: 56 })
    await startWorkout(data.store)
    data.now = new Date('2026-11-01T08:00:00')
    await saveMeasurement(data.store, '2026-11-01', { arm_right_cm: 34.4, chest_cm: 98.6, waist_cm: 84, thigh_right_cm: 56.3 })

    renders.shapes = []
    await renderPage()
    const list = await screen.findByRole('region', { name: 'Perimetrat · 25 tetor → 1 nëntor' })
    expect(within(list).getAllByRole('link').map((row) => row.textContent!.replace(/\u00A0/g, ' '))).toEqual([
      'Krahu34,0 → 34,4 cm+0,4 cm',
      'Gjoksi98,0 → 98,6 cm+0,6 cm',
      'Beli84,5 → 84,0 cm−0,5 cm',
      'Kofsha56,0 → 56,3 cm+0,3 cm',
    ])
    expect(within(list).getAllByRole('link')[0]).toHaveAttribute('href', '/progresi/arm_right_cm')
    const card = screen.getByRole('region', { name: 'Krahasimi: Java 0 dhe sot' })
    expect(card).toHaveTextContent('Java 0: 25 tetor. Sot: nga matja e fundit, 1 nëntor.')
    expect(await within(card).findByRole('img', { name: 'Trupi në Java 0, 25 tetor' })).toHaveAttribute('src', 'blob:trupi-0')
    expect(within(card).getByRole('img', { name: 'Trupi sot, sipas matjes së fundit' })).toHaveAttribute('src', 'blob:trupi-1')
    // Java 0 me modelin origjinal, sot me raportin e çdo perimetri.
    const [java0, today] = renders.shapes.at(-1)!
    expect(java0).toEqual({})
    expect(today.chest).toBeCloseTo(98.6 / 98, 6)
    expect(today.waist).toBeCloseTo(84 / 84.5, 6)
    expect(screen.getByRole('link', { name: /^Makina e kohës/ })).toHaveAttribute('href', '/progresi/trupi/koha')
    expect(screen.getByRole('link', { name: 'Shto matjen e sotme' })).toHaveAttribute('href', '/progresi/matja')

    // Matja e re: lista dhe forma e modelit ndjekin vlerat e reja.
    data.now = new Date('2026-11-08T08:00:00')
    await act(() => saveMeasurement(data.store, '2026-11-08', { chest_cm: 99.4 }))
    expect(await screen.findByRole('region', { name: 'Perimetrat · 25 tetor → 8 nëntor' })).toHaveTextContent('Gjoksi98,0 → 99,4 cm+1,4 cm')
    await vi.waitFor(() => expect(renders.shapes.at(-1)![1].chest).toBeCloseTo(99.4 / 98, 6))
  })

  it('anglisht', async () => {
    language.set('en')
    await renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'By measure\u00ADments' })).toBeInTheDocument()
    const list = await screen.findByRole('region', { name: 'Measurements · 25 October → 8 November' })
    expect(within(list).getAllByRole('link')[1]).toHaveTextContent('Chest98.0 → 99.4 cm+1.4 cm')
    expect(screen.getByRole('region', { name: 'Comparison: Week 0 and today' })).toHaveTextContent('Today: from the latest measurement, 8 November.')
    expect(screen.getByRole('link', { name: 'Add today’s measurement' })).toBeInTheDocument()
  })

  it('një datë e një viti tjetër shfaqet me vitin', async () => {
    vi.setSystemTime(new Date('2027-01-03T10:00:00'))
    await renderPage()
    expect(await screen.findByRole('region', { name: 'Perimetrat · 25 tetor 2026 → 8 nëntor 2026' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Krahasimi: Java 0 dhe sot' })).toHaveTextContent('Java 0: 25 tetor 2026. Sot: nga matja e fundit, 8 nëntor 2026.')
  })

  // V225b: etiketat lexohen edhe kur thyhen në dy rreshta (360 px, shkronja deri 130%).
  it.each([
    { where: 'lart', y: 0, tall: 49, short: 28, zone: 300 },
    { where: 'poshtë', y: 299, tall: 49, short: 22, zone: 300 },
    { where: 'më shumë se zona', y: 150, tall: 90, short: 80, zone: 90 + 3 * 80 + 3 * 2 },
  ])('etiketat nuk mbivendosen dhe rrinë brenda zonës ($where)', async ({ y, tall, short, zone }) => {
    const heightOf = (element: HTMLElement) => (!element.hasAttribute('data-shape-label') ? 0 : element.textContent!.startsWith('Chest') || element.textContent!.startsWith('Gjoksi') ? tall : short)
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return heightOf(this)
    })
    onTestFinished(() => {
      height.mockRestore()
      renders.y = 120
    })
    renders.y = y
    await renderPage()
    await screen.findByRole('img', { name: 'Trupi sot, sipas matjes së fundit' })
    const labels = [...document.querySelectorAll<HTMLElement>('[data-shape-label]')]
    expect(labels).toHaveLength(4)
    const boxes = labels.map((label) => ({ top: parseFloat(label.style.top) - heightOf(label) / 2, bottom: parseFloat(label.style.top) + heightOf(label) / 2 })).sort((a, b) => a.top - b.top)
    expect(boxes[0].top).toBeGreaterThanOrEqual(0)
    boxes.slice(1).forEach((box, index) => expect(box.top).toBeGreaterThanOrEqual(boxes[index].bottom + 2))
    expect(boxes.at(-1)!.bottom).toBeLessThanOrEqual(zone)
    expect(labels[0].parentElement!.style.height).toBe(`${zone}px`)
  })

  it('etiketa që rritet më vonë (shkronjat e telefonit, fonti që ngarkohet) matet përsëri', async () => {
    let tall = 22
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-shape-label') ? tall : 0
    })
    const resized: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized.push(callback)
        }
        observe() {}
        disconnect() {}
      },
    )
    onTestFinished(() => {
      height.mockRestore()
      vi.unstubAllGlobals()
    })
    await renderPage()
    await screen.findByRole('img', { name: 'Trupi sot, sipas matjes së fundit' })
    const tops = () => [...document.querySelectorAll<HTMLElement>('[data-shape-label]')].map((label) => parseFloat(label.style.top)).sort((a, b) => a - b)
    expect(tops()[1] - tops()[0]).toBeLessThan(49)
    tall = 49
    act(() => resized.forEach((callback) => callback()))
    tops().slice(1).forEach((top, index) => expect(top - tops()[index]).toBeGreaterThanOrEqual(51))
  })
})
