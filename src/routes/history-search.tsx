import { type ReactNode, useId, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import type { HistoryOverview, HistorySession } from '@/data/history'
import { i18nFor } from '@/i18n'
import { muscleName, programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { dayTheme } from '@/progress/history'
import { buildSearchIndex, searchHistory } from '@/progress/history-search'
import { setText } from './history-format'
import { LIMIT_PARAM } from './history-query'

// "Kërko te historiku" (V263b): fusha mbi listë dhe përfundimet. Fjala rri te adresa (`?kerko=`), që "mbrapa" nga një
// stërvitje të kthejë te përfundimet; logjika te `progress/history-search.ts`.

const PAGE = 30
/** Sa ushtrime të gjetura tregon një rresht. */
const SHOWN_EXERCISES = 2

export function HistorySearchField({ text, onText }: { text: string; onText: (value: string) => void }) {
  const { t } = useI18n()
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  return (
    <div role="search" className="relative">
      <label htmlFor={id} className="sr-only">
        {t('history.search.label')}
      </label>
      <Icon name="kerko" size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        ref={field}
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        placeholder={t('history.search.label')}
        value={text}
        onChange={(event) => onText(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
        // Pa "×"-in blu të shfletuesit; fushën e pastron butoni i vet.
        className={cn(inputClass, 'h-button appearance-none pl-11 [&::-webkit-search-cancel-button]:appearance-none', text && 'pr-12')}
      />
      {text ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('history.search.clear')}
          className="absolute top-1/2 right-1 -translate-y-1/2 rounded-pill motion-safe:active:scale-100"
          onClick={() => {
            onText('')
            field.current?.focus()
          }}
        >
          <Icon name="mbyll-vrull" size={20} />
        </Button>
      ) : null}
    </div>
  )
}

/** `row` vizaton rreshtin e stërvitjes me rreshtat e ushtrimeve të gjetura. */
export function HistorySearchResults({
  overview,
  query,
  onClear,
  row,
}: {
  overview: HistoryOverview
  query: string
  onClear: () => void
  row: (session: HistorySession, found: string[]) => ReactNode
}) {
  const { t, fmt } = useI18n()
  const [params, setParams] = useSearchParams()
  const index = useMemo(() => searchIndex(overview), [overview])
  const hits = useMemo(() => searchHistory(index, query), [index, query])
  const sessions = useMemo(() => new Map(overview.sessions.map((session) => [session.id, session])), [overview])
  const limit = Math.max(PAGE, Number(params.get(LIMIT_PARAM)) || 0)

  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="type-caption text-muted-foreground tabular-nums">
        {hits.length > 0 ? t('history.search.found', { count: hits.length }) : t('history.search.empty', { query: query.trim() })}
      </p>
      {hits.length === 0 ? (
        <Button variant="outline" size="lg" className="w-full" onClick={onClear}>
          {t('history.search.clear')}
        </Button>
      ) : (
        <ul className="flex flex-col border-t border-border">
          {hits.slice(0, limit).map((hit) => {
            const exercises = overview.exercises.get(hit.id) ?? []
            const found = hit.exerciseIds.slice(0, SHOWN_EXERCISES).flatMap((id) => {
              const exercise = exercises.find((entry) => entry.id === id)
              return exercise ? [`${exercise.name} · ${setText(fmt, exercise.best)}`] : []
            })
            return (
              <li key={hit.id} className="border-b border-border last:border-b-0">
                {row(sessions.get(hit.id)!, found)}
              </li>
            )
          })}
        </ul>
      )}
      {hits.length > limit ? (
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current)
                next.set(LIMIT_PARAM, String(limit + PAGE))
                return next
              },
              { replace: true },
            )
          }
        >
          {t('history.search.more')}
        </Button>
      ) : null}
    </div>
  )
}

/** Mbetet edhe kur përfundimet mbyllen dhe hapen sërish (V263d). */
const indexes = new WeakMap<HistoryOverview, ReturnType<typeof buildSearchIndex>>()

/**
 * Treguesi ndërtohet një herë për historinë: emri dhe muskujt në të dy gjuhët, sido që të jetë gjuha e app-it. Muskuli
 * ka emrin e grupit ("Shpina", "Back") dhe atë të pjesës së trupit ("shpinë", "arms"), që njeriu shkruan po aq shpesh.
 */
function searchIndex(overview: HistoryOverview) {
  const held = indexes.get(overview)
  if (held) return held
  const languages = [i18nFor('sq').t, i18nFor('en').t]
  const groups = new Map<string, string[]>()
  const musclesOf = (primary: string[]) => {
    const theme = dayTheme(primary)
    const parts = theme ? languages.map((t) => t(`free.theme.${theme}`)) : []
    return MUSCLE_GROUPS.filter((group) => primary.some((key) => group.keys.includes(key)))
      .flatMap((group) => {
        let names = groups.get(group.id)
        if (!names) groups.set(group.id, (names = languages.map((t) => muscleName(t, group.id))))
        return names
      })
      .concat(parts)
  }
  const built = buildSearchIndex(
    overview.sessions.map((session) => ({
      id: session.id,
      names: languages.map((t) => programDayName(t, session.dayName, session.template)),
      exercises: (overview.exercises.get(session.id) ?? []).map((exercise) => ({ id: exercise.id, name: exercise.name, muscles: musclesOf(exercise.primary) })),
    })),
  )
  indexes.set(overview, built)
  return built
}
