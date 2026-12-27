import { BACK, FRONT, type Shape, SILHOUETTE } from '@/body/figure-regions'
import { facesBack } from '@/body/model-focus'
import { MUSCLE_ROLE, roleOf } from '@/components/body/roles'
import { webglAvailable } from '@/lib/webgl'
import { type Box, type RecordCardContent, recordCardLayout } from './record-card'
import { drawOps, loadFonts, measurer, oledPalette, type Palette, type SpacedContext } from './render'
import { CARD } from './week-card'

// Vizatimi i kartës së rekordit (V232b): si karta e javës (tema OLED, pa rrjet), me trupin 3D si imazh
// i palëvizshëm me muskujt e ushtrimit; pa WebGL, figura 2D.

export interface FigureMuscles {
  primary: string[]
  secondary: string[]
}

/** Trupi 3D si imazh, me temën OLED; null kur s'ka WebGL ose modeli s'u ngarkua. */
async function bodyImage({ primary, secondary }: FigureMuscles, box: Box): Promise<HTMLImageElement | null> {
  if (!webglAvailable()) return null
  const probe = document.createElement('div')
  probe.dataset.theme = 'oled'
  probe.hidden = true
  document.body.append(probe)
  try {
    const { renderBodyStills } = await import('@/components/body/body-still')
    const paint = (key: string) => {
      const role = roleOf(key, primary, secondary)
      return role ? { ...MUSCLE_ROLE[role].tone, ...(role === 'primary' ? { glow: 0.7 } : {}) } : null
    }
    const [still] = await renderBodyStills(probe, [{ paint, back: facesBack(primary) }], { width: Math.round(box.w / 2), height: Math.round(box.h / 2) })
    const image = new Image()
    image.src = still.url
    await image.decode()
    URL.revokeObjectURL(still.url)
    return image
  } catch {
    return null
  } finally {
    probe.remove()
  }
}

function drawFigure(ctx: CanvasRenderingContext2D, { primary, secondary }: FigureMuscles, box: Box, palette: Palette) {
  const regions = facesBack(primary) ? BACK : FRONT
  const scale = Math.min(box.w / 60, box.h / 144)
  const shape = (value: Shape) => {
    ctx.beginPath()
    if (value.kind === 'circle') ctx.arc(value.cx, value.cy, value.r, 0, Math.PI * 2)
    else ctx.roundRect(value.x, value.y, value.w, value.h, value.r)
    ctx.fill()
  }
  ctx.save()
  ctx.translate(box.x + (box.w - 60 * scale) / 2, box.y + (box.h - 144 * scale) / 2)
  ctx.scale(scale, scale)
  ctx.fillStyle = palette.border
  SILHOUETTE.forEach(shape)
  for (const region of regions) {
    const role = region.keys.some((key) => primary.includes(key)) ? 'primary' : region.keys.some((key) => secondary.includes(key)) ? 'secondary' : null
    if (!role) continue
    ctx.fillStyle = role === 'primary' ? palette.ember : palette.muted
    region.shapes.forEach(shape)
  }
  ctx.restore()
}

/** Karta si canvas 1080 × 1350; null kur shfletuesi nuk vizaton (pa canvas ose pa CSS). */
export async function renderRecordCard(content: RecordCardContent, muscles: FigureMuscles, lang: string): Promise<HTMLCanvasElement | null> {
  const canvas = document.createElement('canvas')
  canvas.width = CARD.width
  canvas.height = CARD.height
  let ctx: SpacedContext | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return null
  }
  const palette = oledPalette()
  if (!ctx || !palette) return null
  await loadFonts()
  const { ops, figure } = recordCardLayout(content, measurer(ctx), lang)
  const image = await bodyImage(muscles, figure)
  // Trupi para teksteve, që emri i gjatë ose numri të mos mbulohen kurrë.
  const background: (typeof ops)[number][] = ops.filter((op) => op.kind === 'fill' || op.kind === 'speed-lines')
  drawOps(ctx, background, palette)
  if (image) ctx.drawImage(image, figure.x, figure.y, figure.w, figure.h)
  else drawFigure(ctx, muscles, figure, palette)
  drawOps(ctx, ops.filter((op) => !background.includes(op)), palette)
  return canvas
}
