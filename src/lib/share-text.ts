import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'

// Ndan një tekst të thjeshtë: në telefon me menynë e ndarjes, në shfletues me `navigator.share` ose, pa të, e kopjon.
// Kthen 'shared', 'copied' ose 'cancelled' (përdoruesi e mbylli menynë pa zgjedhur).

export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text, dialogTitle: title })
      return 'shared'
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text })
      return 'shared'
    }
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch (error) {
    if (error instanceof Error && (error.name === 'AbortError' || /cancel/i.test(error.message))) return 'cancelled'
    throw error
  }
}
