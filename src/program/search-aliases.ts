// Emrat që njerëzit shkruajnë në palestër (V254): fjalë, grupe fjalësh ose fjalë të ngjitura → si quhen te biblioteka.
// Çelësi është emri pa hapësira e pa shenja, që "pec deck" dhe "pecdeck" të jenë një. Vlerat zëvendësojnë atë pjesë të
// kërkimit, prandaj kur emri i shkruar vlen edhe vetë, është mes tyre.

const PRESS = ['overhead press', 'barbell shoulder press', 'standing military press', 'shoulder press', 'military press']
const DEADLIFT = ['romanian deadlift', 'deadlift']
const SPLIT = ['split squat', 'one leg barbell squat']
const ROLLOUT = ['ab roller', 'ab rollout']
const NORDIC = ['glute ham raise']
// Shumësi është emri i saktë te biblioteka ("Pushups"), që del i pari.
const PUSHUP = ['pushups', 'push up', 'pushup']
const PULLUP = ['pullups', 'pull up', 'pullup']
const FARMER = ['farmer s walk']

export const SEARCH_ALIASES: Record<string, string[]> = {
  // Shkurtimet (V216); fjala e shkurtër nuk kërkohet vetë ("rdl" nuk është "hurdle").
  rdl: ['romanian deadlift'],
  ohp: PRESS,
  bb: ['barbell'],
  db: ['dumbbell'],
  // Anglisht.
  overheadpress: PRESS,
  pecdeck: ['butterfly'],
  chestfly: ['butterfly', 'dumbbell flyes', 'cable crossover'],
  cablefly: ['cable fly', 'cable crossover', 'cable iron cross'],
  reversefly: ['reverse fly', 'reverse machine fly', 'rear delt'],
  bulgarian: SPLIT,
  bulgariansplitsquat: SPLIT,
  abwheel: ROLLOUT,
  abrollout: ROLLOUT,
  nordic: NORDIC,
  nordiccurl: NORDIC,
  hamstringcurl: ['leg curl'],
  backsquat: ['barbell squat', 'barbell full squat', 'back squat'],
  tbar: ['t bar'],
  chinup: ['chin up', 'mixed grip chin'],
  chinups: ['chin up', 'mixed grip chin'],
  pullup: PULLUP,
  pullups: PULLUP,
  pushup: PUSHUP,
  pushups: PUSHUP,
  situp: ['sit up'],
  situps: ['sit up'],
  farmercarry: FARMER,
  farmerscarry: FARMER,
  farmerwalk: FARMER,
  farmerswalk: FARMER,
  hipabduction: ['hip abduction', 'abductor'],
  hipadduction: ['hip adduction', 'adductor'],
  shrugs: ['shrug'],
  squats: ['squat'],
  lunges: ['lunge'],
  curls: ['curl'],
  // Shqip (pa ë dhe ç, si shkruhet shpesh në telefon; kërkimi i heq shenjat vetë).
  pompa: PUSHUP,
  fleksione: PUSHUP,
  terheqje: PULLUP,
  mbledhjebarku: ['crunch', 'sit up'],
  uljengritje: ['barbell squat', 'squat'],
  ngritjevdekjeprurese: DEADLIFT,
  derrasa: ['plank'],
  shtytjengabanka: ['dumbbell bench press', 'bench press'],
  shtytjemekembe: ['leg press'],
}
