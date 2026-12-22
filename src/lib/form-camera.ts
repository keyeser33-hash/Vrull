import { FORM_VIDEO_LIMITS, type VideoType } from '@/data/form-videos'

// Kamera brenda app-it: rryma (`openStream`), kuadri i fotos së progresit (V192) dhe videoja e formës
// (V2-E1-13, SPEC §12), me getUserMedia dhe MediaRecorder të WebView-it, pa varësi të re. Capacitor e
// kalon kërkesën e kamerës te leja CAMERA e Android-it (BridgeWebChromeClient.onPermissionRequest). Kështu
// app-i vendos gjatësinë, rezolucionin dhe shpejtësinë e bitëve: kamera e sistemit (<input capture>) nuk
// merr kufij, një video 1080p prej 30 s kalon 50 MB (kufirin e një ngarkimi në planin falas), dhe nuk
// tregon dot hijen e një fotoje mbi pamjen.

export type Facing = 'environment' | 'user'

const CANDIDATES: readonly { mimeType: string; type: VideoType }[] = [
  { mimeType: 'video/mp4;codecs=avc1', type: 'video/mp4' },
  { mimeType: 'video/mp4', type: 'video/mp4' },
  { mimeType: 'video/webm;codecs=vp9', type: 'video/webm' },
  { mimeType: 'video/webm;codecs=vp8', type: 'video/webm' },
  { mimeType: 'video/webm', type: 'video/webm' },
]

/** MP4 kur WebView-i e regjistron (Chrome 126+, MP4 i fragmentuar), përndryshe WebM; null pa regjistrim. */
export function pickVideoType(isSupported: (mimeType: string) => boolean) {
  return CANDIDATES.find((candidate) => isSupported(candidate.mimeType)) ?? null
}

/** Vetëm videoja, pa zë (pa lejen e mikrofonit dhe më e vogël), 720p me 30 kuadro. */
export function cameraConstraints(facing: Facing): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: FORM_VIDEO_LIMITS.width },
      height: { ideal: FORM_VIDEO_LIMITS.height },
      frameRate: { ideal: FORM_VIDEO_LIMITS.frameRate, max: FORM_VIDEO_LIMITS.frameRate },
    },
  }
}

/** Fotoja e progresit (V192): vetëm videoja, 4:3 si sensori, që prerja 3:4 e një telefoni në këmbë të mos humbë asgjë. */
export function photoConstraints(facing: Facing): MediaStreamConstraints {
  return { audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } } }
}

export type CameraErrorReason = 'denied' | 'unavailable' | 'unsupported'

export class CameraError extends Error {
  readonly reason: CameraErrorReason
  constructor(reason: CameraErrorReason) {
    super(`Kamera nuk u hap: ${reason}`)
    this.reason = reason
  }
}

/** "denied" kur leja e kamerës mungon; "unavailable" për çdo arsye tjetër (pa kamerë, e zënë). */
export function cameraErrorReason(error: unknown): CameraErrorReason {
  if (error instanceof CameraError) return error.reason
  const name = (error as { name?: string } | null)?.name
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable'
}

/** "0:24": minutat dhe sekondat e plota. */
export function clipTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** Një regjistrim i mbaruar, para se të ruhet. */
export interface Take {
  blob: Blob
  type: VideoType
  durationS: number
  width: number | null
  height: number | null
}

export interface Camera {
  stream: MediaStream
  facing: Facing
  /** Nis regjistrimin; te kufiri i gjatësisë thërret `onLimit` (që zakonisht thërret `stop`). */
  record(onLimit: () => void): void
  stop(): Promise<Take>
  /** Fik kamerën; një regjistrim i hapur hidhet. */
  close(): void
}

/** Rryma e kamerës, pa regjistrim; çdo refuzim del si `CameraError` me arsyen. */
export async function openStream(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('unsupported')
  try {
    return await navigator.mediaDevices.getUserMedia(constraints)
  } catch (error) {
    throw new CameraError(cameraErrorReason(error))
  }
}

export function stopStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

export interface PhotoCamera {
  stream: MediaStream
  /** Kamera që u hap vërtet, jo ajo që u kërkua. */
  facing: Facing
}

/**
 * Kamera e fotos së progresit: pa MediaRecorder. Kur e përparmja mungon, disa telefona e refuzojnë kërkesën dhe disa
 * japin heshturazi të pasmen; në të dyja rastet hapet e pasmja dhe `facing` e thotë, që pamja të mos pasqyrohet kot.
 */
export async function openPhotoCamera(facing: Facing): Promise<PhotoCamera> {
  let asked = facing
  let stream: MediaStream
  try {
    stream = await openStream(photoConstraints(facing))
  } catch (error) {
    if (facing !== 'user' || cameraErrorReason(error) !== 'unavailable') throw error
    asked = 'environment'
    stream = await openStream(photoConstraints(asked))
  }
  const actual = stream.getVideoTracks()[0]?.getSettings().facingMode
  return { stream, facing: actual === 'user' || actual === 'environment' ? actual : asked }
}

export async function openCamera(facing: Facing): Promise<Camera> {
  const format = typeof MediaRecorder === 'undefined' ? null : pickVideoType((mimeType) => MediaRecorder.isTypeSupported(mimeType))
  if (!format) throw new CameraError('unsupported')
  const stream = await openStream(cameraConstraints(facing))
  let recorder: MediaRecorder | null = null
  // Skedari i regjistrimit të hapur, kur MediaRecorder-i ndalet.
  let finished: Promise<Blob> | null = null
  let limit: ReturnType<typeof setTimeout> | undefined
  let startedAt = 0
  return {
    stream,
    facing,
    record(onLimit) {
      const chunks: Blob[] = []
      const active = new MediaRecorder(stream, { mimeType: format.mimeType, videoBitsPerSecond: FORM_VIDEO_LIMITS.videoBitsPerSecond })
      active.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      })
      finished = new Promise((resolve) => active.addEventListener('stop', () => resolve(new Blob(chunks, { type: format.type }))))
      recorder = active
      active.start(1000)
      startedAt = performance.now()
      limit = setTimeout(onLimit, FORM_VIDEO_LIMITS.maxSeconds * 1000)
    },
    async stop() {
      clearTimeout(limit)
      const active = recorder
      const file = finished
      recorder = null
      finished = null
      if (!active || !file || active.state === 'inactive') throw new Error('Nuk ka regjistrim.')
      const durationS = Math.min((performance.now() - startedAt) / 1000, FORM_VIDEO_LIMITS.maxSeconds)
      const settings = stream.getVideoTracks()[0]?.getSettings() ?? {}
      active.stop()
      return { blob: await file, type: format.type, durationS, width: settings.width ?? null, height: settings.height ?? null }
    },
    close() {
      clearTimeout(limit)
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      recorder = null
      finished = null
      stopStream(stream)
    },
  }
}
