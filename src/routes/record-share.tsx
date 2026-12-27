import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { SwitchRow } from '@/components/layout/list-group'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { recordCardData } from '@/data/closing'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { saveImageToGallery, shareImage } from '@/lib/gallery-native'
import { useWeightUnit } from '@/lib/weight-unit'
import { recordCardContent } from '@/share/record-card'
import { renderRecordCard } from '@/share/record-render'
import { pngBase64 } from '@/share/render'

// Karta e rekordit për t'u ndarë (V232b; /progresi/rekordet/:exerciseId/karta): parapamja e PNG-së,
// "Ruaj në galeri" dhe "Ndaj" si karta e javës. Emri i përdoruesit vetëm kur e ndez (mbahet në telefon).

const NAME_KEY = 'record_card_name'

type Status = 'saved' | 'downloaded' | 'denied' | 'failed' | null

export function RecordSharePage() {
  const i18n = useI18n()
  const { t, lang } = i18n
  const unit = useWeightUnit()
  const { exerciseId = '' } = useParams()
  // Nga mbyllja e një seance vjen seti i saj (`?seti=`).
  const setId = useSearchParams()[0].get('seti')
  const data = useLocalQuery(async () => ({ card: await recordCardData(store, exerciseId, setId), showName: (await store.readDevice(NAME_KEY)) === true }), [exerciseId, setId])
  const [chosen, setChosen] = useState<boolean | null>(null)
  const showName = chosen ?? data?.showName ?? false
  const card = data?.card
  const content = card?.record
    ? recordCardContent({ exerciseName: card.exerciseName, record: card.record, userName: showName ? card.userName : null }, i18n, { brand: APP_NAME, unit })
    : null
  const [image, setImage] = useState<{ key: string; url: string; base64: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const key = content && card ? `${lang}|${content.spoken}|${card.primary.join()}` : ''

  useEffect(() => {
    if (!content || !card) return
    let cancelled = false
    void renderRecordCard(content, { primary: card.primary, secondary: card.secondary }, lang)
      .then((canvas) => {
        if (cancelled || !canvas) return
        const base64 = pngBase64(canvas)
        if (base64) setImage({ key, url: `data:image/png;base64,${base64}`, base64 })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Karta rivizatohet kur ndryshon teksti ose muskujt, jo në çdo vizatim.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const ready = image && image.key === key ? image : null
  const name = `vrull-rekordi-${card?.record?.at.slice(0, 10) ?? ''}.png`

  async function run(action: () => Promise<Status>) {
    setBusy(true)
    setStatus(null)
    try {
      setStatus(await action())
    } catch {
      setStatus('failed')
    } finally {
      setBusy(false)
    }
  }

  const header = <BackHeader back={t('common.back')} title={t('closing.record.title')} fallback="/progresi/rekordet" />
  if (!data) return <div className="flex flex-col gap-4">{header}</div>
  if (!content) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <p className="type-body text-muted-foreground">{t('closing.record.none')}</p>
      </div>
    )
  }
  const preview = t('closing.record.preview', { text: content.spoken })
  return (
    <div className="flex min-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-48px)] flex-col gap-4">
      {header}
      <figure className="m-0 flex flex-col items-center gap-1.5">
        {ready ? (
          <img src={ready.url} alt={preview} className="aspect-[4/5] w-full max-w-[320px] rounded-lg border border-border" />
        ) : (
          <div role="img" aria-label={preview} className="aspect-[4/5] w-full max-w-[320px] rounded-lg border border-border bg-surface" />
        )}
        <figcaption className="type-caption text-muted-foreground tabular-nums">{t('closing.record.size')}</figcaption>
      </figure>
      {card?.userName ? (
        <div className="rounded-lg border border-surface-border bg-surface px-3.5">
          <SwitchRow
            label={t('closing.record.showName')}
            checked={showName}
            onChange={(next: boolean) => {
              setChosen(next)
              void store.writeDevice(NAME_KEY, next)
            }}
          />
        </div>
      ) : null}
      <p className="type-caption text-muted-foreground">{t('closing.record.privacy')}</p>
      {status ? (
        <p role="status" className="type-body text-foreground">
          {t(status === 'saved' ? 'week.share.saved' : status === 'downloaded' ? 'week.share.downloaded' : status === 'denied' ? 'week.share.denied' : 'week.share.failed')}
        </p>
      ) : null}
      <div className="mt-auto grid grid-cols-2 gap-2.5">
        <Button variant="outline" className="h-button-l rounded-md px-2 text-lg leading-none whitespace-normal" disabled={!ready || busy} onClick={() => ready && void run(() => saveImageToGallery(ready.base64, name))}>
          <Icon name="shkarko-vrull" size={20} />
          {t('week.share.save')}
        </Button>
        <Button
          variant="primary"
          className="h-button-l rounded-md px-3 text-2xl"
          disabled={!ready || busy}
          onClick={() =>
            ready &&
            void run(async () => {
              await shareImage(ready.base64, name, t('closing.record.title'))
              return null
            })
          }
        >
          <Icon name="ndaj" size={22} />
          {t('week.share.share')}
        </Button>
      </div>
    </div>
  )
}
