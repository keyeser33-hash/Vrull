import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { auth } from '@/data/app-data'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Emaili dhe fjalëkalimi: te hyrja (`login.tsx`) dhe te "Hyr përsëri" te Cilësimet › Sinkronizimi (V163).

const fieldClass = cn(inputClass, 'h-button text-[17px]')

/** Gjendja e formës dhe dërgimi; `onDone` pas një hyrjeje të suksesshme. */
export function useSignIn(initialEmail = '', onDone?: () => void) {
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !email.trim() || !password) return
    setBusy(true)
    setProblem(null)
    const result = await auth.signIn(email.trim(), password)
    setBusy(false)
    if (result.ok) onDone?.()
    else setProblem(result.message)
  }

  return { email, setEmail, password, setPassword, busy, problem, submit, ready: !busy && email.trim() !== '' && password !== '' }
}

export function SignInFields({ form, note }: { form: ReturnType<typeof useSignIn>; note?: string }) {
  const { t } = useI18n()
  const errorId = useId()
  const [visible, setVisible] = useState(false)
  const invalid = form.problem ? true : undefined
  const describedBy = form.problem ? errorId : undefined
  return (
    <div className="flex flex-col gap-[18px]">
      <LabelledField label={t('entry.login.email')}>
        {(id) => (
          <input
            id={id}
            type="email"
            inputMode="email"
            autoComplete="username email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            value={form.email}
            onChange={(event) => form.setEmail(event.target.value)}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className={fieldClass}
          />
        )}
      </LabelledField>
      <LabelledField label={t('entry.login.password')}>
        {(id) => (
          <div className="relative">
            <input
              id={id}
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              enterKeyHint="go"
              value={form.password}
              onChange={(event) => form.setPassword(event.target.value)}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              className={cn(fieldClass, 'pr-14')}
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setVisible((value) => !value)}
              aria-label={t(visible ? 'entry.login.hidePassword' : 'entry.login.showPassword')}
              aria-pressed={visible}
              className="absolute top-1 right-1 text-muted-foreground"
            >
              <Icon name="syri" size={22} />
            </Button>
          </div>
        )}
      </LabelledField>
      {form.problem ? (
        <p id={errorId} role="alert" className="flex items-start gap-2 type-caption text-danger">
          <Icon name="paralajmerim" size={18} />
          {form.problem}
        </p>
      ) : note ? (
        <p className="type-caption text-muted-foreground">{note}</p>
      ) : null}
    </div>
  )
}

/** Etiketa e bordit (`label`, gri) mbi fushën; fusha merr id-në nga etiketa. */
export function LabelledField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
      </label>
      {children(id)}
    </div>
  )
}
