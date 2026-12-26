import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FoodToastBar } from '@/components/food/food-toast'
import { useFoodToast } from '@/components/food/use-food-toast'
import { Icon } from '@/components/ui/icons'
import { type Boxed, boxedText, undoBox } from '@/data/ai-box'
import { aiMonth } from '@/data/ai-usage'
import { store, useLocalQuery } from '@/data/app-data'
import { useI18n } from '@/i18n/use-i18n'
import { boxText } from '@/lib/box-text'
import { pageFoot } from '@/lib/page-foot'

// Kutia e AI-së te Sot (V40; bordi V22-Sot-Kutia): poshtë, mbi tab-bar-in, gjithmonë gati. Një prekje
// hap ekranin e kutisë (`/kutia`); teksti që pret dërgimin del këtu, që të mos harrohet.
export function AiBoxDock() {
  const { t, fmt } = useI18n()
  const saved = boxText.get().trim()
  // Kutia e hapur nga Sot kthehet këtu me `location.state.boxed`: njoftimi me "Zhbëj" mbi kutinë (V201).
  const { toast, show, clear } = useFoodToast()
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const boxed = (location.state as { boxed?: Boxed } | null)?.boxed
    if (!boxed) return
    show(boxedText(t, boxed), () => undoBox(store, boxed.written))
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate, show, t])
  // Kur kufiri i muajit arrihet (V42), kutia e thotë që në Sot; regjistrimi me dorë mbetet.
  const month = useLocalQuery(() => aiMonth(store), [])
  const hint = month?.reached ? t('box.dock.reached', { date: fmt.date(month.resetsOn, { weekday: false }) }) : saved ? t('box.dock.saved') : t('box.dock.hint')
  return (
    <div ref={pageFoot} className="fixed inset-x-0 bottom-[calc(var(--spacing-tab-bar)+var(--session-strip,0px)+var(--safe-bottom))] z-20 border-t border-border bg-background px-4 pt-2.5 pb-2.5">
      {toast ? (
        <div className="mb-2">
          <FoodToastBar toast={toast} onClear={clear} />
        </div>
      ) : null}
      <Link
        to="/kutia"
        state={{ from: '/' }}
        aria-label={saved ? `${t('box.dock.label')}: ${t('box.dock.saved')}` : t('box.dock.label')}
        className="mx-auto flex min-h-[52px] w-full max-w-[448px] items-center gap-3 rounded-lg border border-subtle bg-surface px-3.5 text-left"
      >
        <Icon name="shkendija" size={18} className="shrink-0 text-data" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={saved ? 'truncate type-body-l text-foreground' : 'truncate type-body-l text-muted-foreground'}>{saved || t('box.dock.placeholder')}</span>
          <span className="type-caption text-muted-foreground">{hint}</span>
        </span>
        <Icon name="dergo" size={20} className="shrink-0 text-muted-foreground" />
      </Link>
    </div>
  )
}
