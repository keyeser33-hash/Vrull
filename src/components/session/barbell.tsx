import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Gjysma e shufrës me disqet e një ane (V227a): mesi majtas, disku më i madh pranë tij, lartësia sipas peshës,
// numri mbi disqet nga 5 kg; vetëm bojë dhe gri. Disqet e shtuara rrëshqasin nga fundi i shufrës, të hequrat zbehen.

const SLIDE_MS = 200
const HEIGHTS: Record<number, number> = { 25: 19, 20: 18, 15: 16, 10: 14, 5: 12, 2.5: 10, 1.25: 8, 0.5: 7 }

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Disku i hequr zbehet para se të ikë. */
function fadeOut(element: HTMLSpanElement | null) {
  if (typeof element?.animate === 'function') element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SLIDE_MS, fill: 'forwards' })
}

interface Plate {
  key: string
  kg: number
}

/** Çelësi i çdo disku: pesha dhe e sata me atë peshë, që një disk i mbetur të mos lëvizë. */
const keyed = (plates: readonly number[]): Plate[] => plates.map((kg, index) => ({ key: `${kg}:${plates.slice(0, index).filter((other) => other === kg).length}`, kg }))

export function BarbellSide({ plates, className }: { plates: readonly number[]; className?: string }) {
  const { fmt } = useI18n()
  const list = keyed(plates)
  const signature = list.map((plate) => plate.key).join()
  const box = useRef<HTMLSpanElement>(null)
  const previous = useRef<Plate[] | null>(null)
  const [gone, setGone] = useState<Plate[]>([])
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = list
    if (!before || reducedMotion()) return
    const old = new Set(before.map((plate) => plate.key))
    const now = new Set(list.map((plate) => plate.key))
    for (const element of box.current?.querySelectorAll<HTMLElement>('[data-plate]') ?? []) {
      if (old.has(element.dataset.plate!) || typeof element.animate !== 'function') continue
      element.animate([{ transform: 'translateX(96px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: SLIDE_MS, easing: 'ease-out' })
    }
    const removed = before.filter((plate) => !now.has(plate.key))
    setGone(removed)
    if (!removed.length) return
    const id = window.setTimeout(() => setGone([]), SLIDE_MS)
    return () => window.clearTimeout(id)
    // Vetëm kur ndryshojnë disqet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])
  const plate = ({ key, kg }: Plate, leaving: boolean) => (
    <span key={`${key}${leaving ? ':gone' : ''}`} {...(leaving ? { ref: fadeOut } : { 'data-plate': key })} className={cn('relative flex shrink-0 flex-col items-center', kg >= 10 ? 'w-3' : kg >= 5 ? 'w-[11px]' : 'w-1.5')}>
      <span className="h-[9px] text-[10px] leading-[9px] whitespace-nowrap text-muted-foreground tabular-nums">{kg >= 5 ? fmt.number(kg) : ''}</span>
      <span className="flex h-[19px] w-full items-center">
        <span className="w-full rounded-[2px] bg-foreground" style={{ height: HEIGHTS[kg] ?? 10 }} />
      </span>
    </span>
  )
  return (
    <span aria-hidden ref={box} data-barbell className={cn('relative flex h-7 w-full items-start gap-[2px] overflow-hidden', className)}>
      {/* Shufra dhe mbajtësi i disqeve; numrat rrinë mbi to. */}
      <span className="absolute inset-x-0 top-[17px] h-[3px] bg-muted-foreground" />
      <span className="relative mt-[13px] mr-px h-[11px] w-1.5 shrink-0 rounded-[1px] bg-muted-foreground" />
      {list.map((entry) => plate(entry, false))}
      {gone.map((entry) => plate(entry, true))}
    </span>
  )
}
