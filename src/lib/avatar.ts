// Fotoja e profilit (V116): prerje katrore në qendër, 128 px, JPEG që hyn në 12 KB dhe në 16 000 shenja të data URL-it
// (kufiri i kolonës `user_settings.avatar`). Pjesët e pastra (prerja, kufiri, kodimi) provohen pa canvas; vizatimi
// i vërtetë është te `avatarFromFile`.

export const AVATAR_SIZE = 128
export const AVATAR_MAX_BYTES = 12 * 1024
export const AVATAR_MAX_CHARS = 16_000
export const AVATAR_PREFIX = 'data:image/jpeg;base64,'

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** Katrori në qendër të një imazhi `width` × `height`. */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height)
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), side }
}

/** Sa bajtë ka JPEG-u brenda një data URL-i. */
export function dataUrlBytes(url: string): number {
  const body = url.slice(AVATAR_PREFIX.length)
  const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0
  return Math.floor((body.length * 3) / 4) - padding
}

/** A është kjo një foto profili e vlefshme: data URL JPEG, base64, brenda kufijve. */
export function isAvatar(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith(AVATAR_PREFIX) || value.length > AVATAR_MAX_CHARS) return false
  return BASE64.test(value.slice(AVATAR_PREFIX.length))
}

/** Hyn në kufijtë: 12 KB JPEG dhe 16 000 shenja (e dyta është më e ngushta, sepse base64 shton një të tretën). */
export const fitsAvatar = (url: string) => isAvatar(url) && dataUrlBytes(url) <= AVATAR_MAX_BYTES

/**
 * Kodon me cilësi gjithnjë më të ulët derisa foto hyn në kufi. `render(quality)` kthen data URL-in; null kur
 * as cilësia më e ulët nuk mjafton.
 */
export function encodeAvatar(render: (quality: number) => string): string | null {
  for (let step = 0; step <= 16; step++) {
    const url = render(Math.round((0.9 - step * 0.05) * 100) / 100)
    if (fitsAvatar(url)) return url
  }
  return null
}

/** Foto nga galeria → data URL i gatshëm për `user_settings.avatar`; null kur s'lexohet ose s'ngushtohet. */
export async function avatarFromFile(file: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const { x, y, side } = squareCrop(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
    // PNG me tejdukshmëri: JPEG-u e bën të zezë, ndaj poshtë vihet e bardha.
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = 'white'
    context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
    bitmap.close?.()
    return encodeAvatar((quality) => canvas.toDataURL('image/jpeg', quality))
  } catch {
    return null
  }
}
