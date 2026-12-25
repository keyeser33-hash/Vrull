import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'

/** Korniza e seancës sa lexohet baza (V217): "Mbrapa" në vendin e vet, emri dhe numri si vende bosh; kurrë ekran bosh. */
export function SessionLoading({ onBack }: { onBack: () => void }) {
  const { t } = useI18n()
  return (
    <div aria-busy className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)]">
      <div className="mx-auto flex w-full max-w-[480px] flex-col">
        <div aria-hidden className="mx-4 mt-2.5 h-1 rounded-pill bg-track" />
        <header className="flex h-14 items-center px-2">
          <Button variant="ghost" size="icon" aria-label={t('common.back')} className="rounded-pill" onClick={onBack}>
            <Icon name="mbrapa" size={22} />
          </Button>
        </header>
        <div aria-hidden className="flex flex-col gap-3 px-4 pt-4">
          <span className="h-9 w-2/3 rounded-md bg-surface" />
          <span className="h-5 w-1/2 rounded-md bg-surface" />
          <span className="h-[132px] rounded-lg bg-surface" />
          <span className="h-[220px] rounded-lg bg-surface" />
        </div>
      </div>
    </div>
  )
}
