import type { Messages, TranslationOf } from '../translate'

// Kur ka rrjet, por serveri i Vrullit nuk përgjigjet (Vala 17, V180). Çelësat: 'server.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'server.noAnswer': 'Serveri nuk përgjigjet tani. Provo përsëri më vonë; pjesa tjetër punon në telefon.',
  'server.signedOut': 'Serveri nuk të njeh tani. Hyr përsëri te Cilësimet › Sinkronizimi.',
  'server.ai': 'Serveri nuk përgjigjet tani, ndaj leximi me AI pret. Pjesa tjetër punon në telefon.',
  'server.box': 'Ushqimi, uji dhe suplementet lexohen në telefon. Setet dhe pyetjet presin, sepse serveri nuk përgjigjet tani.',
  'server.boxFailed': 'Serveri nuk përgjigjet tani. Shkruaj ushqimin me sasinë, për shembull "200 g pulë", ose provo më vonë.',
  'server.label': 'Serveri nuk përgjigjet, ndaj AI-ja nuk e lexon dot etiketën. Plotësoje me dorë.',
  'server.explain': 'Serveri nuk përgjigjet tani: shpjegimi me AI pret. Udhëzuesi më sipër punon pa të.',
  'server.photo': 'Serveri nuk u përgjigj herën e fundit: fotoja me AI mund të presë.',
  'server.photoLimit': 'Fotoja me AI pret: kufiri i muajit u arrit.',
  'server.friends.title': 'Serveri nuk përgjigjet',
  'server.friends.text': 'Java e miqve lexohet nga serveri. Provo përsëri më vonë; stërvitjet dhe ushqimi yt janë në telefon.',
  'server.friends.cached': 'Serveri nuk përgjigjet. Kjo është java siç ishte më {date}.',
  'server.friends.signedOut': 'Java e miqve lexohet nga serveri, dhe ai nuk të njeh tani. Hyr me të njëjtën llogari; stërvitjet dhe ushqimi yt janë në telefon.',
  'server.friends.signedOutCached': 'Serveri nuk të njeh tani. Kjo është java siç ishte më {date}.',
  'server.friends.offlineCached': 'Pa internet. Kjo është java siç ishte më {date}.',
  'server.friends.reading': 'Po lexoj javën e re',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'server.noAnswer': 'The server isn’t answering right now. Try again later; everything else works on your phone.',
  'server.signedOut': 'The server doesn’t know you right now. Sign in again in Settings › Sync.',
  'server.ai': 'The server isn’t answering right now, so reading with AI has to wait. Everything else works on your phone.',
  'server.box': 'Food, water and supplements are read on your phone. Sets and questions wait, because the server isn’t answering right now.',
  'server.boxFailed': 'The server isn’t answering right now. Write the food with an amount, for example "200 g chicken", or try later.',
  'server.label': 'The server isn’t answering, so the AI can’t read the label. Fill it in by hand.',
  'server.explain': 'The server isn’t answering right now: the AI explanation has to wait. The guide above works without it.',
  'server.photo': 'The server didn’t answer last time: the AI photo may have to wait.',
  'server.photoLimit': 'AI photo has to wait: this month’s limit has been reached.',
  'server.friends.title': 'The server isn’t answering',
  'server.friends.text': 'The friends’ week is read from the server. Try again later; your workouts and food are on your phone.',
  'server.friends.cached': 'The server isn’t answering. This is the week as it was on {date}.',
  'server.friends.signedOut': 'The friends’ week is read from the server, and it doesn’t know you right now. Sign in with the same account; your workouts and food are on your phone.',
  'server.friends.signedOutCached': 'The server doesn’t know you right now. This is the week as it was on {date}.',
  'server.friends.offlineCached': 'Offline. This is the week as it was on {date}.',
  'server.friends.reading': 'Reading the new week',
}
