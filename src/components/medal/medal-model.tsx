import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { isTiredDay } from '@/lib/day-mode'
import { type MedalFaceMark, medalFace } from './medal-face'

// Medalja 3D (V232c): një monedhë me gjeometri nga kodi, e fituara me prush (rërë në ditë të lodhur),
// e pafituara gri mat. Kthehet një herë kur hapet dhe rrotullohet me gisht. Vizaton vetëm kur ndryshon
// diçka dhe lirohet kur mbyllet. Ngarkohet me React.lazy; deri atëherë dhe pa WebGL rri `fallback`.

const SIZE = 132
const SPIN_MS = 900
const RADIANS_PER_PIXEL = 0.025

export default function MedalModel({ face, earned, fallback }: { face: MedalFaceMark; earned: boolean; fallback: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const faceKey = JSON.stringify(face)

  useEffect(() => {
    const element = host.current
    if (!element) return
    let disposed = false
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch {
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(SIZE, SIZE)
    renderer.setClearColor(0, 0)
    const canvas = renderer.domElement
    canvas.style.display = 'block'
    canvas.style.touchAction = 'pan-y'

    const style = getComputedStyle(element)
    const token = (name: string) => style.getPropertyValue(name).trim()
    const coin = token(earned ? '--ember' : '--subtle')
    const ink = token(earned ? '--on-ember' : '--muted-foreground')

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
    camera.position.set(0, 0, 4.1)
    const light = new THREE.Color(token('--model-light') || 'white')
    scene.add(new THREE.HemisphereLight(light, new THREE.Color(token('--surface') || 'black'), 1.5))
    const key = new THREE.DirectionalLight(light, 1.6)
    key.position.set(-1.6, 2, 2.6)
    scene.add(key)
    const medal = new THREE.Group()
    scene.add(medal)

    const disposables: { dispose(): void }[] = []
    const keep = <T extends { dispose(): void }>(value: T) => (disposables.push(value), value)
    const finish = earned ? { roughness: 0.42, metalness: 0.3 } : { roughness: 0.95, metalness: 0 }
    // Pak dritë e vetë monedhës, që prushi i fituar të mos dalë i errët në anën pa dritë.
    const glow = earned ? 0.3 : 0
    const plain = keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(coin), emissive: new THREE.Color(coin), emissiveIntensity: glow, ...finish }))
    const edge = keep(new THREE.CylinderGeometry(1, 1, 0.18, 72, 1, true))
    const body = new THREE.Mesh(edge, plain)
    body.rotation.x = Math.PI / 2
    medal.add(body)
    const rim = keep(new THREE.TorusGeometry(0.93, 0.07, 16, 72))
    const disc = keep(new THREE.CircleGeometry(0.93, 72))

    let frame = 0
    let angle = 0
    const spin = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !isTiredDay()
    let spinStart: number | null = null
    let spinning = spin
    const draw = (now: number) => {
      frame = 0
      if (spinning) {
        spinStart ??= now
        const t = Math.min(1, (now - spinStart) / SPIN_MS)
        angle = Math.PI * 2 * (1 - (1 - t) ** 3)
        spinning = t < 1
      }
      medal.rotation.y = angle
      element.dataset.rotation = angle.toFixed(3)
      renderer.render(scene, camera)
      if (spinning) frame = requestAnimationFrame(draw)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }

    let drag: { id: number; x: number; from: number } | null = null
    const onDown = (event: PointerEvent) => {
      spinning = false
      drag = { id: event.pointerId, x: event.clientX, from: angle }
      canvas.setPointerCapture?.(event.pointerId)
    }
    const onMove = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return
      angle = drag.from + (event.clientX - drag.x) * RADIANS_PER_PIXEL
      schedule()
    }
    const onUp = () => {
      drag = null
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)

    Promise.all([medalFace(JSON.parse(faceKey) as MedalFaceMark, coin, ink), medalFace({ mark: true }, coin, ink)])
      .then((faces) => {
        if (disposed) return
        faces.forEach((textures, side) => {
          const map = keep(new THREE.CanvasTexture(textures.color))
          map.colorSpace = THREE.SRGBColorSpace
          const bumpMap = keep(new THREE.CanvasTexture(textures.bump))
          const material = keep(new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 6, emissive: 'white', emissiveMap: map, emissiveIntensity: glow, ...finish }))
          const front = new THREE.Mesh(disc, material)
          const ring = new THREE.Mesh(rim, plain)
          const group = new THREE.Group()
          front.position.z = 0.09
          ring.position.z = 0.08
          group.add(front, ring)
          group.rotation.y = side * Math.PI
          medal.add(group)
        })
        element.appendChild(canvas)
        setReady(true)
        schedule()
      })
      .catch(() => undefined)

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      for (const item of disposables) item.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
      setReady(false)
    }
  }, [faceKey, earned])

  return (
    <div aria-hidden className="relative flex min-h-[132px] min-w-[132px] items-center justify-center">
      {ready ? null : fallback}
      <div ref={host} data-medal={ready ? 'ready' : undefined} className={ready ? 'size-[132px]' : 'absolute size-0'} />
    </div>
  )
}
