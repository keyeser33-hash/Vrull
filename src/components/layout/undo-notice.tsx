import { useEffect, useSyncExternalStore } from 'react'
import { FoodToastBar } from '@/components/food/food-toast'
import { UNDO_MS } from '@/components/food/use-food-toast'
import { cn } from '@/lib/cn'
import { undoNotice } from '@/lib/undo-notice'

/** Njoftimi me "Zhbëj" mbi tab-bar-in (ose në fund të ekranit) dhe mbi rripin e faqes (`lib/page-foot.ts`), për aq sekonda sa te Ushqimi. */
export function UndoNotice({ tabBar }: { tabBar?: boolean }) {
  const notice = useSyncExternalStore(undoNotice.subscribe, undoNotice.current)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => {
      if (undoNotice.current()?.id === notice.id) undoNotice.clear()
    }, UNDO_MS)
    return () => clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  return (
    <div
      className={cn(
        'fixed inset-x-0 z-30 px-4',
        tabBar
          ? 'bottom-[calc(var(--spacing-tab-bar)+var(--session-strip)+var(--safe-bottom)+var(--page-foot,0px)+12px)]'
          : 'bottom-[calc(var(--safe-bottom)+var(--page-foot,0px)+12px)]',
      )}
    >
      <FoodToastBar toast={notice} onClear={undoNotice.clear} />
    </div>
  )
}
