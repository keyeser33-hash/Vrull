import { parseCard } from '@/friends/card'
import { AVATAR_MAX_CHARS, AVATAR_PREFIX } from '@/lib/avatar'
import { createDatabase } from './db'
import type { CardPayload } from './friends'
import { adoptSavedProfile, type CardPublisher, readProfile, saveProfile } from './profile-card'
import { completeOnboarding } from './profile'
import { createLocalStore } from './store'

// Profili (V116): emri dhe fotoja te `user_settings`, dhe karta e miqve që rifreskohet kur ka internet.
const ME = '11111111-1111-4111-8111-111111111111'
const PHOTO = `${AVATAR_PREFIX}${'QUJD'.repeat(500)}`

async function setup() {
  const store = createLocalStore(createDatabase(`profile-card-${crypto.randomUUID()}`), { userId: () => ME, now: () => new Date(2026, 11, 7, 21, 0) })
  await completeOnboarding(store, { weightKg: 80, trainingDays: [1, 2, 4, 5], trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(2026, 11, 1, 8, 0))
  const saved: { userId: string; name: string; payload: CardPayload }[] = []
  let online = true
  let fail = false
  const publisher: CardPublisher = {
    userId: ME,
    online: () => online,
    remote: {
      saveCard: async (card) => {
        if (fail) throw new Error('pa rrjet')
        saved.push(card)
      },
    },
  }
  const phone = {
    avatar: null as string | null,
    name: null as string | null,
    getAvatar: () => phone.avatar,
    setAvatar: (next: string | null) => void (phone.avatar = next),
    getName: () => phone.name,
    setName: (next: string | null) => void (phone.name = next),
  }
  return { store, saved, publisher, phone, setOnline: (next: boolean) => (online = next), setFail: (next: boolean) => (fail = next) }
}

describe('leximi dhe ruajtja', () => {
  it('pa emër dhe pa foto kthen null; pas ruajtjes i lexon të dyja', async () => {
    const { store, phone } = await setup()
    expect(await readProfile(store)).toEqual({ name: null, avatar: null })
    expect(await saveProfile(store, { name: '  Arbri  ', avatar: PHOTO }, undefined, phone)).toEqual({ ok: true, published: false })
    expect(await readProfile(store)).toEqual({ name: 'Arbri', avatar: PHOTO })
    expect(phone.avatar).toBe(PHOTO)
    expect(phone.name).toBe('Arbri')
  })

  it('emri 1–24 shenja: bosh dhe më i gjatë refuzohen, asgjë nuk shkruhet', async () => {
    const { store, phone } = await setup()
    await saveProfile(store, { name: 'Arbri' }, undefined, phone)
    expect(await saveProfile(store, { name: '   ' }, undefined, phone)).toEqual({ ok: false, problem: 'bad_name' })
    expect(await saveProfile(store, { name: 'A'.repeat(25) }, undefined, phone)).toEqual({ ok: false, problem: 'bad_name' })
    expect((await readProfile(store)).name).toBe('Arbri')
    expect(await saveProfile(store, { name: 'A'.repeat(24) }, undefined, phone)).toMatchObject({ ok: true })
  })

  it('foto jo JPEG ose mbi 16 000 shenja refuzohet; null e heq', async () => {
    const { store, phone } = await setup()
    expect(await saveProfile(store, { avatar: 'data:image/png;base64,AAAA' }, undefined, phone)).toEqual({ ok: false, problem: 'bad_avatar' })
    expect(await saveProfile(store, { avatar: AVATAR_PREFIX + 'A'.repeat(AVATAR_MAX_CHARS) }, undefined, phone)).toEqual({ ok: false, problem: 'bad_avatar' })
    await saveProfile(store, { avatar: PHOTO }, undefined, phone)
    await saveProfile(store, { avatar: null }, undefined, phone)
    expect((await readProfile(store)).avatar).toBeNull()
    expect(phone.avatar).toBeNull()
  })

  it('pa rresht te cilësimeve (para hapave të parë) nuk shkruan', async () => {
    const store = createLocalStore(createDatabase(`profile-card-${crypto.randomUUID()}`), { userId: () => ME })
    expect(await saveProfile(store, { name: 'Arbri' })).toEqual({ ok: false, problem: 'no_settings' })
  })
})

describe('karta e miqve', () => {
  it('me internet rifreskohet me emrin dhe foton te payload.avatar', async () => {
    const { store, publisher, saved, phone } = await setup()
    expect(await saveProfile(store, { name: 'Arbri', avatar: PHOTO }, publisher, phone)).toEqual({ ok: true, published: true })
    expect(saved).toHaveLength(1)
    expect(saved[0].name).toBe('Arbri')
    expect(saved[0].payload.avatar).toBe(PHOTO)
    // Miku e lexon foton nga karta.
    expect(parseCard({ user_id: ME, name: saved[0].name, payload: saved[0].payload })?.avatar).toBe(PHOTO)
  })

  it('pa internet ruhet vetëm në telefon; karta nuk dërgohet', async () => {
    const { store, publisher, saved, setOnline, phone } = await setup()
    setOnline(false)
    expect(await saveProfile(store, { name: 'Arbri', avatar: PHOTO }, publisher, phone)).toEqual({ ok: true, published: false })
    expect(saved).toHaveLength(0)
    expect(await readProfile(store)).toEqual({ name: 'Arbri', avatar: PHOTO })
  })

  it('një gabim i serverit nuk e prish ruajtjen', async () => {
    const { store, publisher, setFail, phone } = await setup()
    setFail(true)
    expect(await saveProfile(store, { name: 'Arbri' }, publisher, phone)).toEqual({ ok: true, published: false })
    expect((await readProfile(store)).name).toBe('Arbri')
  })

  it('pa emër nuk krijohet kartë, as me foto', async () => {
    const { store, publisher, saved, phone } = await setup()
    expect(await saveProfile(store, { avatar: PHOTO }, publisher, phone)).toEqual({ ok: true, published: false })
    expect(saved).toHaveLength(0)
  })

  it('heqja e fotos rifreskon kartën pa foto; emri mbetet', async () => {
    const { store, publisher, saved, phone } = await setup()
    await saveProfile(store, { name: 'Arbri', avatar: PHOTO }, publisher, phone)
    await saveProfile(store, { avatar: null }, publisher, phone)
    expect(saved.at(-1)?.name).toBe('Arbri')
    expect(saved.at(-1)?.payload.avatar).toBeUndefined()
  })

  it('parseCard pranon foto vetëm si JPEG base64 deri 16 000 shenja', () => {
    const card = (avatar: unknown) => parseCard({ user_id: ME, name: 'Arbri', payload: { avatar } })?.avatar
    expect(card(PHOTO)).toBe(PHOTO)
    expect(card('data:image/png;base64,AAAA')).toBeNull()
    expect(card(AVATAR_PREFIX + 'A'.repeat(AVATAR_MAX_CHARS))).toBeNull()
    expect(card('https://example.com/a.jpg')).toBeNull()
    expect(card(42)).toBeNull()
    expect(card(undefined)).toBeNull()
  })
})

describe('foto nga telefoni tjetër', () => {
  it('pas sinkronizimit kopja e telefonit ndjek rreshtin', async () => {
    const { store, phone } = await setup()
    await saveProfile(store, { name: 'Arbri', avatar: PHOTO }, undefined, { getAvatar: () => null, setAvatar: () => {}, getName: () => null, setName: () => {} })
    await adoptSavedProfile(store, phone)
    expect(phone.avatar).toBe(PHOTO)
    expect(phone.name).toBe('Arbri')
  })

  it('pa rresht cilësimesh (llogari e re në këtë telefon) kopjet e mëparshme hiqen', async () => {
    const { createDatabase } = await import('./db')
    const { createLocalStore } = await import('./store')
    const empty = createLocalStore(createDatabase(`profile-empty-${crypto.randomUUID()}`), { userId: () => '22222222-2222-4222-8222-222222222222' })
    const { phone } = await setup()
    phone.avatar = PHOTO
    phone.name = 'Arbri'
    await adoptSavedProfile(empty, phone)
    expect(phone).toMatchObject({ avatar: null, name: null })
  })
})
