import { Link, useSearchParams } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { readTrainingProfile, recommendationFor } from '@/data/training-profile'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { LEVELS, onlyHomeBelow, PLACES } from '@/program/recommend'
import { type Level, PROGRAM_TEMPLATES, type Place, type ProgramTemplate, type TemplateId, templateById, templateSummary } from '@/program/templates'
import { useTemplateNames } from './builder-format'

// Biblioteka e programeve (V103, bordi "Programet"): filtrat Niveli, Ditë dhe Vendi si çipa 44 px, rreshti
// i përmbledhjes, kartat e shablloneve me "Për ty", dhe shënimi i bordit. Filtrat nisin nga profili i
// stërvitjes (niveli dhe vendi) kur ka; mbahen në adresë (?niveli=&ditet=&vendi=) me `replace`, që butoni
// mbrapa të mos kalojë nëpër filtra.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground'
const DAY_COUNTS = [3, 4, 5, 6]
const ALL = 'all'

export interface LibraryFilters {
  level: Level | null
  days: number | null
  place: Place
}

/** Shabllonet që plotësojnë filtrat; `null` në nivel ose ditë do të thotë "të gjitha". */
function filterTemplates(filters: LibraryFilters): ProgramTemplate[] {
  return PROGRAM_TEMPLATES.filter(
    (template) => (!filters.level || template.level === filters.level) && (!filters.days || templateSummary(template).days === filters.days) && template.place === filters.place,
  )
}

/**
 * Filtrat nga adresa; ato që mungojnë vijnë nga shablloni "Për ty" (që karta e tij të dalë edhe kur rekomandimi
 * zbret një nivel, p.sh. mesatar me 3 ditë merr Full body 3), pastaj nga profili, ose "të gjitha" dhe palestra.
 */
function readFilters(params: URLSearchParams, profile: { level: Level; place: Place } | null): LibraryFilters {
  const level = params.get('niveli')
  const days = Number(params.get('ditet'))
  const place = params.get('vendi')
  return {
    level: level === ALL ? null : LEVELS.includes(level as Level) ? (level as Level) : (profile?.level ?? null),
    days: params.get('ditet') === ALL ? null : DAY_COUNTS.includes(days) ? days : null,
    place: PLACES.includes(place as Place) ? (place as Place) : (profile?.place ?? 'gym'),
  }
}

function FilterRow({ label, options }: { label: string; options: { key: string; label: string; selected: boolean; onSelect: () => void }[] }) {
  return (
    <div role="group" aria-label={label} className="flex items-start gap-1.5">
      <span aria-hidden className="flex min-h-touch w-[52px] shrink-0 items-center type-caption text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={option.selected}
            onClick={option.onSelect}
            className={cn(
              'min-h-touch min-w-touch shrink-0 rounded-pill border px-3.5 text-sm font-semibold whitespace-nowrap',
              focusRing,
              option.selected ? 'border-foreground bg-foreground text-background' : 'border-subtle bg-surface text-foreground',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function ProgramLibrary() {
  const { t, lang } = useI18n()
  const names = useTemplateNames()
  const [params, setParams] = useSearchParams()
  const info = useLocalQuery(async () => ({ profile: await readTrainingProfile(store), recommended: (await recommendationFor(store))?.id ?? null }), [])
  if (info === undefined) return <div aria-hidden className="h-40 rounded-xl bg-surface" />
  const forYou = info.recommended ? templateById(info.recommended) : null
  const filters = readFilters(params, forYou ? { level: forYou.level, place: forYou.place } : info.profile)
  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        // Çipat e tjera ruhen siç dalin tani, që ndryshimi i njërit të mos i kthejë te profili.
        next.set('niveli', filters.level ?? ALL)
        next.set('ditet', filters.days ? String(filters.days) : ALL)
        next.set('vendi', filters.place)
        next.set(key, value)
        return next
      },
      { replace: true },
    )
  const clear = () => setParams((current) => {
    const next = new URLSearchParams(current)
    next.set('niveli', ALL)
    next.set('ditet', ALL)
    next.set('vendi', filters.place)
    return next
  }, { replace: true })

  const placeName = (place: Place) => t(`programs.placeShort.${place}`)
  const lower = (text: string) => text.toLocaleLowerCase(lang)
  const found = filterTemplates(filters)
  // "Për ty" i pari, pastaj radha e shablloneve.
  const shown = [...found].sort((a, b) => Number(b.id === info.recommended) - Number(a.id === info.recommended))
  const summary = [filters.level ? t(`programs.level.${filters.level}`) : null, filters.days ? t('builder.count.days', { count: filters.days }) : null, placeName(filters.place)]
    .filter((part): part is string => part !== null)
    .map((part, index) => (index === 0 ? part : lower(part)))
    .join(' · ')
  const homeTemplate: TemplateId = 'home_basics_3'

  return (
    <section aria-labelledby="programmes-templates" className="flex flex-col gap-2">
      <div className="flex flex-col gap-2">
        <FilterRow
          label={t('programs.filter.level')}
          options={[
            { key: ALL, label: t('programs.filter.all'), selected: filters.level === null, onSelect: () => set('niveli', ALL) },
            ...LEVELS.map((level) => ({ key: level, label: t(`programs.level.${level}`), selected: filters.level === level, onSelect: () => set('niveli', level) })),
          ]}
        />
        <FilterRow
          label={t('programs.filter.days')}
          options={[
            { key: ALL, label: t('programs.filter.anyDays'), selected: filters.days === null, onSelect: () => set('ditet', ALL) },
            ...DAY_COUNTS.map((count) => ({ key: String(count), label: String(count), selected: filters.days === count, onSelect: () => set('ditet', String(count)) })),
          ]}
        />
        <FilterRow
          label={t('programs.filter.place')}
          options={PLACES.map((place) => ({ key: place, label: placeName(place), selected: filters.place === place, onSelect: () => set('vendi', place) }))}
        />
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <h2 id="programmes-templates" className="type-label text-muted-foreground">
          {summary}
        </h2>
        <span className="type-caption text-muted-foreground tabular-nums">{t('programs.count', { count: shown.length })}</span>
      </div>

      {info.profile === null ? (
        <Link to="/cilesimet" className={cn('flex min-h-touch items-center gap-2 type-caption text-muted-foreground', focusRing)}>
          <span className="min-w-0 flex-1">{t('programs.noProfile')}</span>
          <Icon name="chevron-djathtas" size={20} className="shrink-0" />
        </Link>
      ) : null}

      {shown.length === 0 ? (
        <div className={cn(surfaceClass, 'flex flex-col items-start gap-1.5 rounded-xl p-3.5')}>
          <p className="type-title">{t('programs.empty.title')}</p>
          <p className="type-body text-muted-foreground">{t('programs.empty.text')}</p>
          <Button variant="outline" onClick={clear}>
            {t('programs.empty.clear')}
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((template) => {
            const { weeks, days } = templateSummary(template)
            return (
              <li key={template.id}>
                <Link to={`/programet/${template.id}`} className={cn(surfaceClass, 'flex min-h-[76px] items-center gap-2.5 rounded-xl px-3.5 py-3', focusRing)}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="type-label text-muted-foreground">{t(`programs.level.${template.level}`)}</span>
                      {template.id === info.recommended ? <span className="type-caption font-bold text-ember-text">{t('programs.forYou')}</span> : null}
                    </span>
                    <span className="type-body-strong break-words text-[17px]">{names.program[template.id]}</span>
                    <span className="type-caption text-muted-foreground tabular-nums">
                      {t('programs.cardMeta', { weeks: t('builder.count.weeks', { count: weeks }), days: t('builder.count.days', { count: days }), place: lower(placeName(template.place)) })}
                    </span>
                  </span>
                  <Icon name="chevron-djathtas" size={20} className="shrink-0 text-muted-foreground" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {filters.place === 'home' && info.profile && onlyHomeBelow(info.profile.level) ? <p className="type-body">{t('entry.programme.onlyHome')}</p> : null}

      <p className="type-caption text-muted-foreground">{t('programs.boardNote', { name: names.program[homeTemplate], place: placeName('home') })}</p>
    </section>
  )
}
