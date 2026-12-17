import { useEffect, useState } from 'react'

/** Ora e tanishme në milisekonda, e rifreskuar çdo `every` ms (rripi i seancës: minutat që nga nisja). */
export function useNow(every: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), every)
    return () => window.clearInterval(id)
  }, [every])
  return now
}
