import type { NowPlaying } from '@/lib/music'

// Burimi i "Trupi në ritëm" (V137): luajtësi i Vrullit kur ka një këngë (luan, ose është në pauzë dhe asnjë app tjetër
// nuk luan); kur luan një app tjetër dhe Vrulli jo, mbetet ai. Pa UI.

export type MusicSource = 'vrull' | 'other'

const isActive = (session: NowPlaying) => session.status === 'playing' || session.status === 'buffering'

export function chooseSource(local: NowPlaying | null, other: NowPlaying | null): { source: MusicSource; session: NowPlaying } | null {
  if (local && (isActive(local) || !other || !isActive(other))) return { source: 'vrull', session: local }
  return other ? { source: 'other', session: other } : null
}
