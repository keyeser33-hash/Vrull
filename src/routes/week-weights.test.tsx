import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { sampleWeek, type TestClock, TODAY } from './programme-test-setup'

// Peshat e javës (bordi "Sugjerimi", V2-E1-09; SPEC §7, V23): propozimet me llogarinë, "Ndrysho",
// "Prano peshat" dhe "Më vonë". Mostra: Java 1 u mbyll, Java 2 nis sot; Bench Press 60 × 13 → 62,5 kg.
const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, clock: { date: new Date() } as TestClock }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`week-weights-${crypto.randomUUID()}`), {
    userId: () => '11111111-1111-4111-8111-111111111111',
    now: () => data.clock.date,
  })
  data.store = store
  return {
    store,
    useLocalQuery<T>(query: () => Promise<T>) {
      const [value, setValue] = useState<T>()
      useEffect(() => {
        let alive = true
        const run = () => void query().then((result) => alive && setValue(() => result))
        run()
        const stop = store.subscribe(run)
        return () => {
          alive = false
          stop()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return value
    },
  }
})

async function renderWeights() {
  const { WeekWeightsPage } = await import('./week-weights')
  const router = createMemoryRouter(
    [
      { path: '/programi', element: <h1>Programi</h1> },
      { path: '/programi/peshat', element: <WeekWeightsPage /> },
    ],
    { initialEntries: ['/programi', '/programi/peshat'], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  await screen.findByRole('region', { name: /^Stërvitja 1|^Workout 1/ })
  return router
}

async function decisions() {
  return (await data.store.all('week_weights')).map((row) => [row.status, Number(row.weight_kg)])
}

describe('Peshat e javës', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    await sampleWeek(data.store, data.clock)
  })
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(TODAY)
    for (const row of await data.store.all('week_weights')) await data.store.remove('week_weights', row.id)
  })
  afterEach(() => {
    vi.useRealTimers()
    act(() => language.set('sq'))
  })

  it('java, llogaria dhe propozimi i çdo ushtrimi si te bordi', async () => {
    await renderWeights()
    expect(screen.getByRole('heading', { level: 1, name: 'Peshat e javës' })).toBeInTheDocument()
    expect(screen.getByText(/Faza 1 · Java 2, nga 8 nëntor\./).parentElement).toHaveTextContent(
      'Faza 1 · Java 2, nga 8 nëntor. 9–11 përsëritje, rest-pause te seti i fundit.',
    )
    expect(screen.getByText('Java 1 u mbyll. Këto pesha vlejnë për Javën 2, nëse nuk i ndryshon.')).toBeInTheDocument()
    expect(
      screen.getByText('Pesha = 1RM aktuale (më e larta e 28 ditëve) ÷ (1 + 11/30), te hapi i pajisjes: shufër 2,5 kg.'),
    ).toBeInTheDocument()

    const day = screen.getByRole('region', { name: 'Stërvitja 1 · Gjoks, triceps, pulpa' })
    expect(within(day).getByRole('heading', { name: 'Stërvitja 1 · e diel' })).toBeInTheDocument()
    expect(day).toHaveTextContent('1 rritet · 8 pa sugjerim')
    const bench = within(day).getByRole('listitem', { name: 'Bench Press: nga 60 në 62,5 kg' })
    expect(bench).toHaveTextContent('60→62,5kg+2,5 kg')
    expect(bench).toHaveTextContent('86,0 ÷ 1,367 = 62,9 → 62,5 · 1RM më 1 nëntor')
    expect(day).toHaveTextContent('Pa sugjerim: ende pa sete. Te seanca nis me një peshë ku mbyll 9–11.')
    expect(day).toHaveTextContent('Pa sugjerim: ende pa sete. Te seanca nis me një peshë ku mbyll 15–20.')

    // Ditët e tjera mbyllur, me numrin e peshave.
    expect(screen.getByRole('button', { name: 'Stërvitja 2, Shpinë, biceps, bark: 9 pesha' })).toHaveAttribute('aria-expanded', 'false')
    // Intervali ndryshon (12–15 → 9–11): "Më vonë" do të mbante po këto pesha, ndaj nuk del (V196).
    expect(screen.queryByRole('button', { name: 'Më vonë' })).not.toBeInTheDocument()
  })

  it('"Ndrysho" vendos peshën me hapin e pajisjes dhe e thotë', async () => {
    const user = userEvent.setup()
    await renderWeights()
    await user.click(screen.getByRole('button', { name: 'Ndrysho peshën e Bench Press' }))
    const sheet = screen.getByRole('dialog', { name: 'Bench Press' })
    await user.click(within(sheet).getByRole('button', { name: 'Rrit me 2,5 kg' }))
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj peshën' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const bench = await screen.findByRole('listitem', { name: 'Bench Press: nga 60 në 65 kg' })
    expect(bench).toHaveTextContent('E ndryshove ti · propozimi 62,5 kg')
    expect(await decisions()).toEqual([['changed', 65]])
  })

  it('"Prano peshat" i ruan dhe kthehet te programi; faqja thotë pastaj që janë pranuar, në të dyja gjuhët', async () => {
    const user = userEvent.setup()
    await renderWeights()
    await user.click(screen.getByRole('button', { name: 'Prano peshat' }))
    expect(await screen.findByRole('heading', { name: 'Programi' })).toBeInTheDocument()
    expect(await decisions()).toEqual([['accepted', 62.5]])

    cleanup()
    await renderWeights()
    expect(screen.getByText('Pranuar për Javën 2: seancat nisin me këto pesha.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prano peshat' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ndrysho peshën e Bench Press' })).toBeInTheDocument()
    act(() => language.set('en'))
    expect(screen.getByText('Accepted for Week 2: its sessions start with these weights.')).toBeInTheDocument()
  })

  it('rripi i butonit i thotë njoftimit sa vend zë (V222d)', async () => {
    await renderWeights()
    expect(document.documentElement.style.getPropertyValue('--page-foot')).not.toBe('')
  })

  it('anglisht', async () => {
    act(() => language.set('en'))
    await renderWeights()
    expect(screen.getByRole('heading', { level: 1, name: 'Week weights' })).toBeInTheDocument()
    expect(screen.getByText('Week 1 is done. These weights apply to Week 2 unless you change them.')).toBeInTheDocument()
    const day = screen.getByRole('region', { name: 'Workout 1 · Chest, triceps, calves' })
    expect(within(day).getByRole('heading', { name: 'Workout 1 · Sunday' })).toBeInTheDocument()
    expect(day).toHaveTextContent('1 goes up · 8 without a suggestion')
    expect(within(day).getByRole('listitem', { name: 'Bench Press: from 60 to 62.5 kg' })).toHaveTextContent('86.0 ÷ 1.367 = 62.9 → 62.5 · 1RM on 1 November')
    expect(screen.getByRole('button', { name: 'Accept weights' })).toBeInTheDocument()
  })

  it('një propozim që ndryshon pas pranimit e kthen "Prano peshat", këtu dhe te Programi (V196)', async () => {
    const { store } = data
    const { acceptWeekWeights } = await import('@/data/week-weights')
    const { trainingSnapshot } = await import('@/data/training')
    const { activeProgramHome } = await import('@/data/programme')
    const { plan } = (await trainingSnapshot(store))!
    await acceptWeekWeights(store, { blockId: plan.blockId, week: 2 })
    expect((await activeProgramHome(store, TODAY))!.review?.status).toBe('accepted')
    // Si një stërvitje më e mirë pas pranimit: 1RM-ja rritet dhe propozimi bëhet 72,5 kg.
    const oneRm = await store.put('one_rm_overrides', { exercise_id: plan.slots[0].exerciseId, one_rm_kg: 100, set_at: TODAY.toISOString() })
    try {
      expect((await activeProgramHome(store, TODAY))!.review?.status).toBe('pending')
      const user = userEvent.setup()
      await renderWeights()
      expect(screen.queryByText(/^Pranuar për/)).not.toBeInTheDocument()
      // Rreshti tregon numrin që do të ruhet, nisur nga ai i pranuar.
      expect(screen.getByRole('listitem', { name: /nga 62,5 në 72,5/ })).toBeInTheDocument()
      expect(screen.getByText('1 propozim ndryshoi pasi i pranove peshat. Derisa ta pranosh, vlen pesha e pranuar.')).toBeInTheDocument()
      expect(screen.getByText('Më vonë: mbeten peshat që ke pranuar.')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Prano peshat' }))
      expect(await screen.findByRole('heading', { name: 'Programi' })).toBeInTheDocument()
      expect(await decisions()).toEqual([['accepted', 72.5]])
    } finally {
      await store.remove('one_rm_overrides', oneRm.id)
    }
  })

  it('pa asnjë set: faqja e thotë dhe nuk ka çfarë të pranohet (V196)', async () => {
    const { store } = data
    const sets = await store.all('set_logs')
    for (const row of sets) await store.remove('set_logs', row.id)
    try {
      await renderWeights()
      expect(screen.getByText('Ende pa pesha: propozimet dalin pasi të ruash setet e para.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Prano peshat' })).not.toBeInTheDocument()
      act(() => language.set('en'))
      expect(screen.getByText('No weights yet: suggestions appear once you log your first sets.')).toBeInTheDocument()
    } finally {
      for (const { id } of sets) await store.put('set_logs', { id }, { revive: true })
    }
  })

  it('"Më vonë" del kur mban një peshë tjetër nga e propozuara: e thotë në të dyja gjuhët dhe e ruan (V196)', async () => {
    const { store } = data
    const { trainingSnapshot } = await import('@/data/training')
    const { plan, programId } = (await trainingSnapshot(store))!
    const [bench] = plan.slots
    // I njëjti interval si java e kaluar (12–15) dhe një 1RM e vendosur me dorë: propozohet 65 kg, e fundit ishte 60.
    const [rule] = (await store.where('slot_prescriptions', 'slot_id', bench.slotId)).filter((row) => row.block_id === plan.blockId && row.week === 2)
    const saved = await store.put('slot_prescriptions', {
      id: rule?.id,
      program_id: programId,
      slot_id: bench.slotId,
      block_id: plan.blockId,
      week: 2,
      prescription: { type: 'rep_ladder', ladder: [{ min: 12, max: 15 }] },
    })
    const oneRm = await store.put('one_rm_overrides', { exercise_id: bench.exerciseId, one_rm_kg: 100, set_at: TODAY.toISOString() })
    try {
      const user = userEvent.setup()
      await renderWeights()
      expect(screen.getByRole('listitem', { name: 'Bench Press: nga 60 në 65 kg' })).toBeInTheDocument()
      expect(screen.getByText('Më vonë: seancat nisin me peshat e Javës 1.')).toBeInTheDocument()
      act(() => language.set('en'))
      expect(screen.getByText('Later: sessions start with the Week 1 weights.')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Later' }))
      expect(await screen.findByRole('heading', { name: 'Programi' })).toBeInTheDocument()
      expect(await decisions()).toEqual([['postponed', 60]])
    } finally {
      await store.remove('one_rm_overrides', oneRm.id)
      if (rule) await store.put('slot_prescriptions', { id: rule.id, prescription: rule.prescription ?? null })
      else await store.remove('slot_prescriptions', saved.id)
    }
  })

  // I fundit: e çon programin te Faza 2.
  it('nga faza në fazë (V168f): rreshti niset nga pesha e fazës së kaluar dhe thotë pse, në të dyja gjuhët', async () => {
    const { skipWorkout } = await import('@/data/training')
    for (let day = 0; day < 12; day++) await skipWorkout(data.store)
    await renderWeights()
    const bench = screen.getByRole('listitem', { name: 'Bench Press: nga 60 në 62,5 kg' })
    expect(bench).toHaveTextContent('60→62,5kg+2,5 kg')
    expect(bench).toHaveTextContent('Faza 1 · Java 1: 60 kg brenda intervalit, tani +2,5 kg')
    expect(screen.getByRole('region', { name: /^Stërvitja 1/ })).toHaveTextContent('1 rritet')
    cleanup()
    act(() => language.set('en'))
    await renderWeights()
    expect(screen.getByRole('listitem', { name: 'Bench Press: from 60 to 62.5 kg' })).toHaveTextContent(
      'Phase 1 · Week 1: 60 kg within the range, now +2.5 kg',
    )
  })
})
