import { useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { BarcodeSheet } from '@/components/food/barcode-sheet'
import { CustomFoodSheet } from '@/components/food/custom-food-sheet'
import { IngredientSearchSheet, IngredientTextSheet, type Picked } from '@/components/food/dish-ingredient-sheet'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { checkDraft, type DishDraft, type DraftItem, draftOf, EMPTY_DRAFT, loadDraft, saveDraft } from '@/data/dish-draft'
import { cookAgain, type Dish, keepAsFood, MissingIngredientError, readDish, removeDish, saveDish } from '@/data/dishes'
import { foodById, foodsById } from '@/data/foods'
import { foodName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { macrosFor } from '@/nutrition/jim'
import { gramsText, parseGrams } from './nutrition-format'

// Gatimi: një gjellë me përbërës, peshë totale dhe porcione (V240). `:dishId` është `i-ri` për një gatim të ri, ndryshe
// id-ja e ushqimit të gatimit. Çdo ndryshim ruhet si draft në telefon. Fletat hapen me `?ndrysho=`, që butoni mbrapa i
// Android-it t'i mbyllë. Nga kërkimi vjen `location.state.from`: pas ruajtjes së një gatimi të ri hapet sasia e tij aty.

const NEW = 'i-ri'

export function DishPage() {
  const { dishId = NEW } = useParams()
  return <DishLoader key={dishId} dishId={dishId} />
}

function DishLoader({ dishId }: { dishId: string }) {
  const { t } = useI18n()
  const isNew = dishId === NEW
  const found = useLocalQuery(async () => ({ dish: isNew ? null : await readDish(store, dishId) }), [dishId])
  const [removed, setRemoved] = useState<(() => Promise<void>) | null>(null)
  const [kept, setKept] = useState(false)
  const header = <BackHeader back={t('common.back')} title={isNew ? t('dish.new') : (found?.dish?.name ?? t('dish.title'))} fallback="/ushqimi" />
  if (removed) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <p role="status" className="type-body">
          {t('dish.deleted')}
        </p>
        <Button
          variant="outline"
          onClick={async () => {
            await removed()
            setRemoved(null)
          }}
        >
          {t('dish.undo')}
        </Button>
      </div>
    )
  }
  const onRemoved = (undo: () => Promise<void>) => setRemoved(() => undo)
  return (
    <div className="flex flex-col gap-5">
      {header}
      {kept ? (
        <p role="status" className="type-body">
          {t('dish.kept')}
        </p>
      ) : !found ? null : !isNew && !found.dish ? (
        <p className="type-body text-muted-foreground">{t('dish.missing')}</p>
      ) : found.dish?.lost ? (
        <LostDish dish={found.dish} lost={found.dish.lost} onKept={() => setKept(true)} onRemoved={onRemoved} />
      ) : (
        <DishEditor dishId={dishId} dish={found.dish} onRemoved={onRemoved} />
      )}
    </div>
  )
}

/** Gatimi që humbi recetën (V259g): çfarë ndodhi, vlerat që mbetën dhe dy rrugë dalëse. */
function LostDish({ dish, lost, onKept, onRemoved }: { dish: Dish; lost: NonNullable<Dish['lost']>; onKept: () => void; onRemoved: (undo: () => Promise<void>) => void }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  return (
    <>
      <p className="type-body">{t(lost.waiting ? 'dish.waiting' : 'dish.lost')}</p>
      <section className="flex flex-col gap-1 rounded-lg border border-surface-border bg-surface p-4 tabular-nums">
        <p className="type-title">{t('dish.search.per100', { kcal: fmt.unit(Math.round(lost.per100.kcal), 'kcal') })}</p>
        {lost.portionG !== null ? (
          <p className="type-caption text-muted-foreground">
            {t('dish.perPortion', { grams: gramsText(i18n, Math.round(lost.portionG)) })}: {fmt.unit(Math.round((lost.per100.kcal * lost.portionG) / 100), 'kcal')}
          </p>
        ) : null}
      </section>
      <div className="flex flex-col gap-2 pb-2">
        {lost.waiting ? null : (
          <>
            <Button
              variant="primary"
              size="xl"
              onClick={async () => {
                await keepAsFood(store, dish.id)
                saveDraft(dish.id, null)
                onKept()
              }}
            >
              {t('dish.keep')}
            </Button>
            <p className="type-caption text-muted-foreground">{t('dish.keepHint')}</p>
          </>
        )}
        <Button
          variant="ghost"
          onClick={async () => {
            const undo = await removeDish(store, dish.id)
            saveDraft(dish.id, null)
            onRemoved(undo)
          }}
        >
          <Icon name="mbyll-vrull" size={18} />
          {t('dish.delete')}
        </Button>
      </div>
    </>
  )
}

function DishEditor({ dishId, dish, onRemoved }: { dishId: string; dish: Dish | null; onRemoved: (undo: () => Promise<void>) => void }) {
  const i18n = useI18n()
  const { t, fmt, lang } = i18n
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  // Pa ndarës mijëshesh, që fusha të lexohet përsëri si i njëjti numër.
  const shown = (value: number) => String(value).replace('.', lang === 'sq' ? ',' : '.')
  const saved = dish ? draftOf(dish, shown) : EMPTY_DRAFT
  const [stored, setStored] = useState<DishDraft | null>(() => loadDraft(dishId))
  // Drafti i ruajtur mban vlerat e çastit kur u shtua përbërësi: faqja llogarit me ato të sotme (V259d).
  const foods = useLocalQuery(() => foodsById(store), [])
  const raw = stored ?? saved
  const draft = {
    ...raw,
    items: raw.items.map((item) => {
      const food = foods?.get(item.foodId)
      return food ? { ...item, name: food.name, sourceId: food.sourceId, per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG } } : item
    }),
  }
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [recooked, setRecooked] = useState(false)
  const [newName, setNewName] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const { values, problem, input } = checkDraft(draft)

  const change = (next: (current: DishDraft) => DishDraft) =>
    setStored((current) => {
      const result = next(current ?? saved)
      saveDraft(dishId, result)
      return result
    })
  const set = (patch: Partial<DishDraft>) => change((current) => ({ ...current, ...patch }))
  const setItem = (key: string, grams: string) => change((current) => ({ ...current, items: current.items.map((item) => (item.key === key ? { ...item, grams } : item)) }))

  const sheet = params.get('ndrysho')
  const open = (name: string) => setParams({ ndrysho: name })
  const swap = (name: string) => setParams({ ndrysho: name }, { replace: true })
  const close = () => navigate(-1)

  async function add(picked: Picked[], message: string | null = null) {
    const items: DraftItem[] = []
    for (const { foodId, grams } of picked) {
      const food = await foodById(store, foodId)
      if (!food) continue
      items.push({ key: crypto.randomUUID(), foodId, name: food.name, sourceId: food.sourceId, grams: grams === null ? '' : shown(Math.round(grams)), per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG } })
    }
    setNote(message)
    change((current) => ({ ...current, items: [...current.items, ...items] }))
    close()
  }

  async function save() {
    setTried(true)
    setMissing(null)
    if (busy || !input) return
    setBusy(true)
    try {
      const id = await saveDish(store, { ...input, id: dish?.id }, t('dish.portionLabel'))
      saveDraft(dishId, null)
      setStored(null)
      const from = (location.state as { from?: string } | null)?.from
      if (!dish && from) {
        const [path, search] = from.split('?')
        const query = new URLSearchParams(search)
        query.set('ndrysho', 'sasia')
        query.set('ushqimi', id)
        navigate(`${path}?${query}`, { replace: true })
      } else if (!dish) navigate(`/ushqimi/gatimi/${id}`, { replace: true })
      else if (location.key === 'default') navigate('/ushqimi', { replace: true })
      else navigate(-1)
    } catch (error) {
      if (!(error instanceof MissingIngredientError)) throw error
      setMissing(draft.items.filter((item) => error.foodIds.includes(item.foodId)).map((item) => foodName(t, item)).join(', '))
    } finally {
      setBusy(false)
    }
  }

  const macros = values ? [values.per100, ...(values.perPortion ? [values.perPortion] : [])] : []
  const heading = 'type-label text-muted-foreground'

  return (
    <>
      {dish && stored && !busy ? (
        <p role="status" className="type-caption text-muted-foreground">
          {t(stored.base === dish.recipeId ? 'dish.unsaved' : 'dish.stale')}
        </p>
      ) : null}
      {dish && dish.left !== null && dish.servings !== null ? (
        <section className="flex flex-col gap-3 rounded-lg border border-surface-border bg-surface p-4">
          <p className="type-title tabular-nums">{t('dish.left', { left: fmt.number(dish.left, { maxDigits: 1 }), servings: fmt.number(dish.servings, { maxDigits: 2 }) })}</p>
          <Button
            variant="secondary"
            onClick={async () => {
              await cookAgain(store, dish.id)
              setRecooked(true)
            }}
          >
            {t('dish.again')}
          </Button>
          {recooked ? (
            <p role="status" className="type-caption text-muted-foreground">
              {t('dish.againDone')}
            </p>
          ) : null}
        </section>
      ) : null}

      <Field label={t('dish.name')}>
        {(props) => <input {...props} type="text" maxLength={200} autoComplete="off" placeholder={t('dish.namePlaceholder')} value={draft.name} onChange={(event) => set({ name: event.currentTarget.value })} className={inputClass} />}
      </Field>

      <section aria-labelledby="dish-items" className="flex flex-col gap-2">
        <h2 id="dish-items" className={heading}>
          {t('dish.ingredients')}
        </h2>
        {draft.items.length === 0 ? <p className="type-caption text-muted-foreground">{t('dish.noIngredients')}</p> : null}
        <ul className="flex flex-col">
          {draft.items.map((item) => {
            const name = foodName(t, item)
            const grams = parseGrams(item.grams)
            return (
              <li key={item.key} className="flex items-center gap-2 border-t border-border py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-body-strong wrap-break-word">{name}</span>
                  {grams !== null ? <span className="text-[13px] text-muted-foreground tabular-nums">{fmt.unit(Math.round(macrosFor(item.per100, grams).kcal), 'kcal')}</span> : null}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={t('dish.grams', { food: name })}
                  aria-invalid={tried && grams === null ? true : undefined}
                  value={item.grams}
                  onChange={(event) => setItem(item.key, event.currentTarget.value)}
                  className={`${inputClass} !w-24 shrink-0 text-right tabular-nums`}
                />
                <span aria-hidden className="text-sm text-muted-foreground">
                  g
                </span>
                <Button variant="ghost" size="icon" className="shrink-0" aria-label={t('dish.remove', { food: name })} onClick={() => change((current) => ({ ...current, items: current.items.filter((entry) => entry.key !== item.key) }))}>
                  <Icon name="mbyll-vrull" size={18} />
                </Button>
              </li>
            )
          })}
        </ul>
        <div role="group" aria-label={t('dish.add')} className="grid grid-cols-3 gap-2">
          {(
            [
              ['perberes', 'kerko', t('dish.addSearch')],
              ['barkodi', 'barkodi-vija', t('dish.addBarcode')],
              ['teksti', 'laps', t('dish.addText')],
            ] as const
          ).map(([key, icon, label]) => (
            <button key={key} type="button" onClick={() => open(key)} className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface px-1 text-[13px] leading-none font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
              <Icon name={icon} size={22} className="text-muted-foreground" />
              {label}
            </button>
          ))}
        </div>
        {note ? (
          <p role="status" className="type-caption text-muted-foreground">
            {note}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="dish-cooking" className="flex flex-col gap-3">
        <h2 id="dish-cooking" className={heading}>
          {t('dish.cooking')}
        </h2>
        <p className="type-body text-muted-foreground">{t('dish.why')}</p>
        {(
          [
            ['cooked', t('dish.cooked'), undefined],
            ['pot', t('dish.pot'), t('dish.potHint')],
            ['servings', t('dish.servings'), undefined],
          ] as const
        ).map(([key, label, hint]) => (
          <Field key={key} label={label} hint={hint}>
            {(props) => <input {...props} type="text" inputMode="decimal" autoComplete="off" value={draft[key]} onChange={(event) => set({ [key]: event.currentTarget.value })} className={`${inputClass} tabular-nums`} />}
          </Field>
        ))}
      </section>

      {values ? (
        <section aria-labelledby="dish-values" className="flex flex-col gap-2">
          <h2 id="dish-values" className={heading}>
            {t('dish.values')}
          </h2>
          <table className="w-full tabular-nums">
            <thead>
              <tr className="text-right text-[13px] text-muted-foreground">
                <td />
                <th scope="col" className="pb-1 pl-3 font-semibold">
                  {t('dish.per100')}
                </th>
                {values.portionG !== null ? (
                  <th scope="col" className="pb-1 pl-3 font-semibold">
                    {t('dish.perPortion', { grams: gramsText(i18n, Math.round(values.portionG)) })}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['kcal', t('dish.kcal'), 0],
                  ['proteinG', t('dish.protein'), 1],
                  ['carbsG', t('dish.carbs'), 1],
                  ['fatG', t('dish.fat'), 1],
                ] as const
              ).map(([key, label, digits]) => (
                <tr key={key} className="border-t border-border">
                  <th scope="row" className="py-2 text-left font-normal">
                    {label}
                  </th>
                  {macros.map((entry, index) => (
                    <td key={index} className="py-2 pl-3 text-right font-semibold">
                      {fmt.number(entry[key], { maxDigits: digits })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {values.weighed ? null : <p className="type-caption text-muted-foreground">{t('dish.unweighed', { grams: gramsText(i18n, Math.round(values.totalG)) })}</p>}
        </section>
      ) : null}

      {tried && problem ? (
        <p role="alert" className="type-caption text-danger">
          {t(`dish.error.${problem}`)}
        </p>
      ) : null}
      {missing ? (
        <p role="alert" className="type-caption text-danger">
          {t('dish.error.missing', { names: missing })}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 pb-2">
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void save()}>
          {t('dish.save')}
        </Button>
        {stored ? (
          <Button
            variant="ghost"
            onClick={() => {
              saveDraft(dishId, null)
              setStored(null)
              setTried(false)
              setNote(null)
            }}
          >
            {t(dish ? 'dish.discardEdit' : 'dish.discardNew')}
          </Button>
        ) : null}
        {dish ? (
          <Button
            variant="ghost"
            onClick={async () => {
              const undo = await removeDish(store, dish.id)
              saveDraft(dishId, null)
              onRemoved(undo)
            }}
          >
            <Icon name="mbyll-vrull" size={18} />
            {t('dish.delete')}
          </Button>
        ) : null}
      </div>

      {sheet === 'perberes' ? (
        <IngredientSearchSheet
          exclude={dish?.id}
          onPick={(picked) => void add(picked)}
          onNewFood={(name) => {
            setNewName(name)
            swap('i-ri')
          }}
          onClose={close}
        />
      ) : null}
      {sheet === 'teksti' ? <IngredientTextSheet exclude={dish?.id} onPick={(picked, message) => void add(picked, message)} onClose={close} /> : null}
      {sheet === 'barkodi' ? (
        <BarcodeSheet
          onClose={close}
          onFound={(foodId) => void add([{ foodId, grams: null }])}
          onMissing={() => {
            setNewName('')
            swap('i-ri')
          }}
        />
      ) : null}
      {sheet === 'i-ri' ? <CustomFoodSheet initialName={newName} onClose={close} onCreated={(foodId) => void add([{ foodId, grams: null }])} /> : null}
    </>
  )
}
