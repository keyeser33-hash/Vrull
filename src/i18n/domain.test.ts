import {
  foodName,
  mealName,
  muscleName,
  nameInSentence,
  portionText,
  programBlockName,
  programDayName,
  programDayNameInSentence,
  programName,
  programWeekLabel,
  supplementDose,
  supplementEvidence,
  supplementName,
} from './domain'
import { i18nFor } from './index'

// Emrat e domenit për çdo ekran: grupet e muskujve dhe emrat e Shortcut to Size sipas gjuhës.

const sq = i18nFor('sq').t
const en = i18nFor('en').t

describe('emrat e ushqimit', () => {
  it('vaktet sipas çelësit', () => {
    expect(mealName(sq, 'snack_am')).toBe('Snack paradite')
    expect(mealName(en, 'snack_am')).toBe('Morning snack')
    expect(mealName(en, 'post_workout')).toBe('Post-workout')
    // V145 (21): pa numër kur plani ka vetëm një mëngjes; me dy, numrat mbeten.
    expect(mealName(sq, 'breakfast_1', ['breakfast_1', 'lunch', 'dinner'])).toBe('Mëngjesi')
    expect(mealName(en, 'breakfast_1', [{ meal: 'breakfast_1' }, { meal: 'lunch' }])).toBe('Breakfast')
    expect(mealName(sq, 'breakfast_1', ['breakfast_1', 'breakfast_2', 'lunch'])).toBe('Mëngjesi 1')
    expect(mealName(en, 'breakfast_2', ['breakfast_1', 'breakfast_2'])).toBe('Breakfast 2')
    expect(mealName(sq, 'breakfast_1')).toBe('Mëngjesi 1')
  })

  it('ushqimet e shabllonit përkthehen kur emri është ende ai i planit; të tjerët mbeten siç janë', () => {
    expect(foodName(sq, { name: 'Tërshërë e gatuar', sourceId: 'jim:oatmeal' })).toBe('Tërshërë e gatuar')
    expect(foodName(en, { name: 'Tërshërë e gatuar', sourceId: 'jim:oatmeal' })).toBe('Cooked oats')
    expect(foodName(en, { name: 'Bukë integrale', sourceId: 'jim:wheat_bread' })).toBe('Wholemeal bread')
    // Një emër tjetër te i njëjti burim, Open Food Facts, USDA dhe ushqimet e përdoruesit: siç vijnë.
    expect(foodName(en, { name: 'Tërshëra ime', sourceId: 'jim:oatmeal' })).toBe('Tërshëra ime')
    expect(foodName(en, { name: 'Hazelnuts, raw', sourceId: '171477' })).toBe('Hazelnuts, raw')
    expect(foodName(en, { name: 'Bukë e zezë', sourceId: null })).toBe('Bukë e zezë')
    expect(foodName(en, { name: 'Vezë', sourceId: 'jim:nuk-ekziston' })).toBe('Vezë')
    // Ushqimi që nuk gjendet më.
    expect(foodName(sq, { name: null, sourceId: null })).toBe('Ushqim')
    expect(foodName(en, { name: null, sourceId: null })).toBe('Food')
  })

  it('sasitë e shabllonit me shumësin e gjuhës; gramët me hapësirë që nuk thyhet', () => {
    const { fmt: sqFmt } = i18nFor('sq')
    const { fmt: enFmt } = i18nFor('en')
    expect(portionText(sq, sqFmt, { count: 2, unit: 'slice' })).toBe('2 feta')
    expect(portionText(sq, sqFmt, { count: 1, unit: 'slice' })).toBe('1 fetë')
    expect(portionText(en, enFmt, { count: 2, unit: 'slice' })).toBe('2 slices')
    expect(portionText(en, enFmt, { count: 1, unit: 'cup' })).toBe('1 cup')
    expect(portionText(sq, sqFmt, { count: 1, unit: 'halfMelon' })).toBe('½ pjepër')
    expect(portionText(en, enFmt, { count: 2, unit: 'scoopShake' })).toBe('2 scoops in a shake')
    expect(portionText(en, enFmt, { count: 227, unit: 'gram' })).toBe('227 g')
  })

  it('emri brenda fjalisë: me shkronjë të vogël, përveç shkurtimeve dhe markave (Clif Bar)', () => {
    expect(nameInSentence('Pluhur proteine', 'sq')).toBe('pluhur proteine')
    expect(nameInSentence('Creatine', 'en')).toBe('creatine')
    expect(nameInSentence('ZMA', 'en')).toBe('ZMA')
    expect(nameInSentence('BCAA', 'sq')).toBe('BCAA')
    expect(nameInSentence('Clif Bar', 'sq')).toBe('Clif Bar')
    expect(nameInSentence('Clif Bar', 'en')).toBe('Clif Bar')
  })

  it('suplementet e planit: emri, doza dhe evidenca; një emër ose dozë e ndryshuar mbetet', () => {
    expect(supplementName(en, 'Kreatinë')).toBe('Creatine')
    expect(supplementName(sq, 'Kreatinë')).toBe('Kreatinë')
    expect(supplementName(en, 'Omega 3')).toBe('Omega 3')
    expect(supplementDose(en, 'Kreatinë', '1,5–5 g')).toBe('1.5–5 g')
    expect(supplementDose(en, 'Multivitaminë', '1 dozë')).toBe('1 dose')
    expect(supplementDose(en, 'Kreatinë', '3 g')).toBe('3 g')
    // V98: në shqip pluhuri nuk del me "scoop" ose "shake" (anglisht në ekranin shqip).
    expect(supplementDose(sq, 'Pluhur proteine', '2 scoop')).toBe('2 lugë matëse')
    expect(supplementDose(sq, 'Pluhur proteine', '1–2 scoop')).toBe('1 lugë matëse; 2 lugë matëse te pija')
    expect(portionText(sq, i18nFor('sq').fmt, { count: 2, unit: 'scoopShake' })).toBe('2 lugë matëse në pije')
    expect(supplementDose(en, 'Pluhur proteine', '2 scoop')).toBe('2 scoops')
    expect(supplementDose(en, 'Pluhur proteine', '1 scoop')).toBe('1 scoop')
    expect(supplementDose(en, 'Pluhur proteine', '1–2 scoop')).toBe('1 scoop; 2 scoops in the shake')
    expect(supplementDose(en, 'Omega 3', '2 kapsula')).toBe('2 kapsula')
    expect(supplementEvidence(en, 'ZMA', 'weak')).toBe('Weak without a deficiency')
    expect(supplementEvidence(sq, 'ZMA', 'weak')).toBe('E dobët pa mungesë')
    expect(supplementEvidence(en, 'Omega 3', 'moderate')).toBe('Moderate')
  })
})

describe('emrat e domenit', () => {
  it('grupet e muskujve sipas id-së; një id e panjohur mbetet siç është', () => {
    expect(muscleName(sq, 'kofshet-e-pasme')).toBe('Kofshët e pasme')
    expect(muscleName(en, 'kofshet-e-pasme')).toBe('Hamstrings')
    expect(muscleName(en, 'pulpat')).toBe('Calves')
    expect(muscleName(en, 'krahet-e-reja')).toBe('krahet-e-reja')
  })

  it('ditët e Shortcut to Size përkthehen; emri i përdoruesit jo', () => {
    expect(programDayName(sq, 'Gjoks, triceps, pulpa', 'shortcut_to_size')).toBe('Gjoks, triceps, pulpa')
    expect(programDayName(en, 'Gjoks, triceps, pulpa', 'shortcut_to_size')).toBe('Chest, triceps, calves')
    expect(programDayName(en, 'Këmbë, bark', 'shortcut_to_size')).toBe('Legs, abs')
    expect(programDayName(en, 'Dita ime', 'shortcut_to_size')).toBe('Dita ime')
    expect(programDayName(en, null, null)).toBe('')
  })

  it('blloqet, javët dhe xhirot', () => {
    expect(programBlockName(en, 'Java 0', 'shortcut_to_size')).toBe('Week 0')
    expect(programBlockName(en, 'Faza 2', 'shortcut_to_size')).toBe('Phase 2')
    expect(programBlockName(en, 'Blloku im', 'shortcut_to_size')).toBe('Blloku im')
    expect(programBlockName(sq, null, null)).toBe('Pa program')
    expect(programWeekLabel(sq, { blockName: 'Faza 1', blockWeeks: 4, week: 2, run: 1 }, 'shortcut_to_size')).toBe('Faza 1 · Java 2')
    expect(programWeekLabel(en, { blockName: 'Java 0', blockWeeks: 1, week: 1, run: 2 }, 'shortcut_to_size')).toBe('Week 0 · Round 2')
  })
})

describe('emrat e shablloneve (V224f)', () => {
  it('emri i programit, i ditës dhe i fazës del në gjuhën e app-it, në të dy drejtimet', () => {
    expect(programName(en, 'Bazat në shtëpi', 'home_basics_3')).toBe('Home basics')
    expect(programName(sq, 'Home basics', 'home_basics_3')).toBe('Bazat në shtëpi')
    expect(programName(en, 'Shortcut to Size', 'shortcut_to_size')).toBe('Shortcut to Size')
    expect(programDayName(en, 'Dita A', 'full_body_3')).toBe('Day A')
    expect(programDayName(sq, 'Lower B', 'upper_lower_4')).toBe('Poshtë B')
    expect(programBlockName(en, 'Forca', 'full_body_3')).toBe('Strength')
    expect(programBlockName(sq, 'Foundations', 'full_body_3')).toBe('Bazat')
    expect(programWeekLabel(en, { blockName: 'Bazat', blockWeeks: 4, week: 2, run: 1 }, 'upper_lower_4')).toBe('Foundations · Week 2')
  })

  it('një emër i ndryshuar mbetet siç është', () => {
    expect(programName(en, 'Bazat në shtëpi (kopje)', 'full_body_3')).toBe('Bazat në shtëpi (kopje)')
    expect(programDayName(en, 'Dita A e rëndë', 'full_body_3')).toBe('Dita A e rëndë')
    expect(programBlockName(en, 'Forca ime', 'full_body_3')).toBe('Forca ime')
  })

  it('pa shabllon (i ndërtuar vetë ose nga PDF-ja) emrat mbeten siç u shkruan, në të dyja gjuhët', () => {
    for (const t of [sq, en]) {
      for (const name of ['Push', 'Glutes', 'Deload', 'Mass']) {
        expect(programDayName(t, name, null)).toBe(name)
        expect(programBlockName(t, name, null)).toBe(name)
        expect(programName(t, name, null)).toBe(name)
      }
      expect(programWeekLabel(t, { blockName: 'Deload', blockWeeks: 1, week: 1, run: 1 }, null)).toBe('Deload')
    }
    expect(programDayName(sq, 'Glutes', 'glutes_legs_5')).toBe('Vithet')
  })

  it('vetëm emrat e vetë atij shablloni; emrat e Shortcut to Size vetëm te ai', () => {
    for (const name of ['Glutes', 'Quads', 'Mass', 'Upper A', 'Vithet']) expect(programDayName(sq, name, 'full_body_3')).toBe(name)
    for (const name of ['Deload', 'Peak', 'Faza 1']) expect(programBlockName(en, name, 'full_body_3')).toBe(name)
    for (const template of [null, 'full_body_3']) {
      expect(programDayName(en, 'Këmbë, bark', template)).toBe('Këmbë, bark')
      expect(programBlockName(en, 'Faza 1', template)).toBe('Faza 1')
    }
    expect(programDayName(sq, 'Glutes ', 'glutes_legs_5')).toBe('Glutes')
  })

  it('brenda fjalisë ulen vetëm emrat e Shortcut to Size; emri i shkruar mbetet', () => {
    expect(programDayNameInSentence(sq, 'Gjoks, triceps, pulpa', 'shortcut_to_size', 'sq')).toBe('gjoks, triceps, pulpa')
    expect(programDayNameInSentence(en, 'Gjoks, triceps, pulpa', 'shortcut_to_size', 'en')).toBe('chest, triceps, calves')
    expect(programDayNameInSentence(sq, 'Kofshët e Andit', 'shortcut_to_size', 'sq')).toBe('Kofshët e Andit')
    expect(programDayNameInSentence(en, 'Dita B', 'full_body_3', 'en')).toBe('Day B')
    expect(programDayNameInSentence(sq, null, null, 'sq')).toBe('')
  })

  it('stërvitja e lirë (V231d): emri nga muskujt, në fjali me shkronjë të vogël', () => {
    expect(programDayName(sq, 'free:arms,shoulders', null)).toBe('Krahë, shpatulla')
    expect(programDayNameInSentence(sq, 'free:arms,shoulders', null, 'sq')).toBe('krahë, shpatulla')
    expect(programDayName(en, 'free:arms,shoulders', 'shortcut_to_size')).toBe('Arms, shoulders')
    expect(programDayName(sq, 'free:full', null)).toBe('Gjithë trupi')
    expect(programDayName(sq, 'free:', null)).toBe('Stërvitje e lirë')
    expect(programDayNameInSentence(en, 'free:', null, 'en')).toBe('free workout')
  })
})
