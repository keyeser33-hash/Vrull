import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { checkMacros, dishId, dishMacros, DISH_ID_PREFIX, type DraftIssue, draftFromFood, KCAL_MAX, MACRO_MAX, newDishData, photoPath, validateDraft } from '@/catalog/admin'
import { type FormState, dataFromForm, formFromData, parseNumber, recipeTouched } from '@/catalog/admin-form'
import { preparePhoto } from '@/catalog/admin-photo'
import type { CatalogServerData } from '@/catalog/server-row'
import type { CatalogFood } from '@/catalog/types'
import { useCatalog } from '@/catalog/use-catalog'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { catalogAdmin, useAuth } from '@/data/app-data'
import { type AdminError, dataFromRow } from '@/data/catalog-admin'
import type { CatalogDraftRow, CatalogServerRow } from '@/catalog/server-row'
import { useI18n } from '@/i18n/use-i18n'
import type { MessageKey } from '@/i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { type Errors, GuideSheet, IconGrid, IngredientSheet, Chip, Section, TextField, Toggle } from './admin-food-parts'
import { LICENSES } from './admin-food-licenses'

// Redaktori i një ushqimi ose pjate të Listës (V135, V136, SPEC §0.3p): `/cilesimet/admin/ushqimet/:id`, `re` = pjatë e re.
// Hapet nga drafti i serverit, pastaj nga rreshti i publikuar, pastaj nga ushqimi i Listës në telefon (ndryshimi krijon
// draft me të njëjtën ID). Kontrollet e SQL-it bëhen para ruajtjes dhe gabimi del te fusha; paralajmërimi i makrove nuk e ndal ruajtjen.

const LIST = '/cilesimet/admin/ushqimet'

type Server = { draft: CatalogDraftRow | null; published: CatalogServerRow | null; taken: ReadonlySet<string> }
type Load = { kind: 'loading' } | { kind: 'error'; error: AdminError } | { kind: 'ready'; server: Server }

export function AdminFoodPage() {
  const { t } = useI18n()
  const { id: routeId = '' } = useParams()
  const online = useOnline()
  const auth = useAuth()
  const isAdmin = auth.status === 'signed_in' && auth.admin
  const catalog = useCatalog()
  // Rezultati mban ID-në e ushqimit: kur rruga ndryshon, ngarkimi kthehet te "po ngarkohet" pa e ndezur me efekt.
  const [loaded, setLoaded] = useState<{ id: string; load: Load } | null>(null)
  const load: Load = loaded && loaded.id === routeId ? loaded.load : { kind: 'loading' }

  useEffect(() => {
    if (!isAdmin) return
    let active = true
    void (async () => {
      let next: Load
      if (routeId === 're') {
        const overview = await catalogAdmin.overview()
        next = overview.ok
          ? { kind: 'ready', server: { draft: null, published: null, taken: new Set([...overview.value.drafts.map((row) => row.id), ...overview.value.published.map((row) => row.id)]) } }
          : { kind: 'error', error: overview.error }
      } else {
        const draft = await catalogAdmin.draft(routeId)
        if (!draft.ok) next = { kind: 'error', error: draft.error }
        else {
          const published = draft.value ? null : await catalogAdmin.published(routeId)
          next = published && !published.ok ? { kind: 'error', error: published.error } : { kind: 'ready', server: { draft: draft.value, published: published?.ok ? published.value : null, taken: new Set() } }
        }
      }
      if (active) setLoaded({ id: routeId, load: next })
    })()
    return () => {
      active = false
    }
  }, [routeId, online, isAdmin])

  const problem: AdminError | null = !isAdmin ? 'forbidden' : !online ? 'offline' : load.kind === 'error' ? load.error : null
  const catalogFood = useMemo(() => catalog.index?.foods.find((food) => food.id === routeId) ?? null, [catalog.index, routeId])

  let content = null
  if (!problem && load.kind === 'ready') {
    const { server } = load
    const source = routeId === 're' ? { data: newDishData(), status: 'new' as const } : server.draft ? { data: server.draft.data, status: server.draft.status } : server.published ? { data: dataFromRow(server.published), status: 'published' as const } : catalogFood ? { data: draftFromFood(catalogFood), status: 'published' as const } : null
    if (source) content = <Editor key={routeId} routeId={routeId} initial={source.data} status={source.status} taken={server.taken} knownIds={catalog.index?.foods ?? null} />
    else if (catalog.complete || catalog.failed) content = <p className="m-0 px-1 type-body text-muted-foreground">{t('adminFoods.notFound')}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={routeId === 're' ? t('adminFoods.new') : t('adminFoods.title')} back={t('adminFoods.backToList')} fallback={LIST} />
      {problem ? (
        <div role="alert" className={cn(surfaceClass, 'flex gap-2.5 rounded-lg p-4 type-body-l')}>
          {problem === 'offline' ? <Icon name="pa-internet" size={20} className="mt-0.5 shrink-0" /> : null}
          {t(problem === 'offline' ? 'adminFoods.offline' : problem === 'forbidden' ? 'adminFoods.forbidden' : 'adminFoods.failed')}
        </div>
      ) : null}
      {!problem && !content ? <div aria-hidden className="h-[320px] rounded-xl bg-surface" /> : null}
      {content}
    </div>
  )
}

const ISSUE_KEY: Record<string, MessageKey> = {
  required: 'adminFoods.error.required',
  too_long: 'adminFoods.error.tooLong',
  range: 'adminFoods.error.range',
  grams: 'adminFoods.error.grams',
  bad_id: 'adminFoods.error.id',
  photo_source: 'adminFoods.error.photoSource',
  photo_license: 'adminFoods.error.photoLicense',
  photo_path: 'adminFoods.error.photoPath',
  ingredients: 'adminFoods.error.ingredients',
  recipe_source: 'adminFoods.error.recipeSource',
  icon: 'adminFoods.error.icon',
}

const FIELD_OF: Record<string, string> = { nameEn: 'nameEn', nameSq: 'nameSq', group: 'group', kcal: 'kcal', protein: 'protein', carbs: 'carbs', fat: 'fat', fiber: 'fiber', icon: 'icon', photo: 'photo', portions: 'portions', ingredients: 'ingredients', recipe: 'recipe', id: 'name', sourceId: 'name', nameSource: 'nameEn', rank: 'group', carbsNote: 'group' }

type Pending = { data: ArrayBuffer; preview: string }
type Notice = null | 'saved' | 'savedReady' | 'failed' | 'fix' | 'uploadFailed'

function Editor({ routeId, initial, status: initialStatus, taken, knownIds }: { routeId: string; initial: CatalogServerData; status: 'new' | 'draft' | 'gati' | 'published'; taken: ReadonlySet<string>; knownIds: readonly CatalogFood[] | null }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const catalog = useCatalog()
  const dish = initial.source === 'vrull_recipe'
  const isNew = routeId === 're'
  const first = useRef(formFromData(initial))
  const [form, setForm] = useState<FormState>(first.current)
  const [status, setStatus] = useState(initialStatus)
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [photoFailed, setPhotoFailed] = useState(false)
  const [sheet, openSheet, closeSheet] = useSheetParam('fleta')
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }))
  const hasDraft = status === 'draft' || status === 'gati'

  const byId = useMemo(() => new Map((knownIds ?? []).map((food) => [food.id, food])), [knownIds])
  const lookup = (ingredientId: string) => byId.get(ingredientId)
  const recipeResult = useMemo(
    () =>
      dishMacros(
        form.ingredients.map((item) => ({ id: item.id, grams: parseNumber(item.grams) })),
        lookup,
        form.cooked.trim() === '' ? null : parseNumber(form.cooked),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form.ingredients, form.cooked, byId],
  )
  const touched = dish && recipeTouched(form, first.current)
  const derived = dish && touched ? recipeResult.macros : null

  // Fotoja e ruajtur: pamja paraprake me adresë të nënshkruar (faqja është me internet).
  const savedPath = form.photo && !pending ? form.photo.path : null
  useEffect(() => {
    let active = true
    setPhotoUrl(null)
    if (savedPath) void catalogAdmin.photoUrl(savedPath).then((url) => active && setPhotoUrl(url))
    return () => {
      active = false
    }
  }, [savedPath])
  useEffect(
    () => () => {
      if (pending) URL.revokeObjectURL(pending.preview)
    },
    [pending],
  )

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoFailed(false)
    try {
      const data = await preparePhoto(file)
      setPending({ data, preview: URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })) })
      setForm((current) => ({ ...current, photo: { path: '', source: current.photo?.source || 'Vrull', author: current.photo?.author ?? '', url: current.photo?.url ?? '', license: current.photo?.license ?? '' } }))
    } catch {
      setPhotoFailed(true)
    }
  }

  const macroValues = derived
    ? { kcal: derived.kcal, proteinG: derived.proteinG, carbsG: derived.carbsG, fatG: derived.fatG }
    : { kcal: parseNumber(form.kcal), proteinG: parseNumber(form.protein), carbsG: parseNumber(form.carbs), fatG: parseNumber(form.fat) }
  const macroCheck = Object.values(macroValues).every(Number.isFinite) ? checkMacros(macroValues) : null

  function errorsFrom(issues: DraftIssue[]): Errors {
    const out: Errors = {}
    for (const issue of issues) {
      const field = FIELD_OF[issue.field] ?? issue.field
      const key = issue.field === 'portions' || issue.field === 'ingredients' ? (issue.index === undefined ? field : `${field}:${issue.index}`) : field
      let message: string
      if (issue.code === 'range') message = issue.field === 'kcal' ? t('adminFoods.error.range.kcal', { max: KCAL_MAX }) : issue.field === 'rank' || issue.field === 'carbsNote' ? t('adminFoods.error.range') : t('adminFoods.error.range.macro', { max: MACRO_MAX })
      else message = t(ISSUE_KEY[issue.code] ?? 'adminFoods.error.required')
      out[key] ??= message
    }
    return out
  }

  async function save(next: 'draft' | 'gati', overrides: Partial<FormState> = {}) {
    const current = { ...form, ...overrides }
    // Id e pjatës së re del nga emri; ushqimet e tjera mbajnë ID e tyre.
    const id = isNew ? dishId(current.nameSq.trim() || current.nameEn.trim(), new Set([...taken, ...(knownIds ?? []).map((food) => food.id)])) : routeId
    const sourceId = isNew ? id.slice(DISH_ID_PREFIX.length) : initial.source_id
    const photoWithPath = current.photo && pending ? { ...current.photo, path: photoPath(id, Date.now()) } : current.photo
    const data = dataFromForm({ ...current, photo: photoWithPath }, initial, sourceId, derived)
    const issues = validateDraft(id, data)
    // Përbërës ndryshuar dhe makrot nuk llogariten (një përbërës mungon te lista): ruajtja do të mbante makrot e vjetra, ndaj refuzohet
    // me gabim te përbërësi që mungon.
    const missing: Errors = {}
    if (dish && touched && !derived) {
      current.ingredients.forEach((item, index) => {
        if (!byId.has(item.id)) missing[`ingredients:${index}`] = t('adminFoods.error.ingredientMissing')
      })
    }
    if (issues.length > 0 || Object.keys(missing).length > 0) {
      setErrors({ ...missing, ...errorsFrom(issues) })
      setNotice('fix')
      return
    }
    setErrors({})
    setBusy(true)
    if (pending && photoWithPath) {
      const uploaded = await catalogAdmin.uploadPhoto(photoWithPath.path, pending.data)
      if (!uploaded.ok) {
        setBusy(false)
        setNotice('uploadFailed')
        return
      }
    }
    const saved = await catalogAdmin.save(id, data, next)
    setBusy(false)
    if (!saved.ok) {
      // Fotoja u ngarkua por drafti nuk u ruajt: skedari i ngarkuar nuk lihet pa pronar te kova.
      if (pending && photoWithPath) void catalogAdmin.removePhoto(photoWithPath.path)
      setNotice('failed')
      return
    }
    setNotice(next === 'gati' ? 'savedReady' : 'saved')
    setStatus(next)
    setForm((value) => ({ ...value, ...overrides, photo: photoWithPath }))
    setPending(null)
    if (isNew) navigate(`${LIST}/${id}`, { replace: true })
  }

  async function removeDraft() {
    setBusy(true)
    const result = await catalogAdmin.remove(routeId)
    setBusy(false)
    if (result.ok) {
      // Hyrja e pyetjes hiqet e para, që "mbrapa" të mos kthejë te pjata e fshirë.
      await closeSheet()
      navigate(LIST, { replace: true })
    } else {
      void closeSheet()
      setNotice('failed')
    }
  }

  const statusKey = form.deletedAt ? 'adminFoods.status.removed' : status === 'gati' ? 'adminFoods.status.ready' : status === 'draft' ? 'adminFoods.status.draft' : status === 'new' ? 'adminFoods.new' : 'adminFoods.status.published'
  const e = errors
  const macroInput = (key: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber', label: MessageKey) => (
    <TextField
      label={t(label)}
      numeric
      value={derived ? fmtNumber(derived, key) : form[key]}
      readOnly={derived !== null}
      error={e[key]}
      onChange={(value) => set({ [key]: value })}
    />
  )
  function fmtNumber(macros: NonNullable<typeof derived>, key: 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber') {
    const value = { kcal: macros.kcal, protein: macros.proteinG, carbs: macros.carbsG, fat: macros.fatG, fiber: macros.fiberG }[key]
    return value === null ? '' : String(value)
  }
  const noticeKey = { saved: 'adminFoods.saved', savedReady: 'adminFoods.savedReady', failed: 'adminFoods.saveFailed', fix: 'adminFoods.fixErrors', uploadFailed: 'adminFoods.photo.uploadFailed' } as const
  const preview = pending?.preview ?? photoUrl

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 type-label text-muted-foreground">{t(statusKey)}</p>

      <Section title={t('adminFoods.section.names')}>
        <TextField label={t('adminFoods.nameSq')} value={form.nameSq} error={e.nameSq ?? e.name} onChange={(value) => set({ nameSq: value })} />
        <TextField label={t('adminFoods.nameEn')} value={form.nameEn} error={e.nameEn} onChange={(value) => set({ nameEn: value })} />
        <Toggle label={t('adminFoods.nameChecked')} checked={form.checked} onChange={(checked) => set({ checked })} />
        <TextField label={t('adminFoods.group')} value={form.group} error={e.group} onChange={(value) => set({ group: value })} />
      </Section>

      <Section title={t('adminFoods.section.macros')}>
        {dish ? <p className="m-0 type-caption text-muted-foreground">{t('adminFoods.macrosFromIngredients')}</p> : null}
        <div className="grid grid-cols-2 gap-3">
          {macroInput('kcal', 'adminFoods.kcal')}
          {macroInput('protein', 'adminFoods.protein')}
          {macroInput('carbs', 'adminFoods.carbs')}
          {macroInput('fat', 'adminFoods.fat')}
          {macroInput('fiber', 'adminFoods.fiber')}
        </div>
        {macroCheck ? (
          <p role="status" className={cn('m-0 flex gap-2 type-body', macroCheck.warn ? 'text-foreground' : 'text-muted-foreground')}>
            {macroCheck.warn ? <Icon name="kyc" size={18} className="mt-0.5 shrink-0" /> : null}
            <span className="tabular-nums">
              {macroCheck.warn
                ? t('adminFoods.macroWarn', { computed: fmt.unit(macroCheck.computed, 'kcal') })
                : t('adminFoods.macroOk', { computed: fmt.unit(macroCheck.computed, 'kcal') })}
            </span>
          </p>
        ) : null}
      </Section>

      <Section title={t('adminFoods.section.portions')}>
        {e.portions ? <p className="m-0 type-caption text-danger">{e.portions}</p> : null}
        {form.portions.map((portion, index) => (
          <div key={index} className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0 last:pb-0">
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <TextField label={t('adminFoods.portion.sq')} value={portion.sq} onChange={(value) => set({ portions: form.portions.map((item, at) => (at === index ? { ...item, sq: value } : item)) })} />
              <TextField label={t('adminFoods.portion.en')} value={portion.en} error={e[`portions:${index}`]} onChange={(value) => set({ portions: form.portions.map((item, at) => (at === index ? { ...item, en: value } : item)) })} />
            </div>
            <div className="flex items-end gap-2">
              <TextField label={t('adminFoods.portion.grams')} numeric value={portion.grams} error={e[`portions:${index}`]} onChange={(value) => set({ portions: form.portions.map((item, at) => (at === index ? { ...item, grams: value } : item)) })} />
              {/* `key`: rreshti që ngjitet del nën gisht me të njëjtin emër; prekja e dytë s'duhet ta fshijë. */}
              <Button key={form.portions.length} variant="ghost" size="icon" aria-label={t('adminFoods.portion.remove', { index: index + 1 })} onClick={() => set({ portions: form.portions.filter((_, at) => at !== index) })}>
                <Icon name="mbyll-vrull" size={20} />
              </Button>
            </div>
          </div>
        ))}
        <Button variant="secondary" className="self-start" onClick={() => set({ portions: [...form.portions, { en: '', sq: '', grams: '' }] })}>
          {t('adminFoods.portion.add')}
        </Button>
      </Section>

      <Section title={t('adminFoods.section.icon')}>
        <IconGrid value={form.icon} error={e.icon} onChange={(icon) => set({ icon })} />
      </Section>

      <Section title={t('adminFoods.section.photo')}>
        <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg bg-surface-2">
          {preview ? <img src={preview} alt={t('adminFoods.photo.alt')} className="size-full object-cover" /> : <span className="type-body text-muted-foreground">{t('adminFoods.photo.none')}</span>}
        </div>
        {pending ? <p className="m-0 type-caption text-muted-foreground">{t('adminFoods.photo.pending')}</p> : null}
        {photoFailed ? (
          <p role="alert" className="m-0 type-body text-danger">
            {t('adminFoods.photo.failed')}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => openSheet('guide')}>
            {t('adminFoods.photo.take')}
          </Button>
          <Button variant="secondary" onClick={() => gallery.current?.click()}>
            {t('adminFoods.photo.pick')}
          </Button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" data-testid="photo-camera" onChange={(event) => void pick(event)} />
        <input ref={gallery} type="file" accept="image/*" className="hidden" data-testid="photo-gallery" onChange={(event) => void pick(event)} />
        {form.photo ? (
          <>
            <TextField label={t('adminFoods.photo.source')} value={form.photo.source} error={e.photo && !form.photo.source.trim() ? e.photo : undefined} onChange={(value) => set({ photo: { ...form.photo!, source: value } })} />
            <TextField label={t('adminFoods.photo.author')} value={form.photo.author} onChange={(value) => set({ photo: { ...form.photo!, author: value } })} />
            <TextField label={t('adminFoods.photo.url')} value={form.photo.url} onChange={(value) => set({ photo: { ...form.photo!, url: value } })} />
            <div role="radiogroup" aria-label={t('adminFoods.photo.license')} className="flex flex-col gap-2">
              <span className="type-caption text-muted-foreground">{t('adminFoods.photo.license')}</span>
              <div className="flex flex-wrap gap-2">
                {LICENSES.map((license) => (
                  <Chip key={license.id} selected={form.photo!.license === license.id} onSelect={() => set({ photo: { ...form.photo!, license: license.id } })}>
                    {t(license.label)}
                  </Chip>
                ))}
              </div>
              {e.photo && form.photo.source.trim() ? <p className="m-0 type-caption text-danger">{e.photo}</p> : null}
            </div>
            <Button
              variant="outline"
              className="self-start"
              onClick={() => {
                setPending(null)
                set({ photo: null })
              }}
            >
              {t('adminFoods.photo.remove')}
            </Button>
          </>
        ) : null}
      </Section>

      {dish ? (
        <Section title={t('adminFoods.section.recipe')}>
          <h3 className="m-0 type-body-strong">{t('adminFoods.ingredients')}</h3>
          {form.ingredients.map((item, index) => {
            const known = lookup(item.id)
            const patch = (change: Partial<(typeof form.ingredients)[number]>) => set({ ingredients: form.ingredients.map((row, at) => (at === index ? { ...row, ...change } : row)) })
            return (
              <div key={`${item.id}-${index}`} className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0 last:pb-0">
                <p className="m-0 type-body-strong">{known ? known.nameSq || known.nameEn : item.id}</p>
                <p className="m-0 type-caption text-muted-foreground">{known ? t('adminFoods.ingredient.id', { id: item.id }) : t('adminFoods.ingredient.missing')}</p>
                <TextField label={t('adminFoods.ingredient.text')} value={item.text} error={e[`ingredients:${index}`]} onChange={(value) => patch({ text: value })} />
                <div className="flex items-end gap-2">
                  <TextField label={t('adminFoods.ingredient.grams')} numeric value={item.grams} error={e[`ingredients:${index}`]} onChange={(value) => patch({ grams: value })} />
                  <Button key={form.ingredients.length} variant="ghost" size="icon" aria-label={t('adminFoods.ingredient.remove', { index: index + 1 })} onClick={() => set({ ingredients: form.ingredients.filter((_, at) => at !== index) })}>
                    <Icon name="mbyll-vrull" size={20} />
                  </Button>
                </div>
              </div>
            )
          })}
          {e.ingredients ? <p className="m-0 type-caption text-danger">{e.ingredients}</p> : null}
          <Button variant="secondary" className="self-start" onClick={() => openSheet('ingredient')}>
            {t('adminFoods.ingredient.add')}
          </Button>
          <TextField label={t('adminFoods.cooked')} numeric hint={t('adminFoods.cookedHint')} value={form.cooked} onChange={(value) => set({ cooked: value })} />
          <TextField label={t('adminFoods.recipe.label')} value={form.sourceLabel} error={e.recipe} onChange={(value) => set({ sourceLabel: value })} />
          <TextField label={t('adminFoods.recipe.title')} value={form.sourceTitle} onChange={(value) => set({ sourceTitle: value })} />
          <TextField label={t('adminFoods.recipe.url')} value={form.sourceUrl} onChange={(value) => set({ sourceUrl: value })} />
          <TextField label={t('adminFoods.recipe.noteSq')} area value={form.noteSq} onChange={(value) => set({ noteSq: value })} />
          <TextField label={t('adminFoods.recipe.noteEn')} area value={form.noteEn} onChange={(value) => set({ noteEn: value })} />
          <TextField label={t('adminFoods.recipe.portionSq')} value={form.portionSq} onChange={(value) => set({ portionSq: value })} />
          <TextField label={t('adminFoods.recipe.portionEn')} value={form.portionEn} onChange={(value) => set({ portionEn: value })} />
          <TextField label={t('adminFoods.recipe.estimates')} hint={t('adminFoods.recipe.estimatesHint')} area value={form.estimates} onChange={(value) => set({ estimates: value })} />
          <Toggle label={t('adminFoods.recipe.readers')} hint={t('adminFoods.recipe.readersHint')} checked={form.readers} onChange={(readers) => set({ readers })} />
          <Toggle label={t('adminFoods.recipe.estimate')} hint={t('adminFoods.recipe.estimateHint')} checked={form.estimate} onChange={(estimate) => set({ estimate })} />
        </Section>
      ) : null}

      {notice ? (
        <p role={notice === 'saved' || notice === 'savedReady' ? 'status' : 'alert'} className={cn('m-0 type-body-strong', notice === 'saved' || notice === 'savedReady' ? '' : 'text-danger')}>
          {t(noticeKey[notice])}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void save('draft')}>
          {t('adminFoods.save')}
        </Button>
        {status === 'gati' ? (
          <Button variant="secondary" ground="page" size="lg" className="w-full" disabled={busy} onClick={() => void save('draft')}>
            {t('adminFoods.backToDraft')}
          </Button>
        ) : (
          <Button variant="secondary" ground="page" size="lg" className="w-full" disabled={busy} onClick={() => void save('gati')}>
            {t('adminFoods.markReady')}
          </Button>
        )}
        {form.deletedAt ? (
          <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={() => void save('draft', { deletedAt: null })}>
            {t('adminFoods.restore')}
          </Button>
        ) : (
          <Button variant="outline" size="lg" className="w-full" disabled={busy || isNew} onClick={() => void save('draft', { deletedAt: new Date().toISOString() })}>
            {t('adminFoods.remove')}
          </Button>
        )}
        {hasDraft ? (
          <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={() => openSheet('delete')}>
            {t('adminFoods.delete')}
          </Button>
        ) : null}
      </div>

      {sheet === 'guide' ? (
        <GuideSheet
          onClose={() => void closeSheet()}
          onOpen={() => {
            void closeSheet()
            camera.current?.click()
          }}
        />
      ) : null}
      {sheet === 'ingredient' ? (
        <IngredientSheet
          index={catalog.index}
          onClose={() => void closeSheet()}
          onPick={(food) => {
            set({ ingredients: [...form.ingredients, { text: food.nameSq || food.nameEn, grams: '100', id: food.id }] })
            void closeSheet()
          }}
        />
      ) : null}
      {sheet === 'delete' ? (
        <Sheet
          title={t('adminFoods.delete.title')}
          description={t('adminFoods.delete.description')}
          onClose={() => void closeSheet()}
          footer={
            <Button variant="danger" size="xl" disabled={busy} onClick={() => void removeDraft()}>
              {t('adminFoods.delete.confirm')}
            </Button>
          }
        />
      ) : null}
    </div>
  )
}
