import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

// Fjala e "Kërko te historiku" (V263b) te adresa (`?kerko=`).

const QUERY_PARAM = 'kerko'
/** Sa përfundime tregohen; një fjalë e re e kthen te faqja e parë. */
export const LIMIT_PARAM = 'gjetur'

/**
 * Teksti i fushës rri te komponenti dhe shkruhet te adresa: po ta lexonte fusha nga adresa, kursori do të kërcente. Një
 * ndryshim i adresës nga jashtë (skeda "Historiku") e zëvendëson; vlerat tona që vijnë me vonesë jo.
 */
export function useHistoryQuery() {
  const [params, setParams] = useSearchParams()
  const url = params.get(QUERY_PARAM) ?? ''
  const [text, setText] = useState(url)
  const latest = useRef(url)
  const pending = useRef(new Set<string>())
  useEffect(() => {
    if (url === latest.current) pending.current.clear()
    else if (!pending.current.delete(url)) {
      latest.current = url
      pending.current.clear()
      setText(url)
    }
  }, [url])
  const set = (value: string) => {
    pending.current.add(latest.current)
    latest.current = value
    setText(value)
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(QUERY_PARAM, value)
        else next.delete(QUERY_PARAM)
        next.delete(LIMIT_PARAM)
        return next
      },
      { replace: true },
    )
  }
  return [text, set] as const
}
