import { useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'

// Shkurtesa me shpjegim (V98): butoni "?" 44 px pranë etiketës së RIR-it ose të e1RM-së hap një fletë të vogël
// me kuptimin në një fjali. Teksti është te katalogu (`term.*`), që ekrani të mos e shkruajë vetë.

export type Term = 'rir' | 'e1rm'

export function TermHint({ term, className }: { term: Term; className?: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t(`term.${term}.ask`)} className={className} onClick={() => setOpen(true)}>
        <Icon name="pyetje" size={20} />
      </Button>
      {open ? (
        <Sheet title={t(`term.${term}.name`)} onClose={() => setOpen(false)}>
          <p className="type-body text-muted-foreground">{t(`term.${term}.text`)}</p>
        </Sheet>
      ) : null}
    </>
  )
}
