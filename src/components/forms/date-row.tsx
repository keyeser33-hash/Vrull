import { useId } from 'react'
import { Icon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'

/** Rreshti i një date me fjalë; fusha e datës e mbulon të tërin, që prekja kudo të hapë zgjedhësin e telefonit. */
export function DateRow({
  label,
  shown,
  date,
  min,
  max,
  onDate,
  className,
}: {
  label: string
  /** Data siç lexohet ("E premte, 20 nëntor 2026"). */
  shown: string
  date: string
  min?: string
  max?: string
  onDate: (date: string) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('relative flex min-h-14 items-center gap-2 rounded-lg pr-1.5 pl-4 has-focus-visible:outline-2 has-focus-visible:outline-foreground', className)}>
      <label htmlFor={id} className="shrink-0 type-body-strong">
        {label}
      </label>
      <span aria-hidden className="min-w-0 flex-1 py-2 text-right type-body font-medium text-balance tabular-nums">
        {shown}
      </span>
      <Icon name="kalendari" size={20} className="mx-2 shrink-0 text-muted-foreground" />
      <input
        id={id}
        type="date"
        value={date}
        min={min}
        max={max}
        onChange={(event) => {
          if (event.currentTarget.value) onDate(event.currentTarget.value)
        }}
        onClick={(event) => {
          try {
            event.currentTarget.showPicker?.()
          } catch {
            // Disa shfletues e lejojnë vetëm me prekje të drejtpërdrejtë; fusha mbetet e prekshme.
          }
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </div>
  )
}
