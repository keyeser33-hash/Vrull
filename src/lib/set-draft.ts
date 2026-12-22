// Vlerat e ndryshuara, por ende të paruajtura, të një seti (V176a). Prekja e një njoftimi (uji, vakti) ose një tab tjetër e
// mbyll ekranin e seancës; kur përdoruesi kthehet, pesha dhe përsëritjet janë ato që shkroi, jo propozimi. Vetëm në
// kujtesë: një app i rinisur niset nga propozimi.

export interface SetDraft {
  weightKg: number
  reps: number
  seconds: number
  rir: number | null
}

/** Drafti me propozimin nga i cili u nis: kur propozimi ndryshon (ushtrim tjetër, "Zhbëj", seancë më e lehtë), drafti s'vlen. */
interface Entry {
  from: SetDraft
  values: SetDraft
}

const same = (a: SetDraft, b: SetDraft) => a.weightKg === b.weightKg && a.reps === b.reps && a.seconds === b.seconds && a.rir === b.rir
const drafts = new Map<string, Entry>()

export const setDrafts = {
  read(key: string, from: SetDraft): SetDraft | undefined {
    const entry = drafts.get(key)
    return entry && same(entry.from, from) ? entry.values : undefined
  },
  /** Vlerat e barabarta me propozimin nuk janë draft: çelësi pastrohet. */
  write(key: string, from: SetDraft, values: SetDraft) {
    if (same(from, values)) drafts.delete(key)
    else drafts.set(key, { from, values })
  },
  clear: (key: string) => void drafts.delete(key),
}
