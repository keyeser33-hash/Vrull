import { cn } from '@/lib/cn'
import { surfaceClass } from './surface'

// Një zgjedhje mes dy a tri gjërave (V225a): e zgjedhura është e errët mbi të çelët, kurrë griza e butonit dytësor.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'

/** Segmenti: radio 44 px, i zgjedhuri në bojë (DESIGN.md › segmenti i zgjedhur). */
export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
  ground = 'page',
  className,
}: {
  label: string
  options: { value: V; label: string }[]
  value: V
  onChange: (value: V) => void
  ground?: 'page' | 'card'
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('grid gap-1 rounded-[14px] p-1', ground === 'page' ? surfaceClass : 'border border-border bg-background', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-touch rounded-sm px-1.5 text-[15px] leading-[1.15]',
              checked ? 'bg-foreground font-bold text-background' : 'font-semibold text-muted-foreground',
              focusRing,
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
