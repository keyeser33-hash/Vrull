// Njoftimi "Zhbëj" pas një fshirjeje që e mbyll faqen e vet (V222): faqja ku kthehesh e tregon (`UndoNotice` te korniza).

export interface Notice {
  id: number
  text: string
  undo: () => Promise<unknown>
}

let current: Notice | null = null
let counter = 0
const listeners = new Set<() => void>()

function set(next: Notice | null) {
  current = next
  listeners.forEach((listener) => listener())
}

export const undoNotice = {
  show: (text: string, undo: Notice['undo']) => set({ id: ++counter, text, undo }),
  clear: () => set(null),
  current: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
}
