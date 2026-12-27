import type { Messages, TranslationOf } from '../translate'

// Yndyra me shirit dhe krahasimi me xhiron e kaluar (V239). Çelësat: 'tape.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'tape.title': 'Yndyra e trupit',
  'tape.propose': 'Me shirit: {pct}% · vlerësim, ±3–4%',
  'tape.use': 'Prano {pct}%',
  'tape.accepted': 'Nga shiriti: vlerësim, ±3–4%.',
  'tape.olderNeck': 'Qafa është e datës {date}.',
  'tape.olderHips': 'Vithet janë të datës {date}.',
  'tape.hint': 'Me belin dhe qafën, app-i e vlerëson vetë.',
  'tape.hintFemale': 'Me belin, qafën dhe vithet, app-i e vlerëson vetë.',
  'tape.moreHint': 'Yndyra me shirit: {pct}%, vlerësim',
  'tape.lean': 'Pa yndyrë: {weight}',
  'tape.oldFormula': 'Yndyra {pct}% u ruajt para ndreqjes së formulës së shiritit, që e nxirrte më të lartë. Nëse e more me metër, mate sërish.',
  'tape.remeasure': 'Mate sërish',
  'tape.history': 'Të gjitha vlerat e yndyrës',
  'tape.chart': { one: 'Yndyra e trupit, {count} matje', other: 'Yndyra e trupit, {count} matje' },
  'tape.runTitle': 'Kundrejt xhiros {run}',
  'tape.runWeeks': { one: 'Në {count} javë që e kanë të dyja xhirot.', other: 'Në {count} javë që i kanë të dyja xhirot.' },
  'tape.runDone': 'Stërvitje të bëra',
  'tape.runVolume': 'Volumi',
  'tape.runLifts': 'Ushtrimet kryesore, në të njëjtën javë',
  'tape.runLiftsNote': 'Përqindja vjen nga 1RM-ja e vlerësuar.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'tape.title': 'Body fat',
  'tape.propose': 'By tape: {pct}% · estimate, ±3–4%',
  'tape.use': 'Accept {pct}%',
  'tape.accepted': 'From the tape: estimate, ±3–4%.',
  'tape.olderNeck': 'Neck is from {date}.',
  'tape.olderHips': 'Hips are from {date}.',
  'tape.hint': 'With waist and neck, the app estimates it for you.',
  'tape.hintFemale': 'With waist, neck and hips, the app estimates it for you.',
  'tape.moreHint': 'Body fat by tape: {pct}%, estimate',
  'tape.lean': 'Lean mass: {weight}',
  'tape.oldFormula': 'Body fat {pct}% was saved before the tape formula was fixed; the old one read high. If you took it with a tape, measure again.',
  'tape.remeasure': 'Measure again',
  'tape.history': 'All body fat values',
  'tape.chart': { one: 'Body fat, {count} measurement', other: 'Body fat, {count} measurements' },
  'tape.runTitle': 'Against run {run}',
  'tape.runWeeks': { one: 'Over {count} week that both runs have.', other: 'Over {count} weeks that both runs have.' },
  'tape.runDone': 'Workouts done',
  'tape.runVolume': 'Volume',
  'tape.runLifts': 'Main lifts, in the same week',
  'tape.runLiftsNote': 'The percentage comes from the estimated 1RM.',
}
