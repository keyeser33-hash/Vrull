import { createContext, type DependencyList, type ReactNode, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { useLocalQuery } from '@/data/app-data'

// Pjesët e një faqeje shfaqen bashkë, në vendin e tyre përfundimtar (V200): çdo pjesë thotë kur leximet e saj kanë
// mbaruar, dhe deri atëherë del një skelet i vetëm. Pjesët rrinë të montuara (leximet punojnë), por të padukshme dhe
// pa lartësi. Një lexim që dështon numërohet si i mbaruar: pjesa e vet mungon dhe të tjerat dalin.

/** Rojë për një lexim që as mbaron, as dështon (p.sh. një plugin i telefonit): faqja hapet gjithsesi. */
export const GATE_LIMIT_MS = 2000

interface Gate {
  wait(part: string): void
  done(part: string): void
}

const GateContext = createContext<Gate | null>(null)

/** Lartësia e fundit e çdo faqeje: skeleti e mban, që butoni mbrapa ta gjejë vendin ku ishte lëvizur faqja. */
const heights = new Map<string, number>()

/** Skeleti i faqes me lartësinë që kishte ajo; edhe para se faqja të dijë çfarë të montojë brenda `PageGate`. */
export function GateSkeleton({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  // `data-gate-waiting`: rikthimi i vendit (use-page-scroll.ts) pret sa skeleti të ikë.
  return (
    <div data-gate-waiting style={{ minHeight: heights.get(pathname) }}>
      {children}
    </div>
  )
}

export function PageGate({ skeleton, className, children }: { skeleton: ReactNode; className?: string; children: ReactNode }) {
  const pending = useState(() => new Set<string>())[0]
  const [, setChecked] = useState(0)
  const [ready, setReady] = useState(false)
  const { pathname } = useLocation()
  const page = useRef<HTMLDivElement>(null)
  const gate = useState<Gate>(() => ({
    wait: (part) => void pending.add(part),
    done: (part) => {
      if (pending.delete(part)) setChecked((count) => count + 1)
    },
  }))[0]
  // Pas efekteve të fëmijëve (regjistrimi), para vizatimit.
  useLayoutEffect(() => {
    if (!ready && pending.size === 0) setReady(true)
  })
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), GATE_LIMIT_MS)
    return () => clearTimeout(timer)
  }, [])
  // Matet kur faqja ikën, sa është ende në ekran.
  useLayoutEffect(() => {
    const node = page.current
    if (!ready || !node) return
    return () => void heights.set(pathname, node.offsetHeight)
  }, [pathname, ready])
  return (
    <GateContext.Provider value={gate}>
      {ready ? null : <GateSkeleton>{skeleton}</GateSkeleton>}
      {/* Jo `display: none`: gjerësia mbetet, që grafikët të maten drejt. */}
      <div ref={page} className={className} style={ready ? undefined : { visibility: 'hidden', height: 0, overflow: 'hidden' }}>
        {children}
      </div>
    </GateContext.Provider>
  )
}

/** Një pjesë që pret diçka tjetër nga `useGatedQuery`; pa `PageGate` nuk bën gjë. */
export function useGatePart(settled: boolean) {
  const gate = useContext(GateContext)
  const part = useId()
  useLayoutEffect(() => {
    if (!gate || settled) return
    gate.wait(part)
    return () => gate.done(part)
  }, [gate, part, settled])
}

/** `useLocalQuery` që thotë edhe a ka mbaruar leximi i parë, me sukses ose me dështim. */
export function useSettledQuery<T>(query: () => Promise<T>, deps: DependencyList): { value: T | undefined; settled: boolean } {
  const [failed, setFailed] = useState(false)
  const result = useLocalQuery(
    () =>
      query().then(
        (value) => ({ value }),
        (error: unknown) => {
          setFailed(true)
          throw error
        },
      ),
    deps,
  )
  return { value: result?.value, settled: result !== undefined || failed }
}

/** `useLocalQuery` për një pjesë të `PageGate`; jashtë saj sillet njësoj. */
export function useGatedQuery<T>(query: () => Promise<T>, deps: DependencyList): T | undefined {
  const { value, settled } = useSettledQuery(query, deps)
  useGatePart(settled)
  return value
}
