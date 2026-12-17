import type { Messages, TranslationOf } from '../translate'

// Hyrja dhe hapat e parë (V2-E1-17; bordet "Hyrja · Hyr", "Hapja", "Gjuha dhe pesha", "Ditët dhe oraret",
// "Programi"). Çelësat: 'entry.*'; gabimet e hyrjes ('auth.*') mbeten te baza, sepse i jep data/auth.ts.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.
// Shqipja është burimi i çelësave; anglishtja britanike ndjek të njëjtat çelësa dhe parametra.

export const sq = {
  // Hyrja. "Kam një kod ftese" vjen me Etapën 4 (bordi "Hyrja · Ftesa").
  'entry.login.title': 'Mirë se erdhe',
  'entry.login.intro': 'Hyr me emailin dhe fjalëkalimin e llogarisë tënde.',
  'entry.login.email': 'Emaili',
  'entry.login.password': 'Fjalëkalimi',
  'entry.login.showPassword': 'Shfaq fjalëkalimin',
  'entry.login.hidePassword': 'Fshih fjalëkalimin',
  'entry.login.firstTime': 'Hyrja e parë kërkon internet. Pastaj Vrull punon edhe pa të.',
  'entry.login.offline': 'Pa internet tani. Hyrja e parë kërkon internet; pastaj Vrull punon edhe pa të.',
  'entry.login.submit': 'Hyr',
  'entry.login.busy': 'Po hyn',

  // Marrja e të dhënave pas hyrjes, para hapave të parë.
  'entry.fetch.tagline': 'Çdo set të çon përpara.',
  'entry.fetch.status': 'Po merren të dhënat e tua',
  'entry.fetch.failedTitle': 'Të dhënat nuk u morën',
  'entry.fetch.failedText':
    'Pas hyrjes, edhe ky hap kërkon internet, që profili dhe historia jote të vijnë në këtë telefon. Lidhu dhe provo përsëri.',

  // Hapat e parë (V102): shtatë hapa në gjashtë ekrane (ditët dhe oraret janë hapat 2 dhe 3).
  'entry.steps.label': 'Hapat e parë',
  'entry.steps.one': 'Hapi {step} nga {total}',
  'entry.steps.two': 'Hapat {first} dhe {second} nga {total}',
  'entry.continue': 'Vazhdo',
  'entry.saveFailed': 'Ruajtja nuk u krye. Provo përsëri.',

  // Hapi 1: gjuha ndryshon menjëherë tekstet e hapave; gjinia kërkohet para "Vazhdo".
  'entry.language.title': 'Ti',
  'entry.sex.note': 'Për objektivat e ushqimit dhe programin që të sugjerojmë. Miqtë nuk e shohin.',
  'entry.sex.required': 'Zgjidh gjininë.',
  'entry.weight.hint': '{unit} · prek numrin për ta shkruar',
  'entry.weight.hintEmpty': '{unit} · prek për ta shkruar',
  'entry.weight.note': 'Nga pesha dalin objektivat e ushqimit. Gjuhën dhe peshën i ndryshon kur të duash te Cilësimet.',

  // Hapat 2 dhe 3: ditët (shkronja e parë e çdo dite; emri i plotë për lexuesin e ekranit) dhe oraret.
  'entry.days.title': 'Ditët dhe oraret',
  'entry.days.letter.1': 'H',
  'entry.days.letter.2': 'M',
  'entry.days.letter.3': 'M',
  'entry.days.letter.4': 'E',
  'entry.days.letter.5': 'P',
  'entry.days.letter.6': 'Sh',
  'entry.days.letter.7': 'D',
  'entry.days.hint': {
    one: '{count} stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.',
    other: '{count} stërvitje në javë. Programi që të sugjerojmë ndjek këtë numër kur i përshtatet nivelit tënd.',
  },
  'entry.times.start': 'Fillimi',
  'entry.times.startDetail': {
    '=0': 'E njëjta për çdo ditë stërvitjeje. E ndryshon kur të duash te Cilësimet.',
    one: 'Për ditën e stërvitjes. E ndryshon kur të duash te Cilësimet.',
    other: 'E njëjta për të {count} ditët. E ndryshon kur të duash te Cilësimet.',
  },
  'entry.times.wakeSleep': 'Zgjimi dhe gjumi',
  'entry.times.note': 'Nga këto tri orë dalin orari i vakteve dhe rikujtuesit.',
  'entry.times.hint': 'Prek orën për ta shkruar',

  // Hapi 4: tri pyetjet e stërvitjes; tekstet e niveleve, qëllimeve dhe vendeve vijnë nga 'programs.*'.
  'entry.training.title': 'Stërvitja jote',
  'entry.training.text': 'Tri pyetje, që programi të të përshtatet. I ndryshon kur të duash te Cilësimet.',
  'entry.training.level': 'Sa kohë stërvitesh me pesha',
  'entry.training.goal': 'Qëllimi kryesor',
  'entry.training.place': 'Ku stërvitesh',
  'entry.training.required': 'Zgjidh sa kohë stërvitesh me pesha.',

  // Hapi 7: rekomandimi, dy alternativa dhe shënimi i shëndetit ('programs.for.*', 'programs.health'). "Ndërto timin" dhe
  // "Importo nga PDF" vijnë me E1-10 dhe E1-11.
  'entry.programme.title': 'Programi për ty',
  'entry.programme.recommended': 'I rekomanduar për ty',
  'entry.programme.meta': '{weeks} · {days} në javë · {place}',
  'entry.programme.alsoTitle': 'Ose një nga këto',
  'entry.programme.days': 'Ditët e stërvitjes bëhen {count}: {days}',
  'entry.programme.orStartOwn': 'Ose nis vetë',
  'entry.programme.all': 'Të gjitha',
  'entry.programme.allTitle': 'Të gjitha programet',
  'entry.programme.start': 'Fillo programin',
  'entry.programme.saving': 'Po ruhet',
  'entry.targets.title': 'Objektivat e tua',
  'entry.targets.text': 'Sa të hash për të shtuar muskul. I ndryshon kur të duash te Ushqimi.',
  'entry.targets.required': 'Zgjidh gjatësinë dhe aktivitetin, ose merr Planin e Jimit.',
  'entry.targets.jimNote': 'Totalet e planit të Jimit, për {min}–{max} {unit}, pa shkallëzim sipas peshës. I ndryshon kur të duash te Ushqimi.',
  'entry.food.text': 'Dy pyetje. I ndryshon kur të duash te Ushqimi.',
  'entry.food.textJim': 'Një pyetje. Vaktet mbeten ato të planit të Jimit; i ndryshon kur të duash te Ushqimi.',
  'entry.targets.activity': 'Jashtë palestrës, si e kalon ditën?',
  'entry.targets.note': 'Me peshën {weight} {unit} nga hapi 1. Vlerësim, korrigjohet çdo javë.',
  'entry.targets.everyDay': 'çdo ditë',
  'entry.targets.height': 'Gjatësia, cm',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'entry.login.title': 'Welcome',
  'entry.login.intro': 'Sign in with the email and password of your account.',
  'entry.login.email': 'Email',
  'entry.login.password': 'Password',
  'entry.login.showPassword': 'Show password',
  'entry.login.hidePassword': 'Hide password',
  'entry.login.firstTime': 'The first sign-in needs the internet. After that, Vrull works without it too.',
  'entry.login.offline': 'No internet right now. The first sign-in needs it; after that, Vrull works without it too.',
  'entry.login.submit': 'Sign in',
  'entry.login.busy': 'Signing in',

  'entry.fetch.tagline': 'Every set moves you forward.',
  'entry.fetch.status': 'Getting your data',
  'entry.fetch.failedTitle': 'Your data did not arrive',
  'entry.fetch.failedText':
    'After signing in, this step also needs the internet, so that your profile and history can reach this phone. Connect and try again.',

  'entry.steps.label': 'First steps',
  'entry.steps.one': 'Step {step} of {total}',
  'entry.steps.two': 'Steps {first} and {second} of {total}',
  'entry.continue': 'Continue',
  'entry.saveFailed': 'Saving did not work. Try again.',

  'entry.language.title': 'You',
  'entry.sex.note': 'For your food targets and the programme we suggest. Friends don’t see it.',
  'entry.sex.required': 'Choose your sex.',
  'entry.weight.hint': '{unit} · tap the number to type it',
  'entry.weight.hintEmpty': '{unit} · tap to type it',
  'entry.weight.note': 'Your food targets come from your weight. You can change the language and weight any time in Settings.',

  'entry.days.title': 'Days and times',
  'entry.days.letter.1': 'M',
  'entry.days.letter.2': 'T',
  'entry.days.letter.3': 'W',
  'entry.days.letter.4': 'T',
  'entry.days.letter.5': 'F',
  'entry.days.letter.6': 'S',
  'entry.days.letter.7': 'S',
  'entry.days.hint': {
    one: '{count} workout a week. The programme we suggest follows this number when it suits your level.',
    other: '{count} workouts a week. The programme we suggest follows this number when it suits your level.',
  },
  'entry.times.start': 'Start',
  'entry.times.startDetail': {
    '=0': 'The same for every training day. Change it any time in Settings.',
    one: 'For your training day. Change it any time in Settings.',
    other: 'The same for all {count} days. Change it any time in Settings.',
  },
  'entry.times.wakeSleep': 'Wake and sleep',
  'entry.times.note': 'Your meal times and reminders come from these three times.',
  'entry.times.hint': 'Tap the time to type it',

  'entry.training.title': 'Your training',
  'entry.training.text': 'Three questions, so the programme fits you. Change them any time in Settings.',
  'entry.training.level': 'How long you have trained with weights',
  'entry.training.goal': 'Main goal',
  'entry.training.place': 'Where you train',
  'entry.training.required': 'Choose how long you have trained with weights.',

  'entry.programme.title': 'Your programme',
  'entry.programme.recommended': 'Recommended for you',
  'entry.programme.meta': '{weeks} · {days} a week · {place}',
  'entry.programme.alsoTitle': 'Or one of these',
  'entry.programme.days': 'Your training days become {count}: {days}',
  'entry.programme.orStartOwn': 'Or start your own',
  'entry.programme.all': 'All',
  'entry.programme.allTitle': 'All programmes',
  'entry.programme.start': 'Start the programme',
  'entry.programme.saving': 'Saving',
  'entry.targets.title': 'Your targets',
  'entry.targets.text': 'How much to eat to build muscle. Change them any time in Food.',
  'entry.targets.required': 'Choose your height and activity, or take Jim’s plan.',
  'entry.targets.jimNote': 'The totals of Jim’s plan, for {min}–{max} {unit}, not scaled to your weight. Change them any time in Food.',
  'entry.food.text': 'Two questions. Change them any time in Food.',
  'entry.food.textJim': 'One question. The meals stay those of Jim’s plan; change them any time in Food.',
  'entry.targets.activity': 'Outside the gym, how do you spend the day?',
  'entry.targets.note': 'Using your weight of {weight} {unit} from step 1. An estimate, adjusted every week.',
  'entry.targets.everyDay': 'every day',
  'entry.targets.height': 'Height, cm',
}
