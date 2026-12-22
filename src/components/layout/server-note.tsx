import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/icons'
import { useServerDown } from '@/data/server-state'

/**
 * Një rresht i qetë atje ku diçka varet nga serveri (V180): del vetëm kur ka rrjet dhe serveri nuk përgjigjet, para se njeriu
 * të provojë kot. Pjesa tjetër e app-it nuk e thotë, sepse punon njësoj.
 */
export function ServerNote({ children }: { children: ReactNode }) {
  return useServerDown() ? (
    <p role="note" className="m-0 flex items-start gap-2 type-body text-muted-foreground">
      <Icon name="paralajmerim" size={20} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  ) : null
}
