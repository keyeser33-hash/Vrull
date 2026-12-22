import { useEffect, useState } from 'react'
import { photos } from '@/data/app-data'
import type { PhotoRef } from '@/data/photos'

/**
 * Adresa e skedarit të një fotoje progresi, nga telefoni (Fotot, Krahaso, hija e kamerës): `undefined` gjatë leximit ose
 * pa foto, `null` kur skedari ende s'ka ardhur nga telefoni tjetër. Adresa lirohet kur ndërrohet fotoja ose mbyllet ekrani.
 */
export function usePhotoUrl(photo: PhotoRef | null | undefined): string | null | undefined {
  const [state, setState] = useState<{ id: string; url: string | null } | null>(null)
  useEffect(() => {
    if (!photo) return
    let cancelled = false
    let created: string | null = null
    void photos.data(photo).then((data) => {
      if (cancelled) return
      created = data ? URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })) : null
      setState({ id: photo.id, url: created })
    })
    return () => {
      cancelled = true
      if (created) URL.revokeObjectURL(created)
    }
  }, [photo])
  return photo && state?.id === photo.id ? state.url : undefined
}
