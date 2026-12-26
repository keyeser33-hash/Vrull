import { useId, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

/**
 * Një fletë që mbahet te adresa (`?emri=vlera`), që butoni mbrapa i Android-it të mbyllë vetëm atë. Jep vlerën e hapur
 * nga ky komponent (`null` kur është mbyllur), hapjen dhe mbylljen. Parametrat e tjerë dhe `location.state` mbeten.
 * Dy komponentë me të njëjtin emër (dy "?" te seanca) nuk hapen bashkë: gjendja mban se kush e hapi.
 */
export function useSheetParam(name: string) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const owner = useId()
  const mark = `sheet:${name}`
  const value = (location.state as Record<string, unknown> | null)?.[mark] === owner ? params.get(name) : null
  // Për veprimet që mbarojnë më vonë: ndërkohë njeriu mund ta ketë mbyllur fletën me "mbrapa".
  const open = useRef(false)
  useLayoutEffect(() => {
    open.current = value !== null
    return () => {
      open.current = false
    }
  }, [value])
  const show = (next = '1') =>
    setParams(
      (current) => {
        const query = new URLSearchParams(current)
        query.set(name, next)
        return query
      },
      { state: { ...(location.state as object | null), [mark]: owner } },
    )
  /**
   * Mbyll fletën; `below` mbyll edhe aq hyrje poshtë saj (fleta mbi të cilën u hap). Mbaron kur shfletuesi është
   * kthyer, që pas saj të mund të vijë një `replace`.
   */
  const close = (below = 0) => {
    const steps = below + (open.current ? 1 : 0)
    open.current = false
    if (steps > 0) return navigate(-steps)
  }
  return [value, show, close] as const
}
