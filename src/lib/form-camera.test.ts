import { cameraConstraints, cameraErrorReason, clipTime, openCamera, openPhotoCamera, openStream, photoConstraints, pickVideoType } from './form-camera'

/** Një rrymë e rreme: vetëm ajo që lexon `form-camera` (pista, drejtimi i kamerës, ndalimi). */
function fakeStream(facingMode?: string) {
  const track = { stop: vi.fn(), getSettings: () => ({ facingMode }) }
  return { stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream, track }
}

const getUserMedia = vi.fn<(constraints: MediaStreamConstraints) => Promise<MediaStream>>()
const withDevices = (devices: unknown) => Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: devices })

describe('kamera e videos së formës', () => {
  it('zgjedh MP4 kur WebView-i e regjistron (Chrome 126+), përndryshe WebM', () => {
    expect(pickVideoType(() => true)).toEqual({ mimeType: 'video/mp4;codecs=avc1', type: 'video/mp4' })
    expect(pickVideoType((mime) => mime === 'video/mp4')).toEqual({ mimeType: 'video/mp4', type: 'video/mp4' })
    expect(pickVideoType((mime) => mime.startsWith('video/webm'))).toEqual({ mimeType: 'video/webm;codecs=vp9', type: 'video/webm' })
    expect(pickVideoType((mime) => mime === 'video/webm')).toEqual({ mimeType: 'video/webm', type: 'video/webm' })
    expect(pickVideoType(() => false)).toBeNull()
  })

  it('kërkon vetëm videon (pa zë), 720p me 30 kuadro, me kamerën e zgjedhur', () => {
    expect(cameraConstraints('environment')).toEqual({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
    })
    expect(cameraConstraints('user').video).toMatchObject({ facingMode: { ideal: 'user' } })
  })

  it('arsyeja kur kamera nuk hapet: leja, mungesa e kamerës, ose WebView pa regjistrim', () => {
    expect(cameraErrorReason(new DOMException('x', 'NotAllowedError'))).toBe('denied')
    expect(cameraErrorReason(new DOMException('x', 'SecurityError'))).toBe('denied')
    expect(cameraErrorReason(new DOMException('x', 'NotFoundError'))).toBe('unavailable')
    expect(cameraErrorReason(new DOMException('x', 'NotReadableError'))).toBe('unavailable')
    expect(cameraErrorReason(new Error('çfarëdo'))).toBe('unavailable')
  })

  it('koha e videos: 0:24, 1:00, me sekonda të plota', () => {
    expect(clipTime(0)).toBe('0:00')
    expect(clipTime(24.2)).toBe('0:24')
    expect(clipTime(59.6)).toBe('0:59')
    expect(clipTime(60)).toBe('1:00')
    expect(clipTime(75)).toBe('1:15')
  })
})

describe('rryma e kamerës dhe fotoja e progresit (V192)', () => {
  beforeEach(() => {
    getUserMedia.mockReset()
    withDevices({ getUserMedia })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('fotoja kërkon vetëm videon, 4:3, deri në 1920 × 1440', () => {
    expect(photoConstraints('user')).toEqual({ audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: 1920 }, height: { ideal: 1440 } } })
  })

  it('fotoja hapet edhe pa MediaRecorder; videoja jo', async () => {
    expect(typeof MediaRecorder).toBe('undefined')
    const { stream } = fakeStream('environment')
    getUserMedia.mockResolvedValue(stream)
    await expect(openPhotoCamera('environment')).resolves.toEqual({ stream, facing: 'environment' })
    getUserMedia.mockClear()
    await expect(openCamera('environment')).rejects.toMatchObject({ reason: 'unsupported' })
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('arsyeja e refuzimit; pa getUserMedia: "unsupported"', async () => {
    getUserMedia.mockRejectedValue(new DOMException('x', 'NotAllowedError'))
    await expect(openStream(photoConstraints('environment'))).rejects.toMatchObject({ reason: 'denied' })
    getUserMedia.mockRejectedValue(new DOMException('x', 'NotReadableError'))
    await expect(openStream(photoConstraints('environment'))).rejects.toMatchObject({ reason: 'unavailable' })
    withDevices(undefined)
    await expect(openStream(photoConstraints('environment'))).rejects.toMatchObject({ reason: 'unsupported' })
  })

  it('e përparmja që mungon: hapet e pasmja, dhe drejtimi thotë cila u hap vërtet', async () => {
    const { stream } = fakeStream('environment')
    // Një telefon që e refuzon kërkesën.
    getUserMedia.mockRejectedValueOnce(new DOMException('x', 'NotFoundError')).mockResolvedValueOnce(stream)
    await expect(openPhotoCamera('user')).resolves.toEqual({ stream, facing: 'environment' })
    expect(getUserMedia.mock.calls.map(([constraints]) => (constraints.video as MediaTrackConstraints).facingMode)).toEqual([{ ideal: 'user' }, { ideal: 'environment' }])
    // Një telefon që jep heshturazi të pasmen (`ideal`): pamja nuk duhet pasqyruar.
    getUserMedia.mockResolvedValueOnce(stream)
    await expect(openPhotoCamera('user')).resolves.toMatchObject({ facing: 'environment' })
  })

  it('pa drejtim te pista (kompjuteri) vlen ai që u kërkua; leja e refuzuar nuk kërkohet dy herë', async () => {
    getUserMedia.mockResolvedValueOnce(fakeStream(undefined).stream)
    await expect(openPhotoCamera('user')).resolves.toMatchObject({ facing: 'user' })
    getUserMedia.mockReset()
    getUserMedia.mockRejectedValue(new DOMException('x', 'NotAllowedError'))
    await expect(openPhotoCamera('user')).rejects.toMatchObject({ reason: 'denied' })
    expect(getUserMedia).toHaveBeenCalledTimes(1)
  })
})
