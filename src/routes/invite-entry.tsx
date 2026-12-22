import { type FormEvent, useId, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { VrullMark } from '@/components/ui/logo'
import { auth, friendsRemote } from '@/data/app-data'
import { cleanName, NAME_MAX, normalizeInviteCode } from '@/friends/card'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { cn } from '@/lib/cn'
import { LabelledField } from './sign-in-fields'

// Hyrja me kod ftese (V84; bordi "Hyrja · Ftesa"): kodi, emri te miqtë, emaili dhe fjalëkalimi. Llogarinë e krijon
// funksioni `invite-redeem`; pas tij app-i hyn me emailin dhe fjalëkalimin si zakonisht, dhe porta vazhdon te
// hapat e parë. Fjalëkalimi nuk ruhet askund në telefon.

const fieldClass = cn(inputClass, 'h-button text-[17px]')
const PASSWORD_MIN = 8

export function InviteEntry() {
  const { t } = useI18n()
  const errorId = useId()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ready = normalizeInviteCode(code) !== null && cleanName(name) !== '' && email.trim() !== '' && password.length >= PASSWORD_MIN

  async function submit(event: FormEvent) {
    event.preventDefault()
    const normalized = normalizeInviteCode(code)
    if (!ready || !normalized || busy) return
    setBusy(true)
    setProblem(null)
    const result = await friendsRemote.redeem({ code: normalized, email: email.trim(), password, name: cleanName(name) })
    if (!result.ok) {
      setBusy(false)
      // "Nuk ka internet" thuhet vetëm kur telefoni s'ka rrjet (V180).
      setProblem(t(result.problem === 'unreachable' ? 'server.noAnswer' : `entry.invite.problem.${result.problem}`))
      return
    }
    const signedIn = await auth.signIn(email.trim(), password)
    setBusy(false)
    if (!signedIn.ok) setProblem(signedIn.message)
  }

  const describedBy = problem ? errorId : undefined
  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground">
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
      <form noValidate onSubmit={(event) => void submit(event)} className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <div className="flex flex-1 flex-col gap-6 px-4 pt-6">
          <div className="flex items-center gap-3">
            <VrullMark size={44} />
            <span className="type-display-s">{APP_NAME}</span>
          </div>
          <div className="flex flex-col gap-2.5 pt-3">
            <h1 className="type-display-m">{t('entry.invite.title')}</h1>
            <p className="type-body text-muted-foreground">{t('entry.invite.intro')}</p>
          </div>
          <div className="flex flex-col gap-4">
            <LabelledField label={t('entry.invite.code')}>
              {(id) => (
                <input
                  id={id}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  maxLength={12}
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  aria-describedby={describedBy}
                  className={cn(fieldClass, 'font-display text-xl font-extrabold tracking-[0.08em]')}
                />
              )}
            </LabelledField>
            <LabelledField label={t('entry.invite.name')}>
              {(id) => <input id={id} autoComplete="given-name" enterKeyHint="next" maxLength={NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />}
            </LabelledField>
            <LabelledField label={t('entry.invite.email')}>
              {(id) => (
                <input id={id} type="email" inputMode="email" autoComplete="username email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
              )}
            </LabelledField>
            <LabelledField label={t('entry.invite.password')}>
              {(id) => <input id={id} type="password" autoComplete="new-password" enterKeyHint="go" value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={describedBy} className={fieldClass} />}
            </LabelledField>
            {problem ? (
              <p id={errorId} role="alert" className="flex items-start gap-2 type-caption text-danger">
                <Icon name="paralajmerim" size={18} />
                {problem}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 pb-7">
          <Button type="submit" variant="primary" size="xl" disabled={busy || !ready}>
            {t(busy ? 'entry.invite.busy' : 'entry.invite.submit')}
          </Button>
          <Link to="/hyrja" replace className="min-h-touch content-center text-center text-sm font-medium text-muted-foreground underline underline-offset-4">
            {t('entry.invite.back')}
          </Link>
        </div>
      </form>
    </div>
  )
}
