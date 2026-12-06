import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { APP_NAME } from '@/lib/app-name'

// "Ndaj si PDF" i raportit mujor (V120), si kopja e të dhënave (`data/share-export.ts`): në Android PDF-ja shkruhet
// te cache dhe hapet menyja e ndarjes (Drive, email, WhatsApp); në shfletues shkarkohet.

export type ShareResult = 'shared' | 'downloaded' | 'cancelled'

/** "vrull-raporti-2026-11.pdf". */
export const reportFileName = (month: string) => `vrull-raporti-${month}.pdf`

function base64(bytes: Uint8Array): string {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(binary)
}

/** Ndan PDF-në; `cancelled` kur përdoruesi e mbyll menynë pa zgjedhur. */
export async function sharePdf(bytes: Uint8Array, name: string, title: string): Promise<ShareResult> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: name })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'downloaded'
  }
  const { uri } = await Filesystem.writeFile({ path: name, data: base64(bytes), directory: Directory.Cache })
  try {
    await Share.share({ title: APP_NAME, files: [uri], dialogTitle: title })
    return 'shared'
  } catch (error) {
    // Mbyllja e menysë pa zgjedhur nuk është gabim.
    if (error instanceof Error && /cancel/i.test(error.message)) return 'cancelled'
    throw error
  }
}
