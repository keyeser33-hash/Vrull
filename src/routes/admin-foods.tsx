import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { draftFromUsda } from '@/catalog/admin'
import { searchCatalog } from '@/catalog/search'
import type { CatalogDraftRow, CatalogServerRow } from '@/catalog/server-row'
import { useCatalog } from '@/catalog/use-catalog'
import { Group, LinkRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { catalogAdmin, searchUsda, useAuth } from '@/data/app-data'
import { type AdminError, culpritOf, type ListVersion } from '@/data/catalog-admin'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import type { ExternalFood } from '@/nutrition/off'

// Cilësimet › Admini › Lista e ushqimeve (V135, SPEC §0.3p): versioni i listës, tab-et Drafte · Gati · Të publikuara,
// "Kërko në listë", "Pjatë e re", "Shto nga USDA" dhe "Publiko N" (prushi, vetëm kur ka "gati"). Vetëm për Adminin
// dhe vetëm me internet: pa internet një gjendje që e thotë.

type Tab = 'draft' | 'ready' | 'published'
type State = { kind: 'loading' } | { kind: 'error'; error: AdminError } | { kind: 'ready'; drafts: CatalogDraftRow[]; published: CatalogServerRow[]; latest: ListVersion | null }

const TABS: { id: Tab; label: 'adminFoods.tab.draft' | 'adminFoods.tab.ready' | 'adminFoods.tab.published' }[] = [
  { id: 'draft', label: 'adminFoods.tab.draft' },
  { id: 'ready', label: 'adminFoods.tab.ready' },
  { id: 'published', label: 'adminFoods.tab.published' },
]

export const EDITOR = '/cilesimet/admin/ushqimet'

const nameOf = (data: { name_sq: string | null; name_en: string }) => data.name_sq || data.name_en

export function AdminFoodsPage() {
  const { t, fmt } = useI18n()
  const online = useOnline()
  const auth = useAuth()
  const isAdmin = auth.status === 'signed_in' && auth.admin
  const catalog = useCatalog()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [tab, setTab] = useState<Tab>('draft')
  const [sheet, openSheet, closeSheet] = useSheetParam('fleta')
  const [query, setQuery] = useState('')
  const [done, setDone] = useState<number | null>(null)

  const load = useCallback(async () => {
    const result = await catalogAdmin.overview()
    setState(result.ok ? { kind: 'ready', ...result.value } : { kind: 'error', error: result.error })
  }, [])
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    void catalogAdmin.overview().then((result) => {
      if (active) setState(result.ok ? { kind: 'ready', ...result.value } : { kind: 'error', error: result.error })
    })
    return () => {
      active = false
    }
  }, [online, isAdmin])

  const drafts = state.kind === 'ready' ? state.drafts.filter((row) => row.status === 'draft') : []
  const ready = state.kind === 'ready' ? state.drafts.filter((row) => row.status === 'gati') : []
  const published = state.kind === 'ready' ? state.published : []
  const counts: Record<Tab, number> = { draft: drafts.length, ready: ready.length, published: published.length }
  const hits = useMemo(() => (catalog.index && query.trim() !== '' ? searchCatalog(catalog.index, query, { limit: 20 }) : []), [catalog.index, query])

  const problem: AdminError | null = !isAdmin ? 'forbidden' : !online ? 'offline' : state.kind === 'error' ? state.error : null
  const latest = state.kind === 'ready' ? state.latest : null

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={t('adminFoods.title')} back={t('adminFoods.back')} fallback="/cilesimet" />
      {problem ? (
        <div role="alert" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-lg p-4')}>
          <p className="m-0 flex gap-2.5 type-body-l">
            {problem === 'offline' ? <Icon name="pa-internet" size={20} className="mt-0.5 shrink-0" /> : null}
            {t(problem === 'offline' ? 'adminFoods.offline' : problem === 'forbidden' ? 'adminFoods.forbidden' : 'adminFoods.failed')}
          </p>
          {problem === 'failed' ? (
            <Button variant="secondary" className="self-start" onClick={() => void load()}>
              {t('adminFoods.retry')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {!problem && state.kind === 'loading' ? <div aria-hidden className="h-[240px] rounded-xl bg-surface" /> : null}
      {!problem && state.kind === 'ready' ? (
        <>
          <div className={cn(surfaceClass, 'flex flex-col gap-1 rounded-lg p-4')}>
            <span className={latest ? 'type-display-s tabular-nums' : 'type-body text-muted-foreground'}>{latest ? t('adminFoods.version', { version: latest.version }) : t('adminFoods.noPublish')}</span>
            {latest ? <span className="type-body text-muted-foreground tabular-nums">{t('adminFoods.lastPublished', { date: fmt.date(new Date(latest.publishedAt), { weekday: false }) })}</span> : null}
            {latest?.notes ? <span className="type-body">{latest.notes}</span> : null}
            {done !== null ? (
              <span role="status" className="type-body-strong tabular-nums">
                {t('adminFoods.publish.done', { version: done })}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Field label={t('adminFoods.search')} hint={t('adminFoods.search.hint')}>
              {(props) => <input {...props} type="search" className={inputClass} placeholder={t('adminFoods.search.placeholder')} value={query} onChange={(event) => setQuery(event.target.value)} />}
            </Field>
            {query.trim() !== '' ? (
              hits.length > 0 ? (
                <Group>
                  {hits.map((food) => (
                    <LinkRow key={food.id} to={`${EDITOR}/${food.id}`} label={food.nameSq || food.nameEn} detail={food.nameSq ? food.nameEn : food.group} />
                  ))}
                </Group>
              ) : (
                <p className="m-0 px-1 type-body text-muted-foreground">{t(catalog.index ? 'adminFoods.search.none' : 'adminFoods.search.loading')}</p>
              )
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <NewDishButton label={t('adminFoods.newDish')} />
            <Button variant="secondary" ground="page" onClick={() => openSheet('usda')}>
              {t('adminFoods.addUsda')}
            </Button>
          </div>

          <div role="tablist" aria-label={t('adminFoods.tabs')} className={cn(surfaceClass, 'grid grid-cols-3 gap-1 rounded-[14px] p-1')}>
            {TABS.map((item) => {
              const selected = item.id === tab
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'flex h-touch min-w-0 items-center justify-center gap-1 rounded-[10px] font-display text-[16px] leading-none font-bold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                    selected ? 'bg-foreground text-background' : 'text-muted-foreground',
                  )}
                >
                  <span className="truncate">{t(item.label)}</span>
                  <span aria-hidden>{counts[item.id]}</span>
                </button>
              )
            })}
          </div>

          <div role="tabpanel" aria-label={t(TABS.find((item) => item.id === tab)!.label)}>
            {tab === 'published' ? (
              published.length === 0 ? (
                <p className="m-0 px-1 type-body text-muted-foreground">{t('adminFoods.empty.published')}</p>
              ) : (
                <Group>
                  {published.map((row) => (
                    <LinkRow key={row.id} to={`${EDITOR}/${row.id}`} label={nameOf(row)} detail={row.deleted_at ? t('adminFoods.row.removed') : macroLine(t, fmt, row)} value={t('adminFoods.row.version', { version: row.list_version })} />
                  ))}
                </Group>
              )
            ) : (tab === 'draft' ? drafts : ready).length === 0 ? (
              <p className="m-0 px-1 type-body text-muted-foreground">{t(tab === 'draft' ? 'adminFoods.empty.draft' : 'adminFoods.empty.ready')}</p>
            ) : (
              <Group>
                {(tab === 'draft' ? drafts : ready).map((row) => (
                  <LinkRow key={row.id} to={`${EDITOR}/${row.id}`} label={nameOf(row.data)} detail={row.data.deleted_at ? t('adminFoods.row.removed') : macroLine(t, fmt, row.data)} />
                ))}
              </Group>
            )}
          </div>

          {ready.length > 0 ? (
            <Button variant="primary" size="xl" onClick={() => openSheet('publish')}>
              {t('adminFoods.publish', { count: ready.length })}
            </Button>
          ) : null}
        </>
      ) : null}

      {sheet === 'usda' && state.kind === 'ready' ? <UsdaSheet drafts={state.drafts} knownIds={catalog.index?.foods} onClose={() => void closeSheet()} /> : null}
      {sheet === 'publish' && state.kind === 'ready' ? (
        <PublishSheet
          ready={ready}
          nextVersion={(latest?.version ?? 1) + 1}
          onClose={() => void closeSheet()}
          onDone={(version) => {
            void closeSheet()
            setDone(version)
            void load()
          }}
          onRefresh={() => {
            void closeSheet()
            void load()
          }}
        />
      ) : null}
    </div>
  )
}

type Translate = ReturnType<typeof useI18n>['t']
type Format = ReturnType<typeof useI18n>['fmt']

function macroLine(t: Translate, fmt: Format, data: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }) {
  return t('adminFoods.row.macros', { kcal: fmt.unit(data.kcal, 'kcal'), protein: fmt.number(data.protein_g), carbs: fmt.number(data.carbs_g), fat: fmt.number(data.fat_g) })
}

function NewDishButton({ label }: { label: string }) {
  const navigate = useNavigate()
  return (
    <Button variant="secondary" ground="page" onClick={() => navigate(`${EDITOR}/re`)}>
      {label}
    </Button>
  )
}

function UsdaSheet({ drafts, knownIds, onClose }: { drafts: CatalogDraftRow[]; knownIds?: readonly { id: string }[]; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [results, setResults] = useState<ExternalFood[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'search' | 'save' | null>(null)

  async function search(event: FormEvent) {
    event.preventDefault()
    if (text.trim() === '') return
    setBusy(true)
    setError(null)
    try {
      const found = await searchUsda(text.trim())
      setResults(found.filter((food) => food.usdaType === 'foundation' || food.usdaType === 'sr_legacy'))
    } catch {
      setError('search')
    }
    setBusy(false)
  }

  async function choose(food: ExternalFood) {
    const draft = draftFromUsda(food)
    if (!draft) return
    // Një draft ose një ushqim që ekziston tashmë hapet siç është: nuk mbishkruhet.
    if (!drafts.some((row) => row.id === draft.id) && !knownIds?.some((item) => item.id === draft.id)) {
      setBusy(true)
      const saved = await catalogAdmin.save(draft.id, draft.data, 'draft')
      setBusy(false)
      if (!saved.ok) {
        setError('save')
        return
      }
    }
    onClose()
    navigate(`${EDITOR}/${draft.id}`)
  }

  return (
    <Sheet title={t('adminFoods.addUsda')} description={t('adminFoods.usda.description')} onClose={onClose}>
      <form onSubmit={(event) => void search(event)} className="flex items-end gap-2">
        <Field label={t('adminFoods.usda.search')} className="min-w-0 flex-1">
          {(props) => <input {...props} type="search" className={inputClass} value={text} onChange={(event) => setText(event.target.value)} />}
        </Field>
        <Button type="submit" variant="secondary" disabled={busy || text.trim() === ''}>
          {t('adminFoods.usda.go')}
        </Button>
      </form>
      {error ? (
        <p role="alert" className="m-0 type-body text-danger">
          {t(error === 'search' ? 'adminFoods.usda.failed' : 'adminFoods.usda.saveFailed')}
        </p>
      ) : null}
      {results && results.length === 0 ? <p className="m-0 type-body text-muted-foreground">{t('adminFoods.usda.none')}</p> : null}
      {results && results.length > 0 ? (
        <Group>
          {results.map((food) => (
            <button
              key={food.sourceId}
              type="button"
              disabled={busy}
              onClick={() => void choose(food)}
              className="flex min-h-[52px] w-full flex-col justify-center gap-0.5 border-b border-border px-4 py-1.5 text-left last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground disabled:opacity-50"
            >
              <span className="type-body-strong">{food.name}</span>
              <span className="type-caption text-muted-foreground tabular-nums">
                {t(food.usdaType === 'foundation' ? 'adminFoods.usda.foundation' : 'adminFoods.usda.srLegacy')} · {fmt.unit(food.kcal, 'kcal')}
              </span>
            </button>
          ))}
        </Group>
      ) : null}
    </Sheet>
  )
}

function PublishSheet({ ready, nextVersion, onClose, onDone, onRefresh }: { ready: CatalogDraftRow[]; nextVersion: number; onClose: () => void; onDone: (version: number) => void; onRefresh: () => void }) {
  const { t } = useI18n()
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'not_admin' | 'nothing_ready' | 'offline' | 'failed' | null>(null)
  // Ushqimi që dështoi, kur mesazhi i Postgres-it e ka (rreshti i dështuar mban ID-në e tij).
  const [culprit, setCulprit] = useState<string | null>(null)

  async function publish() {
    setBusy(true)
    setError(null)
    setCulprit(null)
    const result = await catalogAdmin.publish(notes)
    setBusy(false)
    if (result.ok) onDone(result.version)
    else if (result.error === 'nothing_ready') {
      setError('nothing_ready')
      onRefresh()
    } else {
      setError(result.error)
      const id = culpritOf(ready.map((row) => row.id), result.detail)
      const row = ready.find((item) => item.id === id)
      if (row) setCulprit(nameOf(row.data))
    }
  }

  const errorKey = { not_admin: 'adminFoods.publish.notAdmin', nothing_ready: 'adminFoods.publish.nothingReady', offline: 'adminFoods.publish.offline', failed: 'adminFoods.publish.failed' } as const
  return (
    <Sheet
      title={t('adminFoods.publish.title')}
      description={t('adminFoods.publish.description', { count: ready.length, version: nextVersion })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void publish()}>
          {t('adminFoods.publish.confirm')}
        </Button>
      }
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {ready.map((row) => (
          <li key={row.id} className="flex min-h-touch items-center gap-2 border-b border-border type-body last:border-b-0">
            <span className="min-w-0 flex-1 truncate">{nameOf(row.data)}</span>
            {row.data.deleted_at ? <span className="type-caption text-muted-foreground">{t('adminFoods.row.removed')}</span> : null}
          </li>
        ))}
      </ul>
      <Field label={t('adminFoods.publish.notes')} hint={t('adminFoods.publish.notesHint')}>
        {(props) => <textarea {...props} rows={3} maxLength={500} className={cn(inputClass, 'h-auto min-h-touch py-2.5')} value={notes} onChange={(event) => setNotes(event.target.value)} />}
      </Field>
      {error ? (
        <p role="alert" className="m-0 type-body text-danger">
          {culprit && error === 'failed' ? t('adminFoods.publish.failedFor', { name: culprit }) : t(errorKey[error])}
        </p>
      ) : null}
    </Sheet>
  )
}
