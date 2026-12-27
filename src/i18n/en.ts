import * as achievements from './areas/achievements'
import * as ai from './areas/ai'
import * as body from './areas/body'
import * as builder from './areas/builder'
import * as domain from './areas/domain'
import * as entry from './areas/entry'
import * as food from './areas/food'
import * as history from './areas/history'
import * as lighter from './areas/lighter'
import * as music from './areas/music'
import * as notify from './areas/notify'
import * as photos from './areas/photos'
import * as programme from './areas/programme'
import * as progress from './areas/progress'
import * as readiness from './areas/readiness'
import * as reminders from './areas/reminders'
import * as box from './areas/box'
import * as checkin from './areas/checkin'
import * as daymode from './areas/daymode'
import * as admin from './areas/admin'
import * as session from './areas/session'
import * as today from './areas/today'
import * as sot from './areas/sot'
import * as videos from './areas/videos'
import * as week from './areas/week'
import * as programs from './areas/programs'
import * as mytraining from './areas/mytraining'
import * as after from './areas/after'
import * as foodday from './areas/foodday'
import * as friends from './areas/friends'
import * as foodsearch from './areas/foodsearch'
import * as learn from './areas/learn'
import * as shopping from './areas/shopping'
import * as superset from './areas/superset'
import * as swap from './areas/swap'
import * as cardio from './areas/cardio'
import * as account from './areas/account'
import * as profile from './areas/profile'
import * as units from './areas/units'
import * as report from './areas/report'
import * as strength from './areas/strength'
import * as habits from './areas/habits'
import * as cycle from './areas/cycle'
import * as health from './areas/health'
import * as weather from './areas/weather'
import * as watch from './areas/watch'
import * as adminFoods from './areas/admin-foods'
import * as musicLocal from './areas/music-local'
import * as warmup from './areas/warmup'
import * as year from './areas/year'
import * as coach from './areas/coach'
import * as widget from './areas/widget'
import * as copy from './areas/copy'
import * as phase from './areas/phase'
import * as later from './areas/later'
import * as adapt from './areas/adapt'
import * as stage from './areas/stage'
import * as goal from './areas/goal'
import * as goalWeight from './areas/goal-weight'
import * as photoCamera from './areas/photo-camera'
import * as stretch from './areas/stretch'
import * as note from './areas/note'
import * as ownmeals from './areas/ownmeals'
import * as server from './areas/server'
import * as closeday from './areas/closeday'
import * as comeback from './areas/comeback'
import * as gym from './areas/gym'
import * as rhythm from './areas/rhythm'
import * as warmflow from './areas/warmflow'
import * as bodytime from './areas/bodytime'
import * as free from './areas/free'
import * as closing from './areas/closing'
import * as pause from './areas/pause'
import * as lightweek from './areas/lightweek'
import * as intervals from './areas/intervals'
import * as files from './areas/files'
import * as plate from './areas/plate'
import * as race from './areas/race'
import * as tape from './areas/tape'
import * as dish from './areas/dish'
import * as extra from './areas/extra'
import * as swaps from './areas/swaps'
import * as muscleweeks from './areas/muscleweeks'
import * as fibre from './areas/fibre'
import type { base as sqBase, Translation } from './sq'
import type { TranslationOf } from './translate'

// Katalogu anglisht, britanik (SPEC §0.3a): Programme, yoghurt, litres; 17:00, 2,900, 62.5.
// Sentence case, pa pikëçuditje, si në shqip. Çelësat dhe parametrat ndjekin sq.ts.

const base: TranslationOf<typeof sqBase> = {
  'tab.today': 'Today',
  'tab.programme': 'Programme',
  'tab.food': 'Food',
  'tab.progress': 'Progress',
  'tab.body': 'Body',
  'tab.friends': 'Friends',
  'term.workout': 'Workout',
  'term.session': 'Session',
  'term.readiness': 'Readiness',
  'term.hitMacros': 'Hit your macros',
  'term.bodyBeat': 'Body beat',

  'shell.mainNav': 'Main',
  'shell.profile': 'Profile and settings',
  'shell.offline': 'No internet',
  'shell.offlineSaved': 'Changes are saved on the phone',
  'shell.offlinePending': { one: '{count} change waiting to sync', other: '{count} changes waiting to sync' },
  'shell.strip.rest': 'Rest',
  'shell.strip.open': 'Workout open',
  'shell.strip.minutes': '{count} min',
  'shell.strip.continue': 'Continue',
  'shell.strip.ariaRest': 'Rest, {time} left',
  'shell.strip.ariaMinutes': 'started {count} min ago',
  'notFound.title': 'This page does not exist',
  'notFound.text': 'The address does not lead to any screen in the app.',
  'notFound.action': 'Back to Today',
  'crash.title': 'Something went wrong',
  'crash.text': 'The screen could not open. Restart the app and try again.',
  'crash.action': 'Restart',
  'common.close': 'Close',
  'common.cancel': 'Cancel',
  'common.retry': 'Try again',
  'common.save': 'Save',
  'common.back': 'Back',
  'common.signOut': 'Sign out',

  'day.1': 'Monday',
  'day.2': 'Tuesday',
  'day.3': 'Wednesday',
  'day.4': 'Thursday',
  'day.5': 'Friday',
  'day.6': 'Saturday',
  'day.7': 'Sunday',
  'day.short.1': 'Mon',
  'day.short.2': 'Tue',
  'day.short.3': 'Wed',
  'day.short.4': 'Thu',
  'day.short.5': 'Fri',
  'day.short.6': 'Sat',
  'day.short.7': 'Sun',
  'form.time.earlier': '{label} {minutes} minutes earlier',
  'form.time.later': '{label} {minutes} minutes later',


  'body.backToProgress': 'Back to Progress',

  'body.front': 'Front',
  'body.back': 'Back',

  'auth.emailMissing': 'Enter your email.',
  'auth.passwordMissing': 'Enter your password.',
  'auth.wrongCredentials': 'The email or password is not correct.',
  'auth.notConfirmed': 'The account has not been confirmed yet.',
  'auth.tooManyAttempts': 'Too many attempts in a row. Wait a few minutes and try again.',
  'auth.offline': 'Signing in needs the internet. Connect and try again.',
  'auth.serverDown': 'The server is not responding. Try again shortly.',
  'auth.failed': 'Signing in did not work. Try again.',
  'auth.otherAccount': 'This is a different account. The phone holds the data of the current one: save a copy and sign out of it before signing in with this one.',

  'sync.syncing': 'Syncing',
  'sync.never': 'Not synced yet',
  'sync.justNow': 'just now',
  'sync.minutesAgo': '{minutes} min ago',
  'sync.hoursAgo': { one: '{count} hour ago', other: '{count} hours ago' },
  'sync.on': 'on {date} at {time}',
  'sync.signedOut': 'Your data is on the phone. Sign in so that it is also saved on the server.',
  'sync.rejected': {
    one: '{count} change was not accepted by the server. It stays on the phone.',
    other: '{count} changes were not accepted by the server. They stay on the phone.',
  },
  'sync.failed': 'Sync did not finish. It will try again by itself.',
  'sync.pending': { one: '{count} change waiting to be sent', other: '{count} changes waiting to be sent' },

  'sync.okTitle': 'Synced',
  'sync.offlineDetail': 'Changes are saved on the phone and sent when the connection is back.',
  'sync.errorTitle': 'Not synced',
  'sync.signedOutTitle': 'Sign in again',
  'sync.unreachableTitle': 'The server is not responding',
  'sync.unreachableDetail': 'Vrull works with the data on the phone; changes are sent when the server is back.',
  'sync.lastOk': 'Last synced {when}.',
  'sync.signIn': 'Sign in',
  'sync.signInText': 'With the same account as on this phone. The data on the phone stays.',

  'settings.title': 'Settings',
  'settings.profile': 'Profile',
  'settings.weightToday': 'Weight today',
  'settings.weight': 'Weight',
  'settings.byDay': 'varies by day',
  'settings.byDayLink': 'Varies by day. Change it in meal times',
  'settings.noWeight': 'No weight',
  'settings.trainingDays': 'Training days',
  'settings.schedule': 'Times',
  'settings.scheduleDetail': '{training} · wake {wake} · sleep {sleep}',
  'settings.appearanceRow': 'Appearance and language',
  'settings.theme': 'Theme',
  'settings.theme.oled': 'OLED',
  'settings.theme.dark': 'Night',
  'settings.theme.light': 'Day',
  'settings.background': 'Background',
  'settings.background.solid': 'Solid',
  'settings.background.speed_lines': 'Speed lines',
  'settings.language': 'Language',
  'settings.languageHint': 'Exercise names stay in English.',
  'settings.notifications': 'Notifications',
  'settings.reminders': 'Reminders',
  'settings.remindersOff': 'All off',
  'settings.remindersBlocked': 'Notifications are blocked on the phone',
  'settings.restTimer': 'Rest timer',
  'settings.batteryUnrestricted': 'Battery unrestricted',
  'settings.removeBatteryLimit': 'Remove battery restriction',
  'settings.accountGroup': 'Account and help',
  'settings.sync': 'Sync',
  'settings.syncNow': 'Sync now',
  'settings.export': 'Export your data',
  'settings.exportRow': 'Export and restore',
  'settings.exportRowDetail': 'In Account',
  'settings.exporting': 'Preparing',
  'settings.exportHint': 'The JSON copy holds every table, without photos and videos. Keep it somewhere off the phone.',
  'settings.exportFailed': 'The export did not finish. Try again.',
  'settings.version': 'Version',
  'settings.appVersion': 'Vrull {version}',
  'settings.checksItself': 'Checks by itself',
  'settings.sources': 'Sources and licences',
  'settings.signOut': 'Sign out',
  'settings.signOutNote': 'Signing out does not delete the data on the phone.',
  'settings.signOutText': 'Your data stays on the phone. Signing in again needs the internet.',
  'settings.signOutPending': 'Changes waiting to be sent go out after you sign in.',
  'settings.signOutNoServer': 'The phone has no connection to the server right now. If you sign out, you can get back in only when the server responds, or with a saved copy.',
  'settings.backToSettings': 'Back to Settings',

  'profile.weight': 'Weight',
  'profile.weightSaved': 'Saved as today’s measurement. Your weight history is in Progress.',
  'profile.weightSavedHere': 'Saved as today’s measurement.',
  'profile.weightInvalid': 'Enter a weight between {min} and {max} {unit}, e.g. {example}.',
  'profile.daysInvalid': 'Choose at least one training day.',
  'profile.daysHint': 'The programme order does not change: it moves on when you finish a workout.',
  'profile.trainingTime': 'Training time',
  'profile.wake': 'Wake',
  'profile.sleep': 'Sleep',
  'profile.saveFailed': 'The change was not saved. Try again.',

  'appearance.themeHint': 'OLED: true black. Night: softer. Day: light.',
  'appearance.backgroundHint': 'Both work with every theme. The lines only show in the background, never behind text.',

  'sources.program.use': 'The 12-week programme, the food and the supplements of the sample day.',
  'sources.program.license': 'Jim Stoppani, Bodybuilding.com. For personal use.',
  'sources.anatomy.use': 'The 3D muscle model in Body, simplified for the phone.',
  'sources.anatomy.license':
    'BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0 (version 4.0). Latissimus dorsi and rectus abdominis come from version 3.0, CC BY-SA 2.1 Japan, so the app’s model is shared under CC BY-SA 2.1 Japan.',
  'sources.exercises.use': 'The exercise library with primary and secondary muscles, and the exercise photos.',
  'sources.exercises.license': 'yuhonas/free-exercise-db, Unlicense (public domain).',
  'sources.food.title': 'The Vrull food list',
  'sources.food.summary': 'Version {version} · {count} foods. Values are per 100 g of edible portion and are never mixed between sources: every row comes from a single source, with its own licence. Carbohydrates are shown without fibre, as on labels.',
  'sources.food.names': 'Albanian names are translations from English; those nobody has checked show the English name alongside.',
  'sources.food.rows': '{count} foods',
  'sources.food.version': 'Version {version}',
  'sources.food.source': 'Source',
  'sources.food.license': 'Licence',
  'sources.other.title': 'Other sources',
  'sources.usda.use': 'The list’s foods from Foundation Foods, SR Legacy and FNDDS, and the macros of Jim’s template.',
  'sources.usda.license': 'Public domain (CC0 1.0): no attribution required; recommended citation:',
  'sources.usda.attribution': 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019. fdc.nal.usda.gov.',
  'sources.ciqual.use': 'The list’s foods from the French Ciqual 2025 table.',
  'sources.ciqual.license': 'Licence etalab 2.0 (Licence Ouverte 2.0): requires the source and the update date; does not suggest endorsement by Anses.',
  'sources.ciqual.attribution': 'Anses, Table de composition nutritionnelle des aliments Ciqual 2025, files of 2025-11-03 (published 2025-11-19). doi.org/10.57745/RDMHWY',
  'sources.cofid.use': 'The list’s foods from the UK CoFID 2021 table.',
  'sources.cofid.license': 'Open Government Licence v3.0, (c) Crown copyright.',
  'sources.cofid.attribution': 'Contains public sector information licensed under the Open Government Licence v3.0. McCance and Widdowson’s The Composition of Foods Integrated Dataset 2021, Public Health England, (c) Crown copyright 2021.',
  'sources.livsmedelsverket.use': 'The list’s foods from the Swedish Livsmedelsdatabasen.',
  'sources.livsmedelsverket.license': 'CC BY 4.0: the source must be stated; values were processed (rounding, macros limited to 100 g).',
  'sources.livsmedelsverket.attribution': 'The Swedish Food Agency (Livsmedelsverket), Livsmedelsdatabasen (Swedish Food Composition Database).',
  'sources.dishes.name': 'Albanian dishes',
  'sources.dishes.use': 'Albanian dishes: recipes from the sources named on each dish.',
  'sources.dishes.license': 'Each dish’s recipe has its own source (a cookbook, an institution, an author or an edited publication), linked on the dish’s page. Vrull works out the macros from the ingredients in the food list; a dish is marked “estimate” when the source does not give an amount.',
  'sources.off.use': 'Products with barcodes and their nutrition values, including those the group scans.',
  'sources.off.license': 'Data under the Open Database License (ODbL), (c) Open Food Facts contributors; products are kept unchanged.',
  'sources.off.attribution': 'Contains data from Open Food Facts, available under the Open Database License',
  'sources.fonts.use': 'The app’s typefaces.',
  'sources.openmeteo.use': 'The day’s highest temperature and the city search for the extra water in hot weather.',
  'sources.openmeteo.license': 'Open-Meteo.com, data CC BY 4.0 (https://open-meteo.com).',
  'sources.sawka.use': 'The rule for the extra water in hot weather (docs/research/uji-moti.md).',
  'sources.sawka.license': 'Sawka MN, Cheuvront SN, Carter R. Human water needs. Nutr Rev 2005;63:S30–9; IOM, Dietary Reference Intakes for Water, 2005.',
  'sources.fonts.license': 'Jeremy Tribby, SIL Open Font License 1.1.',

  'update.title': 'Update',
  'update.versionTitle': 'Version {version}',
  'update.ready': 'Version {version} is ready',
  'update.readyShort': '{version} is ready',
  'update.summary': 'You have {current}. Download: {size}.',
  'update.youHave': 'You have {version}.',
  'update.current': 'You have the latest version, {version}.',
  'update.whatsNew': 'What’s new',
  'update.earlier': 'From version {version}',
  'update.howItWorks': 'How it works',
  'update.stepDownload': 'Download',
  'update.stepDownloadIdle': 'Starts when you tap Update',
  'update.stepDownloadDone': 'Downloaded',
  'update.stepPermission': 'Android permission · first time only',
  'update.stepPermissionText': 'Android opens "Install unknown apps". Turn on "Allow from this source" and come back here.',
  'update.stepInstall': 'Install',
  'update.stepInstallText': 'On Android 12 and later, without a confirmation window. The app closes briefly and reopens from the update notification. Your data stays.',
  'update.update': 'Update',
  'update.allowInstall': 'Allow installing',
  'update.installing': 'Installing. The app closes briefly; open it again from the update notification.',
  'update.checkNow': 'Check now',
  'update.of': '{done} of {total}',
  'update.detail.available': 'See what’s new',
  'update.detail.permission': 'Allow installing from the app',
  'update.detail.downloading': 'Downloading · {percent}',
  'update.detail.installing': 'Installing',
  'update.detail.failed': 'The update did not finish',
  'update.detail.checking': 'Checking',
  'update.detail.current': 'Up to date',
  'update.failure.check': 'The check did not finish. Check your internet and try again.',
  'update.failure.download': 'The download did not finish. Check your internet and try again.',
  'update.failure.mismatch': 'The downloaded file does not match the version, so it was not installed. Try again.',
  'update.failure.install': 'Android did not install the update. Try again.',

  'ui.ai': 'Explained by AI',
  'ui.stepper.summary': { one: '{weight} {unit}, {count} rep', other: '{weight} {unit}, {count} reps' },
  'ui.stepper.labelled': '{label}: {summary}',
  'ui.stepper.repsUnit': { one: 'rep', other: 'reps' },
  'ui.stepper.lowerWeight': 'Decrease weight by {step} {unit}',
  'ui.stepper.raiseWeight': 'Increase weight by {step} {unit}',
  'ui.stepper.lowerReps': 'Decrease reps',
  'ui.stepper.raiseReps': 'Increase reps',
  'ui.stepper.editWeight': 'Type the weight, {weight} {unit}',
  'ui.stepper.editReps': 'Type the reps, {reps}',
  'ui.rir.legend': 'Reps in reserve (RIR)',
  'ui.rir.orMore': '{value} or more',
  'term.rir.name': 'RIR',
  'term.rir.ask': 'What is RIR?',
  'term.rir.text': 'Reps in reserve: how many more reps you could have done. RIR 2 means you could do two more reps before failing.',
  'term.e1rm.name': 'e1RM',
  'term.e1rm.ask': 'What is e1RM?',
  'term.e1rm.text': 'Estimated one-rep max. It is worked out from the weight, reps and RIR of a set, and shows how strong you are without testing a true max.',
  'ui.fact.title': 'Did you know?',
  'ui.fact.source': 'Source: {source}',
  'ui.fact.more': 'Learn more',
  'ui.progress.spoken': '{label}, {value} of {target} {unit}',
  'ui.progress.spokenOver': '{label}, {value} of {target} {unit}, over target',
  'ui.progress.over': 'over target',
  'ui.week.label': 'This week',
  'ui.week.today': 'Today, {day}',
  'ui.week.done': '{day}, done',
  'ui.week.rest': '{day}, rest day',
  'ui.week.planned': '{day}, workout',
  'ui.week.next': '{day}, next workout',
  'ui.week.missed': '{day}, missed',
  'ui.week.legend.done': 'Done',
  'ui.week.legend.missed': 'Missed',
  'ui.week.legend.planned': 'Workout',
  'ui.week.legend.rest': 'Rest',
  'ui.quickAdd.title': 'Quick add',
  'ui.quickAdd.label': 'In words: type what you ate',
  'ui.quickAdd.placeholder': 'e.g. 2 eggs and a slice of bread',
  'ui.quickAdd.photo': 'Photo of your meal',
  'ui.quickAdd.barcode': 'Scan barcode',
  'ui.quickAdd.aiLimit': 'This month’s limit has been reached',
}

export const en: Translation = {
  ...base,
  ...today.en,
  ...sot.en,
  ...session.en,
  ...programme.en,
  ...body.en,
  ...history.en,
  ...entry.en,
  ...domain.en,
  ...builder.en,
  ...videos.en,
  ...ai.en,
  ...music.en,
  ...notify.en,
  ...food.en,
  ...photos.en,
  ...progress.en,
  ...reminders.en,
  ...box.en,
  ...admin.en,
  ...achievements.en,
  ...week.en,
  ...checkin.en,
  ...readiness.en,
  ...lighter.en,
  ...daymode.en,
  ...foodday.en,
  ...friends.en,
  ...programs.en,
  ...mytraining.en,
  ...after.en,
  ...foodsearch.en,
  ...learn.en,
  ...shopping.en,
  ...superset.en,
  ...swap.en,
  ...cardio.en,
  ...account.en,
  ...profile.en,
  ...units.en,
  ...report.en,
  ...strength.en,
  ...habits.en,
  ...cycle.en,
  ...health.en,
  ...weather.en,
  ...watch.en,
  ...adminFoods.en,
  ...musicLocal.en,
  ...warmup.en,
  ...year.en,
  ...coach.en,
  ...widget.en,
  ...copy.en,
  ...phase.en,
  ...later.en,
  ...adapt.en,
  ...stage.en,
  ...goal.en,
  ...goalWeight.en,
  ...photoCamera.en,
  ...stretch.en,
  ...note.en,
  ...ownmeals.en,
  ...server.en,
  ...closeday.en,
  ...comeback.en,
  ...gym.en,
  ...rhythm.en,
  ...warmflow.en,
  ...bodytime.en,
  ...free.en,
  ...closing.en,
  ...pause.en,
  ...lightweek.en,
  ...intervals.en,
  ...files.en,
  ...plate.en,
  ...race.en,
  ...tape.en,
  ...dish.en,
  ...extra.en,
  ...swaps.en,
  ...muscleweeks.en,
  ...fibre.en,
}
