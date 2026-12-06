import { type FormEvent, useId, useState } from 'react'
import { Group, LinkRow, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { removeWeatherPlace, saveWeatherPlace, weatherPlace } from '@/data/weather-place'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { safeStorage } from '@/lib/safe-storage'
import { useOnline } from '@/lib/use-online'
import { clearSavedWeather, type Place, searchPlaces } from '@/weather/weather'

// Cilësimet › Uji dhe moti (V127): qyteti për motin (kërkim me Open-Meteo, pa leje vendndodhjeje) dhe si llogaritet
// shtesa e ujit. Kërkimi kërkon internet; pa qytet objektivi i ujit nuk ndryshon me motin.

const placeDetail = (place: Pick<Place, 'admin1' | 'country'>) => [place.admin1, place.country].filter(Boolean).join(', ')

export function WaterSettingsPage() {
  const { t, lang } = useI18n()
  const online = useOnline()
  const place = useLocalQuery(() => weatherPlace(store), [])
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [notSaved, setNotSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  async function search(event: FormEvent) {
    event.preventDefault()
    if (!online || busy || query.trim().length < 2) return
    setBusy(true)
    setFailed(false)
    setNotSaved(false)
    try {
      const found = await searchPlaces(query, lang)
      setFailed(found === null)
      setResults(found)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  async function pick(chosen: Place) {
    // Kur qyteti nuk ruhet (pa rresht cilësimesh), lista mbetet dhe thuhet pse.
    const saved = await saveWeatherPlace(store, chosen).catch(() => false)
    setNotSaved(!saved)
    if (!saved) return
    clearSavedWeather(safeStorage)
    setResults(null)
    setQuery('')
  }
  async function remove() {
    await removeWeatherPlace(store)
    clearSavedWeather(safeStorage)
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('weather.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      <Group title={t('weather.city.title')}>
        <p className="m-0 px-4 py-3 type-body">
          {place === undefined ? '' : place ? t('weather.city.current', { place: [place.name, place.country].filter(Boolean).join(', ') }) : t('weather.city.none')}
        </p>
        {place ? (
          <button type="button" onClick={() => void remove()} className={cn(rowClass, 'type-body-strong')}>
            {t('weather.city.remove')}
          </button>
        ) : null}
      </Group>
      <form onSubmit={(event) => void search(event)} className="flex flex-col gap-2">
        <label htmlFor={searchId} className="type-body-strong">
          {t('weather.search.label')}
        </label>
        <div className="flex gap-2">
          <input
            id={searchId}
            value={query}
            maxLength={80}
            autoComplete="off"
            placeholder={t('weather.search.placeholder')}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className={inputClass}
          />
          <Button type="submit" variant="secondary" disabled={!online || busy || query.trim().length < 2}>
            {t('weather.search.button')}
          </Button>
        </div>
        {!online ? <p className="m-0 type-caption text-muted-foreground">{t('weather.search.offline')}</p> : null}
        {failed ? (
          <p role="status" className="m-0 type-caption text-danger">
            {t('weather.search.failed')}
          </p>
        ) : null}
        {notSaved ? (
          <p role="status" className="m-0 type-caption text-danger">
            {t('weather.city.notSaved')}
          </p>
        ) : null}
        {results && results.length === 0 ? (
          <p role="status" className="m-0 type-caption text-muted-foreground">
            {t('weather.search.empty')}
          </p>
        ) : null}
      </form>
      {results && results.length > 0 ? (
        <div className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-lg')}>
          {results.map((result) => (
            <button
              key={`${result.lat},${result.lon}`}
              type="button"
              aria-label={t('weather.search.pick', { place: [result.name, placeDetail(result)].filter(Boolean).join(', ') })}
              onClick={() => void pick(result)}
              className={rowClass}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="type-body-strong">{result.name}</span>
                {placeDetail(result) ? <span className="type-caption text-muted-foreground">{placeDetail(result)}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <section aria-labelledby="weather-rule" className={cn(surfaceClass, 'flex flex-col gap-1.5 rounded-lg p-4')}>
        <h2 id="weather-rule" className="type-title">
          {t('weather.rule.title')}
        </h2>
        <p className="m-0 type-body text-muted-foreground">{t('weather.rule.body')}</p>
        <p className="m-0 type-body text-muted-foreground">{t('weather.rule.privacy')}</p>
      </section>
    </div>
  )
}

/** Rreshti te Cilësimet › Lidhjet: qyteti ose "Pa qytet". */
export function WeatherRow() {
  const { t } = useI18n()
  const place = useLocalQuery(() => weatherPlace(store), [])
  return <LinkRow to="/cilesimet/uji" label={t('weather.title')} value={place === undefined ? undefined : place ? place.name : t('weather.row.none')} />
}
