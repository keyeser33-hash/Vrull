import { useEffect } from 'react'
import { useRecordBurst } from './session-motion'

// "Bravo" lëshon shkëndijat e rekordit nga butoni (V238): të njëjtat vija, shenja dhe pika, rreth një butoni. Zhduken vetë;
// në ditë të lodhura nuk vizatohen (thirrësi).

const LINES = ['M96 38L107 38', 'M24 38L13 38', 'M88 16L96 7', 'M32 16L24 7', 'M88 60L96 69', 'M32 60L24 69', 'M60 11L60 2', 'M60 65L60 74']
const DIAMONDS = [
  [110, 18],
  [10, 58],
]
const DOTS = [
  [10, 18],
  [110, 58],
]

export function CheerSparks({ onDone }: { onDone: () => void }) {
  const { sparks } = useRecordBurst<SVGSVGElement, HTMLSpanElement>()
  useEffect(() => {
    const id = window.setTimeout(onDone, 700)
    return () => window.clearTimeout(id)
  }, [onDone])
  return (
    <svg ref={sparks} data-sparks aria-hidden viewBox="0 0 120 76" className="pointer-events-none absolute top-1/2 left-1/2 h-[76px] w-[120px] -translate-x-1/2 -translate-y-1/2 overflow-visible">
      {/* `-translate` rri te klasa; animacioni i shkallëzimit është `transform`, mbi të. */}
      <g fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-ember-text">
        {LINES.map((path) => (
          <path key={path} d={path} />
        ))}
      </g>
      <g className="fill-ember-text">
        {DIAMONDS.map(([x, y]) => (
          <rect key={x} x={x - 3} y={y - 3} width={6} height={6} transform={`rotate(45 ${x} ${y})`} />
        ))}
        {DOTS.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={2.5} />
        ))}
      </g>
    </svg>
  )
}
