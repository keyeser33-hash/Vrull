// Muzika ime (V137): marrëveshja e plugin-it `LocalMusic` (LocalMusicPlugin.kt) nga ana e JS-it.

export const VRULL_PACKAGE = 'al.traininghub.app'
export const VRULL_APP_NAME = 'Vrull'

/** Një skedar audio i zgjedhur: lidhja `content://` (ose `file://` brenda dosjes së app-it) dhe etiketat. */
export interface LocalTrack {
  uri: string
  title: string
  artist: string | null
  durationMs: number | null
  /** Plugin-i nuk e mori lejen e qëndrueshme: skedari hyn në listë si "Nuk gjendet". */
  missing?: boolean
}

export type LocalStatus = 'playing' | 'paused' | 'buffering' | 'stopped' | 'none'

/** Ngjarja `state` dhe `getState()` e plugin-it. */
export interface LocalPlayerState {
  status: LocalStatus
  index: number
  uri: string | null
  title: string | null
  artist: string | null
  durationMs: number | null
  positionMs: number
  /** Ora e telefonit (ms) kur u mat `positionMs`; JS-i e vazhdon vetë gjatë luajtjes. */
  positionAt: number
  shuffle: boolean
  /** Skedari që nuk u hap (u fshi ose u zhvendos): JS-i e shënon `missing`. */
  missingUri?: string
  /** Vetëm te `getState()`: radha e plotë, që pas rinisjes së WebView-së `queue` të rindërtohet. */
  queue?: { uri: string; title: string | null; artist: string | null }[]
}

export interface QueueRequest {
  tracks: LocalTrack[]
  index: number
  positionMs: number
  play: boolean
}

export interface LocalMusicBridge {
  /** Plugin-i ekziston (vetëm app-i në Android). */
  available(): boolean
  pickFiles(): Promise<{ tracks: LocalTrack[] }>
  /** `folder`: URI-ja e dosjes (leja e pemës), kur zgjidhet dosje. */
  pickFolder(): Promise<{ tracks: LocalTrack[]; folder?: string }>
  setQueue(request: QueueRequest): Promise<void>
  play(): Promise<void>
  pause(): Promise<void>
  next(): Promise<void>
  previous(): Promise<void>
  seekTo(options: { positionMs: number }): Promise<void>
  skipTo(options: { index: number }): Promise<void>
  setShuffle(options: { on: boolean }): Promise<void>
  stop(): Promise<void>
  getState(): Promise<LocalPlayerState>
  checkFiles(options: { uris: string[] }): Promise<{ missing: string[] }>
  releaseFiles(options: { uris: string[] }): Promise<void>
  /** Liron çdo leje të qëndrueshme të app-it (skedarët dhe dosjet). */
  releaseAll(): Promise<void>
  addListener(event: 'state', listener: (state: LocalPlayerState) => void): Promise<{ remove: () => Promise<void> }>
}
