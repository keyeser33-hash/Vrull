import type { CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { formatWeight, fromKg, useWeightUnit } from '@/lib/weight-unit'
import { Icon } from '@/components/ui/icons'
import { RollingNumber } from '@/components/ui/rolling-number'
import { useI18n } from '@/i18n/use-i18n'
import type { SetRecordResult } from '@/progress/records'
import { useBannerMotion, useSpeedSweep } from './session-motion'

// Banderola e rekordit (SPEC §0.3c, V2-E2-21; bordet "Pushimi · banderola e rekordit" dhe "Lëvizja"):
// kur seti i sapo ruajtur jep rekord, zbret nga lart mbi pushimin me "Rekord i ri", ushtrimin, e1RM-në
// dhe shtesën (ose peshën më të madhe për ato përsëritje, §6); rri 3 s ose mbyllet me "Mbyll" (44 px). Pushimi vazhdon poshtë saj. Rajoni `status`
// rri gjithnjë në faqe, që lexuesi i ekranit ta lexojë banderolën kur hyn. Shkëndijat mbeten te mbyllja.
// Momenti i rekordit (V141): e1RM-ja rrotullohet nga rekordi i vjetër sapo banderola zbret, vija e
// shpejtësisë së logos kalon një herë mbi kartë, dhe dridhja e rëndë vjen nga "Ruaj setin" (`recordPulse`).

/** Vendi i numrit brenda tekstit "e1RM {e1rm}", që numri të rrotullohet pa fjalën dhe njësinë. */
const SLOT = '\u2063'
/** Rrotullimi nis pasi banderola ka zbritur (250 ms). */
const ROLL_DELAY = { '--roll-delay': '250ms' } as CSSProperties

export interface BannerRecord {
  /** Seti që dha rekordin; një set i ri rinis banderolën. */
  id: string
  exercise: string
  /** `setRecord`: e1RM-ja me shtesën, ose pesha më e madhe për ato përsëritje. */
  record: SetRecordResult
}

/**
 * `inline` (pushimi, V144): banderola zë vendin e vet poshtë rrethit të pushimit, në rrjedhën e faqes, brenda një kutie
 * me `overflow-hidden` që e pret rrëshqitjen; asnjë pjesë e rrethit nuk mbulohet. Pa të, mbetet e fiksuar lart.
 */
export function RecordBanner({ banner, onDone, inline = false }: { banner: BannerRecord | null; onDone: () => void; inline?: boolean }) {
  if (inline) {
    // Zona e gjallë mbetet gjithmonë; bosh nuk zë vend (`empty:hidden`, pa boshllëk të rreshtit).
    return (
      <div role="status" className="-mx-3 shrink-0 overflow-hidden empty:hidden">
        {banner ? <BannerCard key={banner.id} banner={banner} onDone={onDone} /> : null}
      </div>
    )
  }
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-[35] pt-[calc(var(--safe-top)+10px)]">
      {banner ? <BannerCard key={banner.id} banner={banner} onDone={onDone} /> : null}
    </div>
  )
}

function BannerCard({ banner, onDone }: { banner: BannerRecord; onDone: () => void }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const { ref, dismiss } = useBannerMotion<HTMLDivElement>(onDone)
  const sweep = useSpeedSweep<HTMLSpanElement>()
  const { record } = banner
  return (
    <div className="mx-auto w-full max-w-[480px] px-3">
      <div ref={ref} className="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-lg border border-ember-text bg-insight py-2.5 pr-1.5 pl-3">
        <span aria-hidden className="absolute inset-y-0 right-[54px] w-[110px] bg-speed-lines" />
        <span aria-hidden className="relative flex size-11 shrink-0 items-center justify-center rounded-pill bg-ember text-on-ember">
          <Icon name="kupa" size={22} />
        </span>
        <span className="relative flex min-w-0 grow flex-col gap-0.5">
          <span className="type-title">{t('session.banner.title')}</span>
          <span className="type-caption">
            {banner.exercise} ·{' '}
            {record.kind === 'e1rm' ? (
              <>
                <E1rm record={record} />{' '}
                <span className="font-semibold whitespace-nowrap text-ember-text tabular-nums">+{formatWeight(fmt, record.gainKg, weightUnit, { maxDigits: 1 })}</span>
              </>
            ) : (
              <span className="tabular-nums">{t('session.banner.weight', { count: record.reps, weight: formatWeight(fmt, record.weightKg, weightUnit) })}</span>
            )}
          </span>
        </span>
        <Button variant="ghost" size="icon" aria-label={t('session.banner.close')} className="relative rounded-pill" onClick={dismiss}>
          <Icon name="mbyll-vrull" size={20} />
        </Button>
        {/* Dy vijat e shpejtësisë së logos, mbi kartë; të padukshme jashtë kalimit të tyre. */}
        <span ref={sweep} data-sweep aria-hidden className="pointer-events-none absolute top-1/2 left-0 flex w-2/5 -translate-y-1/2 flex-col gap-1.5 opacity-0">
          <span className="ml-[30%] h-[3px] w-[70%] rounded-pill bg-ember-text" />
          <span className="ml-[10%] h-[3px] w-[60%] rounded-pill bg-ember-text" />
        </span>
      </div>
    </div>
  )
}

/** "e1RM 87,5 kg", me numrin që rrotullohet nga rekordi i vjetër; dhjetoret e njëjta te të dy, që shifrat të rrinë në vend. */
function E1rm({ record }: { record: Extract<SetRecordResult, { kind: 'e1rm' }> }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const digits = Number.isInteger(Math.round(fromKg(record.e1rmKg, weightUnit) * 10) / 10) ? 0 : 1
  const [before, after = ''] = t('session.banner.e1rm', { e1rm: SLOT }).split(SLOT)
  return (
    <span className="whitespace-nowrap tabular-nums">
      {before}
      <RollingNumber
        value={record.e1rmKg}
        from={record.previousBestKg}
        format={(kg) => formatWeight(fmt, kg, weightUnit, { minDigits: digits, maxDigits: digits })}
        style={ROLL_DELAY}
      />
      {after}
    </span>
  )
}
