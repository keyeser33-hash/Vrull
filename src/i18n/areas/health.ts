import type { Messages, TranslationOf } from '../translate'

// Health Connect (V125, V126, SPEC §0.3n): Cilësimet › Health Connect, hapat te Sot dhe Progresi, gjumi te check-in-i, zemra te gatishmëria. Çelësat: 'health.*'.

export const sq = {
  'health.title': 'Health Connect',
  'health.group': 'Lidhjet',
  'health.steps.row': { one: '{count} hap', other: '{count} hapa' },
  'health.sleep.fromHealth': 'Nga Health Connect: {duration}',
  'health.sleep.hm': '{hours} orë {minutes} min',
  'health.sleep.h': '{hours} orë',
  'health.sleep.m': '{minutes} min',
  'health.heart.more': 'Zemra në qetësi {bpm} bpm, {diff} më shumë se zakonisht',
  'health.heart.less': 'Zemra në qetësi {bpm} bpm, {diff} më pak se zakonisht',
  'health.heart.same': 'Zemra në qetësi {bpm} bpm, si zakonisht',
  'health.progress.title': 'Gjumi dhe hapat',
  'health.progress.steps': 'Hapat në ditë',
  'health.progress.stepsDetail': 'Mesatarja e 7 ditëve',
  'health.progress.sleep': 'Gjumi',
  'health.progress.sleepDetail': 'Mesatarja e 7 netëve',
  'health.progress.heart': 'Zemra në qetësi',
  'health.progress.heartDetail': 'Vlera e fundit',
  'health.progress.bpm': '{bpm} bpm',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'health.title': 'Health Connect',
  'health.group': 'Connections',
  'health.steps.row': { one: '{count} step', other: '{count} steps' },
  'health.sleep.fromHealth': 'From Health Connect: {duration}',
  'health.sleep.hm': '{hours} h {minutes} min',
  'health.sleep.h': '{hours} h',
  'health.sleep.m': '{minutes} min',
  'health.heart.more': 'Resting heart rate {bpm} bpm, {diff} higher than usual',
  'health.heart.less': 'Resting heart rate {bpm} bpm, {diff} lower than usual',
  'health.heart.same': 'Resting heart rate {bpm} bpm, as usual',
  'health.progress.title': 'Sleep and steps',
  'health.progress.steps': 'Steps a day',
  'health.progress.stepsDetail': '7-day average',
  'health.progress.sleep': 'Sleep',
  'health.progress.sleepDetail': '7-night average',
  'health.progress.heart': 'Resting heart rate',
  'health.progress.heartDetail': 'Latest value',
  'health.progress.bpm': '{bpm} bpm',
}
