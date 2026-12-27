import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { programFileName } from '@/files/program-file'
import { currentI18n } from '@/i18n'
import { APP_NAME } from '@/lib/app-name'
import { weightUnit } from '@/lib/weight-unit'
import { currentUserId, db, store } from './app-data'
import { buildExport, exportFileName } from './export'
import { csvFiles } from './export-csv'
import { buildProgramFile } from './program-file'

/**
 * Ia jep përdoruesit skedarët: në Android me menynë e ndarjes (Drive, Skedarët, email), në shfletues si shkarkime.
 * Kthen false kur përdoruesi e mbyll menynë pa zgjedhur.
 */
export async function shareFiles(files: { name: string; data: string }[], type: string, dialogTitle: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    for (const file of files) {
      const url = URL.createObjectURL(new Blob([file.data], { type }))
      const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
      link.click()
      URL.revokeObjectURL(url)
    }
    return true
  }

  const uris: string[] = []
  for (const file of files) uris.push((await Filesystem.writeFile({ path: file.name, data: file.data, directory: Directory.Cache, encoding: Encoding.UTF8 })).uri)
  try {
    await Share.share({ title: APP_NAME, files: uris, dialogTitle })
    return true
  } catch (error) {
    // Mbyllja e menysë pa zgjedhur nuk është gabim.
    if (error instanceof Error && /cancel/i.test(error.message)) return false
    throw error
  }
}

/** Përgatit kopjen JSON me gjithë të dhënat (SPEC §8) dhe ia jep përdoruesit. */
export async function shareExport(): Promise<boolean> {
  const file = await buildExport(db, { version: __APP_VERSION__, userId: currentUserId() })
  return shareFiles([{ name: exportFileName(new Date()), data: JSON.stringify(file, null, 2) }], 'application/json', currentI18n().t('settings.export'))
}

/** Tre skedarët CSV (V236a). */
export async function shareCsv(): Promise<boolean> {
  const i18n = currentI18n()
  return shareFiles(await csvFiles(store, i18n, weightUnit.get()), 'text/csv', i18n.t('files.csv.row'))
}

/** "Ndaj programin" (V236c): `<emri>.vrull.json`, pa të dhënat e përdoruesit. */
export async function shareProgramFile(programId: string): Promise<boolean> {
  const file = await buildProgramFile(store, programId)
  if (!file) throw new Error('programi mungon')
  return shareFiles([{ name: programFileName(file.name), data: JSON.stringify(file) }], 'application/json', currentI18n().t('files.program.share'))
}
