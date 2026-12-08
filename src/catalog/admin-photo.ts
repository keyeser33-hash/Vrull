import { crop43, PHOTO_LONG_SIDE, PHOTO_MAX_BYTES } from './admin'
import { fitWithin } from '@/lib/image'

// Fotoja e pjatës para ngarkimit (V136): prerja 4:3 në qendër, 1 200 px në anën e gjatë, JPEG; nëse kalon 512 KB,
// cilësia ulet. Përdor canvas-in e shfletuesit, ndaj nuk provohet në jsdom (ekrani e merr si varësi të injektuar).

const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]

export async function preparePhoto(file: Blob): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const crop = crop43(bitmap.width, bitmap.height)
  const size = fitWithin(crop.width, crop.height, PHOTO_LONG_SIDE)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas')
  context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height)
  bitmap.close()
  let last: ArrayBuffer | null = null
  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new Error('canvas')
    last = await blob.arrayBuffer()
    if (last.byteLength <= PHOTO_MAX_BYTES) return last
  }
  // Edhe me cilësinë më të ulët mbetet mbi kufirin: kova do ta refuzonte.
  throw new Error('too_big')
}
