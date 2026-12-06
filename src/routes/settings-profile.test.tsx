import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { CardPayload } from '@/data/friends'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n/language'
import { AVATAR_PREFIX } from '@/lib/avatar'
import { profilePhone } from '@/lib/profile-phone'

// Cilësimet › Profili (V116): fotoja, emri, emaili; karta në krye të Cilësimeve dhe butoni i profilit.
const ME = '11111111-1111-4111-8111-111111111111'
const PHOTO = `${AVATAR_PREFIX}${'QUJD'.repeat(500)}`
const data = vi.hoisted(() => ({
  store: null as unknown as LocalStore,
  saved: [] as { userId: string; name: string; payload: CardPayload }[],
  avatarFromFile: vi.fn(async (_file: Blob): Promise<string | null> => null),
}))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const store = createLocalStore(createDatabase(`profile-${crypto.randomUUID()}`), { userId: () => ME, now: () => new Date(2026, 11, 7, 21, 0) })
  data.store = store
  return {
    store,
    friendsRemote: { saveCard: async (card: { userId: string; name: string; payload: CardPayload }) => void data.saved.push(card) },
    useAuth: () => ({ status: 'signed_in', userId: ME, email: 'arbri@example.com', admin: false }),
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})
vi.mock('@/lib/avatar', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/avatar')>()), avatarFromFile: data.avatarFromFile }))

async function renderAt(path: '/cilesimet' | '/cilesimet/profili') {
  const { ProfilePage, ProfileCard } = await import('./settings-profile')
  const router = createMemoryRouter(
    [
      { path: '/cilesimet', element: <ProfileCard /> },
      { path: '/cilesimet/profili', element: <ProfilePage /> },
    ],
    { initialEntries: ['/cilesimet', path], initialIndex: path === '/cilesimet' ? 0 : 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

describe('profili', () => {
  beforeAll(async () => {
    await import('@/data/app-data')
    const { completeOnboarding } = await import('@/data/profile')
    await completeOnboarding(data.store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(2026, 11, 1, 8, 0))
  })
  beforeEach(async () => {
    online(true)
    data.saved.length = 0
    data.avatarFromFile.mockReset()
    act(() => profilePhone.setAvatar(null))
    const { saveProfile } = await import('@/data/profile-card')
    await saveProfile(data.store, { avatar: null }, undefined, profilePhone)
    const row = (await data.store.all('user_settings'))[0]
    await data.store.put('user_settings', { id: row.id, display_name: null })
  })
  afterEach(() => language.set('sq'))

  it('emri 1–24 shenja: "Ruaj emrin" është i çaktivizuar kur është bosh ose i pandryshuar; ruhet dhe karta shkon te miqtë', async () => {
    const user = userEvent.setup()
    await renderAt('/cilesimet/profili')
    const field = await screen.findByRole('textbox', { name: 'Emri për miqtë' })
    const save = screen.getByRole('button', { name: 'Ruaj emrin' })
    expect(save).toBeDisabled()
    expect(field).toHaveAttribute('maxlength', '24')
    await user.type(field, '   ')
    expect(save).toBeDisabled()
    await user.clear(field)
    await user.type(field, 'Arbri')
    expect(save).toBeEnabled()
    await user.click(save)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('U ruajt'))
    expect((await data.store.all('user_settings'))[0].display_name).toBe('Arbri')
    expect(data.saved.map((card) => card.name)).toEqual(['Arbri'])
    expect(screen.getByRole('button', { name: 'Ruaj emrin' })).toBeDisabled()
  })

  it('pa internet ruhet në telefon dhe thotë kur del te miqtë', async () => {
    const user = userEvent.setup()
    online(false)
    await renderAt('/cilesimet/profili')
    await user.type(await screen.findByRole('textbox', { name: 'Emri për miqtë' }), 'Arbri')
    await user.click(screen.getByRole('button', { name: 'Ruaj emrin' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('U ruajt. Te miqtë del kur të kesh internet.'))
    expect(data.saved).toHaveLength(0)
    expect((await data.store.all('user_settings'))[0].display_name).toBe('Arbri')
  })

  it('emaili vetëm lexim; pa foto: "Shto foton", pa "Hiq foton"', async () => {
    await renderAt('/cilesimet/profili')
    const email = await screen.findByText('arbri@example.com')
    expect(email.closest('input')).toBeNull()
    expect(screen.getByRole('button', { name: 'Shto foton' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hiq foton' })).toBeNull()
  })

  it('foto nga galeria ruhet, del te butoni i profilit, dhe "Hiq foton" e heq', async () => {
    const user = userEvent.setup()
    data.avatarFromFile.mockResolvedValue(PHOTO)
    const { saveProfile } = await import('@/data/profile-card')
    await saveProfile(data.store, { name: 'Arbri' }, undefined, profilePhone)
    await renderAt('/cilesimet/profili')
    await screen.findByRole('button', { name: 'Shto foton' })
    await user.upload(screen.getByLabelText('Fotoja e profilit', { selector: 'input' }), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByRole('button', { name: 'Ndrysho foton' })).toBeInTheDocument()
    expect((await data.store.all('user_settings'))[0].avatar).toBe(PHOTO)
    expect(profilePhone.getAvatar()).toBe(PHOTO)
    await waitFor(() => expect(data.saved.at(-1)?.payload.avatar).toBe(PHOTO))
    await user.click(screen.getByRole('button', { name: 'Hiq foton' }))
    expect(await screen.findByRole('button', { name: 'Shto foton' })).toBeInTheDocument()
    expect(profilePhone.getAvatar()).toBeNull()
    await waitFor(() => expect(data.saved.at(-1)?.payload.avatar).toBeUndefined())
  })

  it('foto që s’lexohet thuhet me fjalë dhe asgjë nuk ruhet', async () => {
    const user = userEvent.setup()
    data.avatarFromFile.mockResolvedValue(null)
    await renderAt('/cilesimet/profili')
    await screen.findByRole('button', { name: 'Shto foton' })
    await user.upload(screen.getByLabelText('Fotoja e profilit', { selector: 'input' }), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Fotoja nuk u lexua. Provo një tjetër.'))
    expect((await data.store.all('user_settings'))[0].avatar ?? null).toBeNull()
  })

  it('karta te Cilësimet: inicialet, emri dhe emaili; me foto tregon foton; lidhja shkon te Profili', async () => {
    const { saveProfile } = await import('@/data/profile-card')
    await renderAt('/cilesimet')
    expect(await screen.findByText('Shto emrin dhe foton')).toBeInTheDocument()
    await saveProfile(data.store, { name: 'Arbri Hoxha' }, undefined, profilePhone)
    const link = await screen.findByRole('link', { name: 'Arbri Hoxha, hap profilin' })
    expect(link).toHaveAttribute('href', '/cilesimet/profili')
    expect(link).toHaveTextContent('AH')
    expect(link).toHaveTextContent('arbri@example.com')
    await saveProfile(data.store, { avatar: PHOTO }, undefined, profilePhone)
    await waitFor(() => expect(within(screen.getByRole('link', { name: 'Arbri Hoxha, hap profilin' })).getByRole('presentation', { hidden: true })).toHaveAttribute('src', PHOTO))
  })

  it('butoni i profilit në krye të ekraneve tregon foton kur ka', async () => {
    const { ProfileButton } = await import('@/components/layout/screen-header')
    const router = createMemoryRouter([{ path: '/', element: <ProfileButton /> }])
    render(<RouterProvider router={router} />)
    const button = await screen.findByRole('link', { name: 'Profili dhe cilësimet' })
    expect(button.querySelector('img')).toBeNull()
    act(() => profilePhone.setAvatar(PHOTO))
    expect(button.querySelector('img')).toHaveAttribute('src', PHOTO)
  })

  it('në anglisht', async () => {
    language.set('en')
    await renderAt('/cilesimet/profili')
    const field = await screen.findByRole('textbox', { name: 'Name for friends' })
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
    const user = userEvent.setup()
    await user.type(field, 'Arbri')
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'))
    expect((await data.store.all('user_settings'))[0].display_name).toBe('Arbri')
  })
})
