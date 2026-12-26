import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { LocalDatabase } from '@/data/db'
import type { Pose } from '@/data/photos'
import type { LocalStore } from '@/data/store'
import { language } from '@/i18n'

// Kamera e fotove me hijen (V192), me store të vërtetë: hija nga një ditë më e hershme, kohëmatësi, pasqyra e kamerës së
// përparme, shikimi para ruajtjes, poza tjetër, galeria kur kamera s'hapet, dhe kamera që fiket në sfond e me butonin
// mbrapa. jsdom s'ka kamerë, video dhe canvas: maskohen getUserMedia, përmasat e videos dhe vizatimi. Ora është 22.12.2026.
const NOW = new Date('2026-12-22T12:10:00')
const TODAY = '2026-12-22'

const data = vi.hoisted(() => ({ store: null as unknown as LocalStore, db: null as unknown as LocalDatabase }))
vi.mock('@/data/app-data', async () => {
  const { createDatabase } = await import('@/data/db')
  const { createLocalStore } = await import('@/data/store')
  const photoApi = await import('@/data/photos')
  const db = createDatabase(`photo-camera-ui-${crypto.randomUUID()}`)
  const store = createLocalStore(db, { userId: () => '11111111-1111-4111-8111-111111111111' })
  Object.assign(data, { store, db })
  const remote = {
    upload: async () => {},
    download: async (): Promise<ArrayBuffer> => {
      throw new Error('pa rrjet')
    },
  }
  return {
    store,
    photos: {
      timeline: () => photoApi.photoTimeline(store, db),
      add: (input: Parameters<typeof photoApi.addPhoto>[2]) => photoApi.addPhoto(store, db, input),
      remove: (id: string) => photoApi.removePhoto(store, db, id),
      data: (photo: { id: string; storagePath: string }) => photoApi.photoData(db, remote, photo),
    },
    useLocalQuery: (await import('@/test/local-query')).useLocalQueryFor(store),
  }
})

const compress = vi.hoisted(() => vi.fn<(file: Blob) => Promise<{ data: ArrayBuffer; width: number; height: number }>>())
vi.mock('@/lib/image', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/image')>()), compressPhoto: compress }))

const keepAwake = vi.hoisted(() => vi.fn())
vi.mock('@/lib/keep-awake', () => ({ useKeepAwake: keepAwake }))

const native = vi.hoisted(() => ({ isNative: false, listeners: [] as { event: string; listener: () => void }[], vibrate: vi.fn(async () => {}) }))
vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>()
  return { ...actual, Capacitor: { ...actual.Capacitor, isNativePlatform: () => native.isNative } }
})
vi.mock('@capacitor/haptics', () => ({ Haptics: { vibrate: native.vibrate } }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: (event: string, listener: () => void) => {
      const entry = { event, listener }
      native.listeners.push(entry)
      return Promise.resolve({ remove: () => Promise.resolve(void native.listeners.splice(native.listeners.indexOf(entry), 1)) })
    },
  },
}))
const appEvent = (event: 'pause' | 'resume') => act(() => native.listeners.filter((entry) => entry.event === event).forEach((entry) => entry.listener()))

/** Kamera e rreme: kush u kërkua, pista e fundit, dhe si përgjigjet. */
const camera = {
  asked: [] as string[],
  tracks: [] as { stop: ReturnType<typeof vi.fn> }[],
  answer: (facing: string): Promise<string> => Promise.resolve(facing),
}
const refuse = (name: string) => () => Promise.reject(new DOMException('x', name))
const getUserMedia = async (constraints: MediaStreamConstraints) => {
  const wanted = ((constraints.video as MediaTrackConstraints).facingMode as { ideal: string }).ideal
  camera.asked.push(wanted)
  const facingMode = await camera.answer(wanted)
  const track = { stop: vi.fn(), getSettings: () => ({ facingMode }) }
  camera.tracks.push(track)
  return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
}

const context = { drawImage: vi.fn(), scale: vi.fn(), translate: vi.fn() }

async function addPhotos(entries: [date: string, pose: Pose, bytes: number][]) {
  const { addPhoto } = await import('@/data/photos')
  for (const [date, pose, bytes] of entries) await addPhoto(data.store, data.db, { date, pose, data: new Uint8Array(bytes).buffer, width: 1200, height: 1600 })
}
const rows = async () => (await data.store.all('progress_photos')).map((row) => ({ date: row.date, pose: row.pose, width: row.width, bytes: row.bytes }))

async function renderAt(...entries: string[]) {
  const { PhotosPage } = await import('./photos')
  const router = createMemoryRouter(
    [
      { path: '/progresi', element: <h1>Progresi</h1> },
      { path: '/progresi/fotot', element: <PhotosPage /> },
    ],
    { initialEntries: entries },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** Kamera e hapur me kuadrin e parë: jsdom nuk luan video, ndaj ngjarja jepet me dorë. */
async function live(name = 'Kamera e fotove', shoot = 'Bëj foton') {
  const dialog = await screen.findByRole('dialog', { name })
  await waitFor(() => {
    fireEvent.loadedData(dialog.querySelector('video')!)
    expect(within(dialog).getByRole('button', { name: shoot })).toBeEnabled()
  })
  return dialog
}

/** Sekondat një nga një: çdo sekondë e numërimit niset pas rivizatimit të së mëparshmes. */
async function seconds(count: number) {
  for (let index = 0; index < count; index += 1) await act(() => vi.advanceTimersByTimeAsync(1000))
}

describe('Kamera e fotove me hijen (V192)', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    await import('@/data/app-data')
    await import('./photos')
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 1920 })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 1440 })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(new Blob(['kuadri i ri'], { type })))
    // Adresa mban madhësinë e skedarit: prova dallon cila foto tregohet.
    URL.createObjectURL = (blob) => `blob:${(blob as Blob).size}`
    URL.revokeObjectURL = () => {}
  })
  afterAll(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'mediaDevices')
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'videoWidth')
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'videoHeight')
  })
  beforeEach(async () => {
    await data.db.progress_photos.clear()
    await data.db._photo_files.clear()
    localStorage.clear()
    Object.assign(camera, { asked: [], tracks: [], answer: (facing: string) => Promise.resolve(facing) })
    compress.mockReset().mockImplementation(async (file) => ({ data: new Uint8Array(file.size).buffer, width: 1200, height: 1600 }))
    context.drawImage.mockReset()
    context.scale.mockReset()
    native.vibrate.mockClear()
    keepAwake.mockClear()
  })
  afterEach(() => {
    cleanup()
    native.isNative = false
    native.listeners = []
    act(() => language.set('sq'))
  })

  it('pllaka bosh hap kamerën me pozën e saj; fotoja shihet, ruhet sot, dhe vjen poza tjetër pa foto', async () => {
    await addPhotos([[TODAY, 'back', 5]])
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot')
    await user.click(await screen.findByRole('button', { name: 'Para: bëj foto' }))
    expect(router.state.location.search).toBe('?kamera=front')
    const dialog = await live()
    expect(camera.asked).toEqual(['environment'])
    expect(keepAwake).toHaveBeenCalledWith(true)
    const poses = within(within(dialog).getByRole('group', { name: 'Poza' }))
    expect(poses.getByRole('button', { name: 'Para' })).toHaveAttribute('aria-pressed', 'true')
    expect(poses.getByRole('button', { name: 'Mbrapa, e bërë sot' })).toBeInTheDocument()
    // Pa foto nga një ditë më e hershme s'ka hije.
    expect(within(dialog).getByText('Foto e parë: herën tjetër del si hije.')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /^Hija/ })).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    expect(await within(dialog).findByRole('img', { name: 'Fotoja e re' })).toHaveAttribute('src', 'blob:11')
    // Pikërisht mesi 3:4 i kuadrit 1920 × 1440, që tregon korniza.
    expect(context.drawImage).toHaveBeenCalledExactlyOnceWith(dialog.querySelector('video'), 420, 0, 1080, 1440, 0, 0, 1080, 1440)
    expect(await rows()).toHaveLength(1)
    await user.click(within(dialog).getByRole('button', { name: 'Ruaje' }))

    await waitFor(() => expect(router.state.location.search).toBe('?kamera=side'))
    expect(await rows()).toContainEqual({ date: TODAY, pose: 'front', width: 1200, bytes: 11 })
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Para, e bërë sot' })).toHaveAttribute('aria-pressed', 'false'))
    expect(within(dialog).queryByRole('img', { name: 'Fotoja e re' })).toBeNull()

    // Poza e fundit pa foto: pas saj kamera mbyllet te faqja e fotove, që e tregon.
    await user.click(within(await live()).getByRole('button', { name: 'Bëj foton' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Ruaje' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.search).toBe('')
    expect((await rows()).map((row) => row.pose).sort()).toEqual(['back', 'front', 'side'])
    expect(within(screen.getByRole('region', { name: 'Fotot e progresit' })).getByRole('button', { name: 'Anash, 22 dhjetor' })).toBeInTheDocument()
    await waitFor(() => expect(camera.tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true))
  })

  it('hija: fotoja e fundit e së njëjtës pozë para sotit, me datën; fiket me një prekje dhe kthehet mbi foton e marrë', async () => {
    await addPhotos([
      ['2026-11-01', 'front', 3],
      ['2026-12-08', 'front', 4],
      ['2026-12-15', 'side', 6],
      [TODAY, 'front', 5],
    ])
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    const toggle = await within(dialog).findByRole('button', { name: /^Hija\s?8 dhjetor$/ })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByTestId('photo-ghost')).toHaveAttribute('src', 'blob:4')
    await user.click(toggle)
    expect(within(dialog).queryByTestId('photo-ghost')).toBeNull()
    await user.click(toggle)

    // Pas marrjes shihet vetëm fotoja; hija kthehet kur kërkohet.
    await user.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    await within(dialog).findByRole('img', { name: 'Fotoja e re' })
    expect(within(dialog).queryByTestId('photo-ghost')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: /^Hija/ }))
    expect(within(dialog).getByTestId('photo-ghost')).toHaveAttribute('src', 'blob:4')
    // "Bëje përsëri" kthen pamjen e drejtpërdrejtë, pa ruajtur asgjë.
    await user.click(within(dialog).getByRole('button', { name: 'Bëje përsëri' }))
    expect(within(dialog).getByRole('button', { name: 'Bëj foton' })).toBeEnabled()
    expect(await rows()).toHaveLength(4)

    // Poza tjetër ka hijen e vet.
    await user.click(within(dialog).getByRole('button', { name: 'Anash' }))
    expect(await within(dialog).findByRole('button', { name: /^Hija\s?15 dhjetor$/ })).toBeInTheDocument()
    await waitFor(() => expect(within(dialog).getByTestId('photo-ghost')).toHaveAttribute('src', 'blob:6'))
  })

  it('hija nga telefoni tjetër, ende e pangarkuar: ekrani e thotë dhe fotoja bëhet pa të', async () => {
    await addPhotos([['2026-12-08', 'front', 4]])
    await data.db._photo_files.clear()
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    expect(await within(dialog).findByText('Hija pret ngarkimin nga telefoni tjetër.')).toBeInTheDocument()
    expect(within(dialog).queryByTestId('photo-ghost')).toBeNull()
  })

  it('kamera e përparme: pasqyrohen videoja dhe hija bashkë, fotoja ruhet pa u kthyer', async () => {
    await addPhotos([['2026-12-08', 'front', 4]])
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    let dialog = await live()
    const frame = within(dialog).getByTestId('photo-frame')
    expect(frame).not.toHaveClass('-scale-x-100')
    await user.click(within(dialog).getByRole('button', { name: 'Ndërro kamerën' }))
    dialog = await live()
    expect(camera.asked).toEqual(['environment', 'user'])
    expect(camera.tracks[0].stop).toHaveBeenCalled()
    expect(frame).toHaveClass('-scale-x-100')
    expect(frame).toContainElement(dialog.querySelector('video'))
    expect(frame).toContainElement(within(dialog).getByTestId('photo-ghost'))

    await user.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    await within(dialog).findByRole('img', { name: 'Fotoja e re' })
    expect(context.drawImage).toHaveBeenCalledTimes(1)
    expect(context.scale).not.toHaveBeenCalled()
    // Shihet siç ruhet.
    expect(frame).not.toHaveClass('-scale-x-100')
  })

  it('pa kamerë të përparme: punon e pasmja, pa pasqyrë, dhe ekrani e thotë', async () => {
    camera.answer = () => Promise.resolve('environment')
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    await user.click(within(await live()).getByRole('button', { name: 'Ndërro kamerën' }))
    const dialog = await live()
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Kamera e përparme nuk u gjet. Po përdoret e pasmja.')
    expect(within(dialog).getByTestId('photo-frame')).not.toHaveClass('-scale-x-100')
    expect(within(dialog).getByRole('button', { name: 'Ndërro kamerën' })).toBeDisabled()
  })

  it('kohëmatësi: numëron me numër të madh, merr foton në fund me dridhje, dhe zgjedhja mbahet mend', async () => {
    native.isNative = true
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    const timer = within(within(dialog).getByRole('group', { name: 'Kohëmatësi' }))
    expect(timer.getByRole('button', { name: /^0\s?s$/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(timer.getByRole('button', { name: /^5\s?s$/ }))
    // Kohëmatësit e rremë vetëm këtu: Testing Library pret me ata të vërtetët.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: NOW })
    try {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
      expect(within(dialog).getByRole('timer', { name: /^Fotoja pas 5\ss$/ })).toHaveTextContent('5')
      expect(within(dialog).getByRole('button', { name: 'Ndërro kamerën' })).toBeDisabled()
      // Lexuesi i ekranit: në nisje, te 3, dhe kur fotoja u mor; jo çdo sekondë.
      const spoken = dialog.querySelector('[aria-live=polite]')!
      expect(spoken).toHaveTextContent(/^Fotoja pas 5\ss$/)
      await seconds(1)
      expect(spoken).toHaveTextContent(/^Fotoja pas 5\ss$/)
      await seconds(3)
      expect(spoken).toHaveTextContent(/^Fotoja pas 3\ss$/)
      expect(within(dialog).getByRole('timer')).toHaveTextContent('1')
      expect(context.drawImage).not.toHaveBeenCalled()
      expect(native.vibrate).not.toHaveBeenCalled()
      await seconds(1)
      expect(within(dialog).queryByRole('timer')).toBeNull()
      expect(context.drawImage).toHaveBeenCalledTimes(1)
      expect(native.vibrate).toHaveBeenCalledTimes(1)
      expect(spoken).toHaveTextContent('Fotoja e re')

      // Një prekje e dytë e ndal numërimin.
      fireEvent.click(within(dialog).getByRole('button', { name: 'Bëje përsëri' }))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
      await seconds(2)
      fireEvent.click(within(dialog).getByRole('button', { name: 'Ndalo numërimin' }))
      await seconds(10)
      expect(context.drawImage).toHaveBeenCalledTimes(1)
    } finally {
      vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    }
    cleanup()
    await renderAt('/progresi/fotot?kamera=front')
    expect(within(await live()).getByRole('button', { name: /^5\s?s$/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('app-i në sfond: numërimi anulohet, kamera fiket, dhe rihapet kur kthehet', async () => {
    native.isNative = true
    localStorage.setItem('th-photo-timer', '10')
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    expect(within(dialog).getByRole('timer')).toBeInTheDocument()
    appEvent('pause')
    expect(within(dialog).queryByRole('timer')).toBeNull()
    expect(camera.tracks[0].stop).toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Bëj foton' })).toBeDisabled()
    appEvent('resume')
    await live()
    expect(camera.asked).toEqual(['environment', 'environment'])
    expect(camera.tracks[1].stop).not.toHaveBeenCalled()
    expect(within(dialog).queryByRole('timer')).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('leja e refuzuar: ekrani e thotë, galeria është veprimi kryesor dhe fotoja prej saj shihet para ruajtjes', async () => {
    camera.answer = refuse('NotAllowedError')
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot?kamera=side')
    const dialog = await screen.findByRole('dialog', { name: 'Kamera e fotove' })
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Vrull nuk e ka lejen e kamerës. Lejoje te cilësimet e telefonit, ose zgjidh një foto nga galeria.')
    expect(within(dialog).queryByRole('button', { name: 'Bëj foton' })).toBeNull()
    const gallery = within(dialog).getByLabelText('Zgjidh nga galeria')
    expect(gallery.closest('label')).toHaveClass('bg-ember')
    // Pa `capture`: hapet galeria, jo kamera e sistemit.
    expect(gallery).not.toHaveAttribute('capture')
    await user.upload(gallery, new File(['nga galeria, 23 bajte.'], 'foto.jpg', { type: 'image/jpeg' }))
    expect(await within(dialog).findByRole('img', { name: 'Fotoja e re' })).toBeInTheDocument()
    expect(await rows()).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Ruaje' }))
    await waitFor(() => expect(router.state.location.search).toBe('?kamera=back'))
    expect(await rows()).toEqual([{ date: TODAY, pose: 'side', width: 1200, bytes: 22 }])

    // "Provo përsëri", pasi leja u dha.
    camera.answer = (facing) => Promise.resolve(facing)
    await user.click(within(dialog).getByRole('button', { name: 'Provo përsëri' }))
    await live()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(within(dialog).getByLabelText('Zgjidh nga galeria')).toBeInTheDocument()
  })

  // Android-i: kërkesa hap dritaren (pause), përgjigjja vjen, app-i kthehet (resume). Kur leja është refuzuar
  // përgjithmonë, e njëjta gjë ndodh pa asnjë prekje. Radha e përgjigjes dhe e kthimit nuk është e sigurt.
  it.each([
    ['para', 5, 15],
    ['pas', 15, 5],
  ])('dritarja e lejes e çon app-in në sfond: refuzimi %s kthimit nuk e kërkon lejen pa fund, vetëm kur kthehesh nga cilësimet', async (_, answerAfter, resumeAfter) => {
    native.isNative = true
    const emit = (event: string) => native.listeners.filter((entry) => entry.event === event).forEach((entry) => entry.listener())
    camera.answer = () =>
      new Promise((_resolve, reject) => {
        setTimeout(() => emit('pause'), 1)
        setTimeout(() => emit('resume'), resumeAfter)
        setTimeout(() => reject(new DOMException('x', 'NotAllowedError')), answerAfter)
      })
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await screen.findByRole('dialog', { name: 'Kamera e fotove' })
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Vrull nuk e ka lejen e kamerës.')
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    const before = camera.asked.length
    expect(before).toBeLessThanOrEqual(3)
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(camera.asked).toHaveLength(before)

    // Përdoruesi e jep lejen te cilësimet dhe kthehet: kamera hapet vetë.
    camera.answer = (facing) => Promise.resolve(facing)
    appEvent('pause')
    appEvent('resume')
    await live()
    expect(camera.asked).toHaveLength(before + 1)
  })

  it('kamera e zënë ose pa getUserMedia: arsyeja dhe galeria', async () => {
    camera.answer = refuse('NotReadableError')
    await renderAt('/progresi/fotot?kamera=front')
    expect(await screen.findByRole('alert')).toHaveTextContent('Kamera nuk u hap. Mbyll app-et e tjera që e përdorin, ose zgjidh një foto nga galeria.')
    expect(screen.getByRole('button', { name: 'Provo përsëri' })).toBeInTheDocument()
    cleanup()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    try {
      await renderAt('/progresi/fotot?kamera=front')
      expect(await screen.findByRole('alert')).toHaveTextContent('Ky telefon nuk e jep pamjen e kamerës brenda app-it. Zgjidh një foto nga galeria.')
      expect(screen.queryByRole('button', { name: 'Provo përsëri' })).toBeNull()
      expect(screen.getByLabelText('Zgjidh nga galeria')).toBeInTheDocument()
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
    }
  })

  it('ruajtja që dështon e mban foton dhe e thotë; prova e dytë e ruan', async () => {
    compress.mockRejectedValueOnce(new Error('pa vend'))
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    await user.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Ruaje' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Foto nuk u ruajt. Provo përsëri.')
    expect(within(dialog).getByRole('img', { name: 'Fotoja e re' })).toBeInTheDocument()
    expect(await rows()).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Ruaje' }))
    await waitFor(() => expect(router.state.location.search).toBe('?kamera=side'))
    expect(await rows()).toHaveLength(1)
    expect(within(dialog).queryByRole('alert')).toBeNull()
  })

  it('butoni mbrapa e mbyll kamerën dhe e fik; gjatë ruajtjes fotoja ruhet dhe kamera nuk rihapet', async () => {
    let finish = () => {}
    compress.mockImplementation((file) => new Promise((resolve) => (finish = () => resolve({ data: new Uint8Array(file.size).buffer, width: 1200, height: 1600 }))))
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot')
    await user.click(await screen.findByRole('button', { name: 'Para: bëj foto' }))
    const dialog = await live()
    // Ndërrimi i pozës nuk shton hapa te historia.
    await user.click(within(dialog).getByRole('button', { name: 'Anash' }))
    await user.click(within(await live()).getByRole('button', { name: 'Bëj foton' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Ruaje' }))
    expect(within(dialog).getByRole('button', { name: 'Po ruhet' })).toBeDisabled()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('')
    expect(camera.tracks.at(-1)!.stop).toHaveBeenCalled()
    act(() => finish())
    expect(await within(screen.getByRole('region', { name: 'Fotot e progresit' })).findByRole('button', { name: 'Anash, 22 dhjetor' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('mbrapa mbi një foto të paruajtur kthen te kamera; mbrapa sërish del te fotot, dhe "Mbyll kamerën" del menjëherë', async () => {
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot')
    await user.click(await screen.findByRole('button', { name: 'Para: bëj foto' }))
    const dialog = await live()
    await user.click(within(dialog).getByRole('button', { name: 'Bëj foton' }))
    // Fokusi shkon te "Ruaje", sepse shkrepësi iku.
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Ruaje' })).toHaveFocus())
    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('?kamera=front')
    expect(within(await live()).queryByRole('img', { name: 'Fotoja e re' })).toBeNull()
    // "Ruaje" iku: fokusi kthehet te shkrepësi, jo jashtë dialogut.
    expect(within(dialog).getByRole('button', { name: 'Bëj foton' })).toHaveFocus()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('')

    await user.click(await screen.findByRole('button', { name: 'Para: bëj foto' }))
    await user.click(within(await live()).getByRole('button', { name: 'Bëj foton' }))
    await screen.findByRole('button', { name: 'Ruaje' })
    await user.click(screen.getByRole('button', { name: 'Mbyll kamerën' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await rows()).toEqual([])
  })

  it('"Bëj fotot e sotme" nis te poza e parë pa foto sot, dhe ikën kur u bënë të tria', async () => {
    await addPhotos([['2026-12-08', 'front', 4], ['2026-12-08', 'side', 4], ['2026-12-08', 'back', 4], [TODAY, 'front', 4]])
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot')
    await user.click(await screen.findByRole('button', { name: 'Bëj fotot e sotme' }))
    expect(router.state.location.search).toBe('?kamera=side')
    cleanup()
    await addPhotos([[TODAY, 'side', 4], [TODAY, 'back', 4]])
    await renderAt('/progresi/fotot')
    expect(await screen.findByRole('link', { name: 'Krahaso' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bëj fotot e sotme' })).toBeNull()
  })

  it('foto nga galeria shihet dhe ruhet e tërë, pa hije mbi të', async () => {
    await addPhotos([['2026-12-08', 'front', 4]])
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live()
    expect(await within(dialog).findByRole('button', { name: /^Hija/ })).toBeInTheDocument()
    await user.upload(within(dialog).getByLabelText('Zgjidh nga galeria'), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))
    expect(await within(dialog).findByRole('img', { name: 'Fotoja e re' })).toHaveClass('object-contain')
    expect(within(dialog).queryByRole('button', { name: /^Hija/ })).toBeNull()
    expect(within(dialog).queryByTestId('photo-ghost')).toBeNull()
  })

  it('"Mbyll kamerën": te faqja e mëparshme; e hapur drejt nga adresa, te fotot', async () => {
    const user = userEvent.setup()
    let router = await renderAt('/progresi', '/progresi/fotot?kamera=front')
    await user.click(within(await live()).getByRole('button', { name: 'Mbyll kamerën' }))
    expect(await screen.findByRole('heading', { name: 'Progresi' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/progresi')
    cleanup()
    router = await renderAt('/progresi/fotot?kamera=front')
    // Ndërrimi i pozës nuk e harron që s'ka faqe para kësaj.
    await user.click(within(await live()).getByRole('button', { name: 'Anash' }))
    await user.click(within(await live()).getByRole('button', { name: 'Mbyll kamerën' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location).toMatchObject({ pathname: '/progresi/fotot', search: '' })
  })

  it('fleta e një fotoje: "Bëj foto të re sot" hap kamerën me pozën e saj; mbrapa kthen te fotot, pa fletën', async () => {
    await addPhotos([['2026-12-08', 'side', 4]])
    const user = userEvent.setup()
    const router = await renderAt('/progresi/fotot')
    const section = await screen.findByRole('region', { name: 'Fotot e progresit' })
    await user.click(within(section).getByRole('button', { name: 'Anash, 8 dhjetor' }))
    await user.click(await screen.findByRole('button', { name: 'Bëj foto të re sot' }))
    expect(router.state.location.search).toBe('?kamera=side')
    const dialog = await live()
    expect(await within(dialog).findByRole('button', { name: /^Hija\s?8 dhjetor$/ })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('')
  })

  it('në anglisht: pamja, hija, numërimi, shikimi dhe refuzimi, pa asnjë tekst shqip', async () => {
    act(() => language.set('en'))
    await addPhotos([['2026-12-08', 'front', 4]])
    localStorage.setItem('th-photo-timer', '10')
    const user = userEvent.setup()
    await renderAt('/progresi/fotot?kamera=front')
    const dialog = await live('Photo camera', 'Take photo')
    expect(await within(dialog).findByRole('button', { name: /^Overlay\s?8 December$/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('group', { name: 'Timer' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Take photo' }))
    expect(within(dialog).getByRole('timer', { name: /^Photo in 10\ss$/ })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Stop the countdown' }))
    await user.click(within(dialog).getByRole('button', { name: /^0\ss$/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Take photo' }))
    expect(await within(dialog).findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Retake' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[ëç]/)
    cleanup()
    camera.answer = refuse('NotAllowedError')
    await renderAt('/progresi/fotot?kamera=front')
    expect(await screen.findByRole('alert')).toHaveTextContent('Vrull doesn’t have camera access. Allow it in your phone’s settings, or choose a photo from the gallery.')
    expect(screen.getByLabelText('Choose from gallery')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/[ëç]/)
  })
})
