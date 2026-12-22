// Vlerat e ndryshuara, por ende të paruajtura, të një seti (V176a). Prekja e një njoftimi (uji, vakti) ose një tab tjetër e
// mbyll ekranin e seancës; kur përdoruesi kthehet, pesha dhe përsëritjet janë ato që shkroi, jo propozimi. Vetëm në
// kujtesë: një app i rinisur niset nga propozimi.

export interface SetDraft {
  weightKg: number
  reps: number
  seconds: number
  rir: number | null
}

const drafts = new Map<string, SetDraft>()

export const setDrafts = {
  read: (key: string): SetDraft | undefined => drafts.get(key),
  write: (key: string, values: SetDraft) => void drafts.set(key, values),
  clear: (key: string) => void drafts.delete(key),
}
