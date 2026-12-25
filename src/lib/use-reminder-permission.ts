import { useEffect, useState } from 'react'
import { onAppResume } from './app-visibility'
import { type ReminderPermission, reminderPermission } from './reminders-native'

/** Leja e njoftimeve; `null` sa pyetet telefoni. Lexohet sërish kur kthehesh te app-i (nga cilësimet e telefonit). */
export function useReminderPermission() {
  const [permission, setPermission] = useState<ReminderPermission | null>(null)
  useEffect(() => {
    const check = () => void reminderPermission().then(setPermission)
    check()
    return onAppResume(check)
  }, [])
  return [permission, setPermission] as const
}
