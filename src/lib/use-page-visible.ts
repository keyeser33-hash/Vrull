import { useEffect, useRef, useState } from 'react'
import { onAppVisibility } from './app-visibility'

/**
 * A është faqja në plan të parë (kamera fiket kur app-i del në sfond), dhe `epoch`, që rritet me çdo
 * ndërrim: një kamerë e hapur para tij nuk vlen më. `onHide` thirret në vetë ngjarjen, para çdo
 * rivizatimi, që një regjistrim ose një numërim të ndalet ndërsa kamera është ende e hapur. Sinjali vjen nga
 * `onAppVisibility` (edhe pause/resume i Capacitor-it: WebView-ja nuk e jep gjithmonë visibilitychange).
 */
export function usePageVisible(onHide: () => void) {
  const [page, setPage] = useState(() => ({ visible: document.visibilityState !== 'hidden', epoch: 0 }))
  const hide = useRef(onHide)
  useEffect(() => {
    hide.current = onHide
  })
  useEffect(
    () =>
      onAppVisibility((visible) => {
        if (!visible) hide.current()
        setPage((current) => ({ visible, epoch: current.epoch + 1 }))
      }),
    [],
  )
  return page
}
