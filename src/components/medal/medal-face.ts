import { VRULL_ICONS } from '@/components/ui/icon-paths-vrull'
import { VRULL_MARK } from '@/components/ui/vrull-mark'

// Faqet e medaljes (V232c): ikona ose numri i arritjes dhe shenja e Vrullit mbrapa, të vizatuara te
// canvas për ngjyrën dhe për relievin (bump). Pa asete: gjithçka vjen nga kodi.

export const FACE_SIZE = 512

export type MedalFaceMark = { icon: keyof typeof VRULL_ICONS } | { number: string } | { mark: true }

/** Shenja si imazh me ngjyrën e dhënë (ikonat janë SVG me `currentColor`). */
async function iconImage(markup: string, color: string): Promise<HTMLImageElement> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${FACE_SIZE}" height="${FACE_SIZE}" fill="none" stroke="${color}" color="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  return image
}

async function drawer(face: MedalFaceMark, color: string): Promise<(ctx: CanvasRenderingContext2D) => void> {
  const middle = FACE_SIZE / 2
  if ('icon' in face) {
    const image = await iconImage(VRULL_ICONS[face.icon], color)
    const side = FACE_SIZE * 0.52
    return (ctx) => ctx.drawImage(image, middle - side / 2, middle - side / 2, side, side)
  }
  if ('number' in face) {
    const size = FACE_SIZE * (face.number.length > 2 ? 0.44 : 0.56)
    const spec = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`
    await document.fonts?.load(spec, face.number).catch(() => [])
    return (ctx) => {
      ctx.fillStyle = color
      ctx.font = spec
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(face.number, middle, middle + size * 0.04)
    }
  }
  return (ctx) => {
    const side = FACE_SIZE * 0.62
    ctx.save()
    ctx.translate(middle - side / 2, middle - side / 2)
    ctx.scale(side / VRULL_MARK.size, side / VRULL_MARK.size)
    ctx.strokeStyle = color
    ctx.lineWidth = VRULL_MARK.stroke
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke(new Path2D(VRULL_MARK.path))
    ctx.restore()
  }
}

function canvas(background: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas')
  element.width = FACE_SIZE
  element.height = FACE_SIZE
  const ctx = element.getContext('2d')
  if (!ctx) throw new Error('canvas 2D mungon')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, FACE_SIZE, FACE_SIZE)
  return [element, ctx]
}

/** Harta e ngjyrës dhe ajo e relievit të një faqeje: unaza dhe shenja ngrihen mbi monedhë. */
export async function medalFace(face: MedalFaceMark, coin: string, ink: string): Promise<{ color: HTMLCanvasElement; bump: HTMLCanvasElement }> {
  const [painted, raised, shadowed] = await Promise.all([drawer(face, ink), drawer(face, 'white'), drawer(face, 'black')])
  const ring = (ctx: CanvasRenderingContext2D, stroke: string) => {
    ctx.strokeStyle = stroke
    ctx.lineWidth = FACE_SIZE * 0.022
    ctx.beginPath()
    ctx.arc(FACE_SIZE / 2, FACE_SIZE / 2, FACE_SIZE * 0.4, 0, Math.PI * 2)
    ctx.stroke()
  }

  const [color, colorContext] = canvas(coin)
  // Hija poshtë shenjës e ngre atë edhe kur drita bie drejt.
  colorContext.save()
  colorContext.globalAlpha = 0.28
  colorContext.translate(0, FACE_SIZE * 0.018)
  shadowed(colorContext)
  colorContext.restore()
  colorContext.save()
  colorContext.globalAlpha = 0.45
  ring(colorContext, ink)
  colorContext.restore()
  painted(colorContext)

  const [bump, bumpContext] = canvas('black')
  bumpContext.filter = `blur(${FACE_SIZE * 0.008}px)`
  ring(bumpContext, 'white')
  raised(bumpContext)
  return { color, bump }
}
