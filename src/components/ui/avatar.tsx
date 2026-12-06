import { initials } from '@/friends/card'
import { cn } from '@/lib/cn'

// Rrethi i personit (V116): fotoja kur ka, përndryshe inicialet. Dekorativ: emri vjen nga teksti pranë tij.
export function Avatar({ name, src, className, tone = 'neutral' }: { name: string; src?: string | null; className?: string; tone?: 'neutral' | 'strong' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold',
        tone === 'strong' ? 'bg-foreground text-background' : 'bg-surface-2 text-foreground',
        className,
      )}
    >
      {src ? <img src={src} alt="" draggable={false} className="size-full object-cover" /> : initials(name)}
    </span>
  )
}
