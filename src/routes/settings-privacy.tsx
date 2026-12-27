import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { surfaceClass } from '@/components/ui/surface'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Cilësimet › Privatësia (V118, SPEC §0.3l): faqe teksti në dy gjuhë. Telefoni dhe Supabase (BE, Frankfurt), kopja te Documents/Vrull (V165), çfarë
// shohin miqtë (V86), çfarë i dërgohet AI-së dhe kur, çfarë tjetër del nga telefoni (V250b), çfarë lexohet dhe shkruhet te Health Connect dhe pse (V125), asnjë
// reklamë ose ndjekje, lidhjet te eksporti dhe fshirja. Health Connect e hap këtë faqe si arsye të lejeve.

const SECTIONS = ['stored', 'copy', 'friends', 'ai', 'online', 'health', 'ads'] as const

export function PrivacyPage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('privacy.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      {SECTIONS.map((key) => (
        <section key={key} aria-labelledby={`privacy-${key}`} className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-4')}>
          <h2 id={`privacy-${key}`} className="type-title">
            {t(`privacy.${key}.title`)}
          </h2>
          <p className="m-0 type-body text-muted-foreground">{t(`privacy.${key}.body`)}</p>
        </section>
      ))}
      <section aria-labelledby="privacy-weather" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-4')}>
        <h2 id="privacy-weather" className="type-title">
          {t('weather.privacy.title')}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t('weather.privacy.body')}</p>
      </section>
      <section aria-labelledby="privacy-watch" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-4')}>
        <h2 id="privacy-watch" className="type-title">
          {t('watch.privacy.title')}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t('watch.privacy.body')}</p>
      </section>
      <section aria-labelledby="privacy-music" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-4')}>
        <h2 id="privacy-music" className="type-title">
          {t('musicLocal.privacy.title')}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t('musicLocal.privacy.body')}</p>
      </section>
      <Group title={t('privacy.links.title')}>
        <LinkRow to="/cilesimet/llogaria" label={t('privacy.links.export')} detail={t('privacy.links.exportDetail')} />
        <LinkRow to="/cilesimet/llogaria" label={t('privacy.links.delete')} detail={t('privacy.links.deleteDetail')} />
      </Group>
    </div>
  )
}
