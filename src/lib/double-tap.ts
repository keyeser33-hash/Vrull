// Roja e prekjes së dyfishtë (Vala 24). E dyta e një prekjeje të dyfishtë bie shpesh mbi diçka tjetër që sapo
// zuri të njëjtin vend (butoni i ri, fleta e konfirmimit, tab-i poshtë). Një dëgjues te `document`, para atyre
// të React-it te rrënja, e ndal klikimin që vjen brenda 350 ms e deri 24 px larg, mbi një element tjetër ose mbi
// të njëjtin me emër tjetër. E njëjta gjë me të njëjtin emër kalon: hapësit −/+.
// Kur emri ose elementi ndryshon nga vetë prekja dhe butoni preket me radhë me qëllim ("+250" me totalin,
// shigjetat e muajit, "+" që bëhet − N +), butoni mban `data-repeat="<veprimi>"`: dy prekje me të njëjtën vlerë
// kalojnë. Anasjelltas, një buton që pas prekjes vepron mbi diçka tjetër me të njëjtin emër ("Si në plan" i vaktit
// të radhës) merr `key` sipas asaj gjëje, që të jetë element tjetër.
// Një mbulesë me `onClick` pa qenë buton (sfondi i fletës, faqja e story-t) mban `data-tap`, që prekja të mbahet mend.
// Ajo që del vetë mbi vendin e prekur (rripi i shportës) mban `data-settle`: pret më gjatë, që edhe prekja e tretë
// e një serie të mos veprojë mbi të.
// Instalohet vetëm te `main.tsx`; provat që e duan e instalojnë vetë.

export const DOUBLE_TAP = { ms: 350, settleMs: 600, px: 24 }

export interface Tap {
  element: object
  /** Emri që sheh njeriu (aria-label ose teksti), siç ishte para se të vepronte prekja. */
  name: string
  /** Vlera e `data-repeat`. */
  repeat?: string
  x: number
  y: number
  at: number
}

/** A është `tap` e dyta e një prekjeje të dyfishtë, mbi diçka që njeriu nuk e preku të parën herë. */
export function isStrayTap(last: Tap | null, tap: Tap, ms: number = DOUBLE_TAP.ms): boolean {
  if (!last || tap.at - last.at > ms) return false
  if (Math.hypot(tap.x - last.x, tap.y - last.y) > DOUBLE_TAP.px) return false
  if (tap.repeat && tap.repeat === last.repeat) return false
  return tap.element !== last.element || tap.name !== last.name
}

const ACTIVATABLE =
  'button, a[href], input, label, select, summary, [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="option"], [data-tap]'

/**
 * Kujtesa e rojës. `accept` thotë a kalon klikimi. Vetëm prekja mbi diçka që vepron mbahet mend; një klikim i
 * ndalur nuk e zgjat dritaren. Pa `pointerdown` të ri që nga prekja e fundit, klikimi nuk është prekje e dytë
 * (klikimi që një `<label>` ia bën fushës së vet).
 */
export function createTapMemory() {
  let last: Tap | null = null
  let pressed = false
  return {
    press() {
      pressed = true
    },
    accept(target: Element, x: number, y: number, at: number): boolean {
      if (!pressed) return true
      const control = target.closest(ACTIVATABLE)
      const element = control ?? target
      // Sfondi i fletës dhe të tjerat pa veprim të vet s'kanë emër: mjafton që janë tjetër element.
      // `data-tap` po ashtu: teksti i tij është gjithë faqja, jo emri i një veprimi.
      const name = control && !control.hasAttribute('data-tap') ? (control.getAttribute('aria-label') ?? control.textContent ?? '').trim() : ''
      const tap = { element, name, repeat: control?.getAttribute('data-repeat') ?? undefined, x, y, at }
      if (isStrayTap(last, tap, target.closest('[data-settle]') ? DOUBLE_TAP.settleMs : DOUBLE_TAP.ms)) return false
      if (control) {
        last = tap
        pressed = false
      }
      return true
    },
  }
}

let memory: ReturnType<typeof createTapMemory> | null = null

/** Për klikimet që app-i i bën vetë në emër të një prekjeje (`lib/page-motion.ts`). Pa rojë, kalon gjithçka. */
export function acceptTap(target: Element, x: number, y: number, at: number): boolean {
  return memory?.accept(target, x, y, at) ?? true
}

/** Lidh rojën me faqen; kthen heqjen e saj. */
export function installDoubleTapGuard(): () => void {
  const own = createTapMemory()
  memory = own
  const press = () => own.press()
  const click = (event: MouseEvent) => {
    // Tastiera dhe klikimet me kod (`detail` 0) nuk kanë vend në ekran.
    if (event.detail === 0 || !(event.target instanceof Element)) return
    if (own.accept(event.target, event.clientX, event.clientY, event.timeStamp)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  document.addEventListener('pointerdown', press, true)
  document.addEventListener('click', click, true)
  return () => {
    document.removeEventListener('pointerdown', press, true)
    document.removeEventListener('click', click, true)
    if (memory === own) memory = null
  }
}
