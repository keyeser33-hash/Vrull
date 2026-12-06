import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { healthPlugin } from '@/health/native'

// Arsyeja e lejeve të Health Connect (V125, SPEC §0.3n): lidhja e privatësisë te dialogu i lejeve, ose "Përdorimi i
// lejeve" në Android 14+, hap MainActivity me aktivitetin e arsyes; plugin-i e jep si ngjarjen 'rationale' (e ruajtur
// deri sa JS-i të dëgjojë, edhe kur app-i niset prej saj), dhe app-i hap Cilësimet › Privatësia. Vetëm në telefon.

export const RATIONALE_ROUTE = '/cilesimet/privatesia'

export function useHealthRationale(ready: boolean) {
  const navigate = useNavigate()
  useEffect(() => {
    const plugin = healthPlugin()
    if (!ready || !plugin) return
    const handle = plugin.addListener('rationale', () => void navigate(RATIONALE_ROUTE))
    return () => void handle.then((value) => value.remove()).catch(() => undefined)
  }, [ready, navigate])
}
