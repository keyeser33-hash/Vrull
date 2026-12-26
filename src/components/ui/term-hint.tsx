import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'

// Shkurtesa me shpjegim (V98): butoni "?" 44 px pranë etiketës së RIR-it ose të e1RM-së hap një fletë të vogël
// me kuptimin në një fjali. Teksti është te katalogu (`term.*`), që ekrani të mos e shkruajë vetë.

export type Term = 'rir' | 'e1rm'

export function TermHint({ term, className }: { term: Term; className?: string }) {
  const { t } = useI18n()
  // Te adresa (`shpjegim`): "mbrapa" mbyll vetëm këtë fletë, jo atë poshtë saj.
  const [shown, show, close] = useSheetParam('shpjegim')
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t(`term.${term}.ask`)} className={className} onClick={() => show(term)}>
        <Icon name="pyetje" size={20} />
      </Button>
      {shown === term ? (
        <Sheet title={t(`term.${term}.name`)} onClose={() => void close()}>
          <p className="type-body text-muted-foreground">{t(`term.${term}.text`)}</p>
        </Sheet>
      ) : null}
    </>
  )
}
