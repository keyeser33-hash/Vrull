import { cropToJpeg, fitWithin } from './image'

describe('madhësia e fotos së kompresuar', () => {
  it('ana më e gjatë deri në 1600 px, me të njëjtin raport', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1601, 1, 1600)).toEqual({ width: 1600, height: 1 })
  })
})

describe('prerja e kuadrit nga kamera (V192)', () => {
  // jsdom s'ka canvas: maskohen vetëm vizatimi dhe kthimi në skedar.
  const drawImage = vi.fn()
  afterEach(() => {
    vi.restoreAllMocks()
    drawImage.mockReset()
  })
  const video = {} as HTMLVideoElement

  it('vizaton vetëm drejtkëndëshin e prerjes, në madhësinë e vet, dhe jep JPEG', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never)
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(new Blob(['x'], { type })))
    const blob = await cropToJpeg(video, { x: 420, y: 0, width: 1080, height: 1440 })
    expect(drawImage).toHaveBeenCalledExactlyOnceWith(video, 420, 0, 1080, 1440, 0, 0, 1080, 1440)
    expect(blob.type).toBe('image/jpeg')
    expect(toBlob.mock.contexts[0]).toMatchObject({ width: 1080, height: 1440 })
  })

  it('pa canvas ose pa skedar: gabim, jo foto bosh', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    await expect(cropToJpeg(video, { x: 0, y: 0, width: 3, height: 4 })).rejects.toThrow()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(null))
    await expect(cropToJpeg(video, { x: 0, y: 0, width: 3, height: 4 })).rejects.toThrow()
  })
})
