import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { useI18n } from '@/i18n/use-i18n'

// Cilësimet › Profili (V116, SPEC §0.3l). Skeleti i Valës 4; e ndërton tiketi W4-02.

export function ProfilePage() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('profile.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
    </div>
  )
}

/** Karta në krye të Cilësimeve: fotoja, emri dhe lidhja te Profili. Skeleti: vetëm lidhja. */
export function ProfileCard() {
  const { t } = useI18n()
  return (
    <Group>
      <LinkRow to="/cilesimet/profili" label={t('profile.title')} />
    </Group>
  )
}
