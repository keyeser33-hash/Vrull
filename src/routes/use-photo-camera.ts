import { useEffect, useRef, useState } from 'react'
import { type CameraErrorReason, cameraErrorReason, type Facing, openPhotoCamera, type PhotoCamera, stopStream } from '@/lib/form-camera'
import { usePageVisible } from '@/lib/use-page-visible'

// Kamera e hapur sa kohë shihet ekrani i fotove (V192): hapet me ekranin, ndërrohet, provohet përsëri, fiket kur app-i del
// në sfond dhe rihapet kur kthehet.

export interface LivePhotoCamera {
  camera: PhotoCamera | null
  problem: CameraErrorReason | null
  /** Kuadri i parë erdhi: para tij një foto do të dilte e zezë. */
  ready: boolean
  onFrame: () => void
  /** U kërkua e përparmja dhe telefoni dha të pasmen. */
  noFront: boolean
  switchFacing: () => void
  retry: () => void
  /** Galeria që hapim vetë e çon app-in në sfond, por nuk është dalje e përdoruesit: thuhet kur hapet dhe kur mbaron. */
  onGallery: (open: boolean) => void
}

/** `onHide` thirret në çastin kur app-i del në sfond. */
export function usePhotoCamera(onHide: () => void): LivePhotoCamera {
  const [facing, setFacing] = useState<Facing>('environment')
  const [attempt, setAttempt] = useState(0)
  const [denied, setDenied] = useState(false)
  const [opened, setOpened] = useState<{ key: string; camera: PhotoCamera | null; problem: CameraErrorReason | null } | null>(null)
  const [frameKey, setFrameKey] = useState<string | null>(null)
  // Kërkesat që presin përgjigje: dritarja e lejes e çon app-in në sfond ndërsa njëra prej tyre është e hapur.
  const asking = useRef(0)
  const picking = useRef(false)

  // Pas një refuzimi leja provohet përsëri vetëm kur përdoruesi del vërtet (p.sh. te cilësimet) dhe kthehet, ose me
  // "Provo përsëri". Dritarja e lejes nuk numërohet: Android-i e hap dhe e mbyll vetë kur leja është refuzuar
  // përgjithmonë, dhe çdo kthim prej saj do të niste një kërkesë të re, pa fund.
  const page = usePageVisible(() => {
    onHide()
    if (asking.current === 0 && !picking.current) setDenied(false)
    picking.current = false
  })

  const opening = `${facing}:${attempt}:${page.epoch}`
  const current = page.visible && !denied && opened?.key === opening ? opened : null
  const camera = current?.camera ?? null

  useEffect(() => {
    if (!page.visible || denied) return
    let cancelled = false
    let live: PhotoCamera | null = null
    asking.current += 1
    openPhotoCamera(facing)
      .then(
        (next) => {
          if (cancelled) return stopStream(next.stream)
          live = next
          setOpened({ key: opening, camera: next, problem: null })
        },
        (error: unknown) => {
          const problem = cameraErrorReason(error)
          if (problem === 'denied') setDenied(true)
          else if (!cancelled) setOpened({ key: opening, camera: null, problem })
        },
      )
      .finally(() => {
        asking.current -= 1
      })
    return () => {
      cancelled = true
      if (live) stopStream(live.stream)
    }
  }, [facing, page.visible, opening, denied])

  return {
    camera,
    problem: denied ? 'denied' : (current?.problem ?? null),
    ready: camera !== null && frameKey === opening,
    onFrame: () => setFrameKey(opening),
    noFront: facing === 'user' && camera?.facing === 'environment',
    switchFacing: () => setFacing((side) => (side === 'environment' ? 'user' : 'environment')),
    retry: () => {
      setDenied(false)
      setAttempt((count) => count + 1)
    },
    onGallery: (open) => {
      picking.current = open
    },
  }
}
