import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from './sheet'

/** Fleta e pyetjes para një fshirjeje (V222): çfarë hiqet dhe një buton dytësor i kuq. */
export function DeleteSheet({ title, lines, confirm, onConfirm, onClose }: { title: string; lines: ReactNode[]; confirm: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <Button
          variant="secondary"
          ground="card"
          size="lg"
          className="w-full text-danger"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void onConfirm()
          }}
        >
          {confirm}
        </Button>
      }
    >
      {lines.map((line, index) => (
        <p key={index} className="type-body">
          {line}
        </p>
      ))}
    </Sheet>
  )
}

export interface DeleteChoice {
  label: string
  lines: string[]
  confirm: string
  onConfirm: () => Promise<void>
}

/** Te një fletë që ekziston: butoni i fshirjes, dhe pyetja në vend të tij, si te fotot. */
export function DeleteInSheet({ label, lines, confirm, onConfirm }: DeleteChoice) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (asking) box.current?.scrollIntoView?.({ block: 'nearest' })
  }, [asking])
  return (
    <div className="mt-2 flex shrink-0 flex-col border-t border-border pt-2">
      {asking ? (
        <div ref={box} role="alert" className="flex flex-col gap-2 rounded-md border border-danger p-3">
          {lines.map((line) => (
            <p key={line} className="type-body">
              {line}
            </p>
          ))}
          <Button
            variant="secondary"
            ground="card"
            size="lg"
            className="text-danger"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void onConfirm()
            }}
          >
            {confirm}
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="lg" className="self-center text-danger" onClick={() => setAsking(true)}>
          {label}
        </Button>
      )}
    </div>
  )
}
