import { useEffect, useState } from 'react'
import { db } from '@/data/app-data'

// Fotoja e një pjate (V136) nga Dexie `_catalog_photos`: blob-i bëhet adresë e përkohshme për `<img>`; pa foto null.
export function useFoodPhotoUrl(path: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) return
    let cancelled = false
    let made: string | null = null
    void db._catalog_photos
      .get(path)
      .then((photo) => {
        if (cancelled || !photo) return
        made = URL.createObjectURL(photo.blob)
        setUrl(made)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
      setUrl(null)
    }
  }, [path])
  return path ? url : null
}
