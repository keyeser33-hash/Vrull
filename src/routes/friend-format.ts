import type { Challenge } from '@/friends/challenge'
import type { I18n } from '@/i18n'

/** Emri i sfidës: i krijuari vetë, ose ai i të gatshmes sipas llojit dhe numrit. */
export const challengeTitle = (t: I18n['t'], challenge: Challenge) => challenge.title ?? t(`friends.challenge.kind.${challenge.kind}`, { count: challenge.target })
