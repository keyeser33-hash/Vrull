import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'

// Shënimi për një ushtrim (V182): shkruhet mes seteve, del nën emrin e ushtrimit te seanca dhe te faqja e tij, në çdo program.

const data = vi.hoisted(() => ({ store: null as unknown as LocalStore }))
vi.mock('@/data/app-data', async () => {
  const store = new Proxy({} as LocalStore, {
    get: (_, key: keyof LocalStore) => {
      const value = data.store[key]
      return typeof value === 'function' ? value.bind(data.store) : value
    },
  })
  return { store, updater: {}, useAppUpdate: () => ({ status: 'idle' }), useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store) }
})

async function open(path: string) {
  const { appRoutes } = await import('@/router')
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />)
}

describe('Shënimi për një ushtrim (V182)', () => {
  beforeEach(async () => {
    localStorage.clear()
    const { createDatabase } = await import('@/data/db')
    const { createLocalStore } = await import('@/data/store')
    const { completeOnboarding } = await import('@/data/profile')
    const { startWorkout } = await import('@/data/training')
    data.store = createLocalStore(createDatabase(`note-${crypto.randomUUID()}`), { userId: () => '11111111-1111-4111-8111-111111111111', now: () => new Date(2026, 11, 7, 18, 0) })
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => data.store.now())
    await startWorkout(data.store)
  })
  afterEach(() => {
    cleanup()
    language.set('sq')
  })

  it('te seanca: shtohet, ndryshohet dhe hiqet; faqja e ushtrimit tregon të njëjtin', async () => {
    const user = userEvent.setup()
    await open('/seanca')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bench Press' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Shto shënim' }))
    let sheet = await screen.findByRole('dialog', { name: 'Shënimi yt' })
    expect(sheet).toHaveTextContent('Bench Press')
    expect(within(sheet).getByRole('button', { name: 'Ruaj' })).toBeDisabled()
    await user.type(within(sheet).getByRole('textbox', { name: 'Shënimi yt' }), 'Karrigia në 4  ')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    const line = await screen.findByRole('button', { name: 'Shënimi yt: Karrigia në 4' })
    expect(screen.queryByRole('button', { name: 'Shto shënim' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(line)
    sheet = await screen.findByRole('dialog', { name: 'Shënimi yt' })
    await user.clear(within(sheet).getByRole('textbox'))
    await user.type(within(sheet).getByRole('textbox'), 'Kapja e ngushtë')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(await screen.findByRole('button', { name: 'Shënimi yt: Kapja e ngushtë' })).toBeInTheDocument()

    cleanup()
    const bench = (await data.store.all('exercises')).find((row) => row.name === 'Bench Press')!
    expect(bench.notes).toBe('Kapja e ngushtë')
    language.set('en')
    await open(`/ushtrimi/${bench.id}`)
    await user.click(await screen.findByRole('button', { name: 'Your note: Kapja e ngushtë' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Your note' })).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByRole('button', { name: 'Add a note' })).toBeInTheDocument()
    await waitFor(async () => expect((await data.store.get('exercises', bench.id))?.notes).toBeNull())
  })

  it('një ushtrim i bibliotekës që s’është ende në telefon merr shënimin e vet', async () => {
    const user = userEvent.setup()
    await open('/ushtrimi/Hammer_Curls')
    await user.click(await screen.findByRole('button', { name: 'Shto shënim' }))
    const sheet = await screen.findByRole('dialog', { name: 'Shënimi yt' })
    await user.type(within(sheet).getByRole('textbox'), 'Pa u lëkundur')
    await user.click(within(sheet).getByRole('button', { name: 'Ruaj' }))
    expect(await screen.findByRole('button', { name: 'Shënimi yt: Pa u lëkundur' })).toBeInTheDocument()
    expect((await data.store.all('exercises')).find((row) => row.library_id === 'Hammer_Curls')?.notes).toBe('Pa u lëkundur')
  })
})
