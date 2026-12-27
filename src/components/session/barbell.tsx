import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Gjysma e shufrës me disqet e një ane (V227a): mesi majtas, disku më i madh pranë tij, lartësia sipas peshës,
// numri brenda disqeve nga 5 kg; vetëm bojë dhe gri. Disqet e shtuara rrëshqasin nga fundi i shufrës, të hequrat zbehen.

const SLIDE_MS = 200
const HEIGHTS: Record<number, number> = { 25: 40, 20: 37, 15: 33, 10: 29, 5: 24, 2.5: 19, 1.25: 15, 0.5: 12 }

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
    <span key={`${key}${leaving ? ':gone' : ''}`} {...(leaving ? { ref: fadeOut } : { 'data-plate': key })} className={cn('relative flex shrink-0 items-center', kg >= 10 ? 'w-[18px]' : kg >= 5 ? 'w-3.5' : 'w-2')}>
      <span className="flex w-full items-center justify-center rounded-[3px] bg-foreground text-[11px] leading-none font-semibold text-background tabular-nums" style={{ height: HEIGHTS[kg] ?? 15 }}>
        {kg >= 5 ? fmt.number(kg) : ''}
      </span>
    </span>
  )
  return (
    <span aria-hidden ref={box} data-barbell className={cn('relative flex h-10 w-full items-center gap-[2px] overflow-hidden', className)}>
      {/* Boshti, mbajtësi i disqeve dhe mëngët ku hyjnë ata. */}
      <span className="absolute top-1/2 left-0 h-[4px] w-3 -translate-y-1/2 bg-muted-foreground" />
      <span className="absolute top-1/2 right-0 left-3 h-[7px] -translate-y-1/2 rounded-r-[2px] bg-muted-foreground" />
      <span className="relative mr-px ml-2.5 h-4 w-[5px] shrink-0 rounded-[1px] bg-muted-foreground" />
      {list.map((entry) => plate(entry, false))}
      {gone.map((entry) => plate(entry, true))}
    </span>
  )
}
