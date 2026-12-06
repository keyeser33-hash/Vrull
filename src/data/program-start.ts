import { templateById, templateSummary, type TemplateId } from '@/program/templates'
import { createFromTemplate, type TemplateNames } from './program-editor'
import { readProfile, updateProfile } from './profile'
import { fitDays } from '@/program/recommend'
import type { LocalStore } from './store'
import { switchProgram } from './training'

// Nisja e një shablloni si programi aktiv (V102 hapi 7 "Fillo programin", V103 "Fillo këtë program"):
// kopja e shabllonit del nga drafti, bëhet aktive me treguesin te java 1, dhe ditët e stërvitjes bëhen
// sa ditët e programit. Programi i mëparshëm mban treguesin e vet (rinis nga Programet); seancat,
// rekordet dhe e1RM-ja janë të ushtrimeve, ndaj mbeten.

/** Ditët e stërvitjes që do të ketë përdoruesi me këtë shabllon (ato të tanishmet kur numri përputhet). */
export function daysForTemplate(templateId: TemplateId, current: readonly number[]): number[] {
  return fitDays(current, templateSummary(templateById(templateId)).days)
}

/**
 * Krijon kopjen dhe e bën aktive. `trainingDays`: ditët që zgjodhi përdoruesi ("Ndrysho ditët");
 * pa to, ato të tanishmet të përshtatura me numrin e ditëve të programit.
 */
export async function startTemplate(store: LocalStore, templateId: TemplateId, names: TemplateNames, trainingDays?: number[]): Promise<string> {
  const programId = await createFromTemplate(store, templateId, names)
  await store.put('programs', { id: programId, draft: false })
  await switchProgram(store, programId)
  const current = (await readProfile(store)).trainingDays
  const days = trainingDays ?? daysForTemplate(templateId, current)
  if (days.join() !== [...current].sort((a, b) => a - b).join()) await updateProfile(store, { trainingDays: days }, () => store.now())
  return programId
}
