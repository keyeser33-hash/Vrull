import { configure } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
// IndexedDB në memorie për testet e bazës lokale (Dexie).
import 'fake-indexeddb/auto'

// Pritjet e Testing Library (findBy*, waitFor) për gjithë provat, në një vend. Ekranet lexojnë nga
// IndexedDB në memorie dhe ngarkojnë modulet me import(): kur disa procese provash ecin njëherësh
// në të njëjtat bërthama, një lexim që zgjat 300 ms vetëm mund të zgjasë dhjetëra sekonda. Parazgjedhja
// 1 s dështonte herë pas here; një pritje e gjatë nuk e ngadalëson provën që kalon, sepse waitFor
// mbaron sapo kushti plotësohet. Koha e provës dhe e hook-ëve: `test.testTimeout` te vite.config.ts.
configure({ asyncUtilTimeout: 60_000 })

// jsdom nuk e ka `scrollIntoView`. Chrome i ri kthen një Promise prej tij: një efekt që e kthen atë (`() => el.scrollIntoView()`)
// e rrëzon ekranin kur mbyllet, sepse React e thërret si pastrim. Kështu e kap prova. (Provat me mjedis `node` s'kanë `Element`.)
if (typeof Element !== 'undefined') Element.prototype.scrollIntoView = () => Promise.resolve() as never
// jsdom nuk e ka `scrollTo` të dritares (seanca hap çdo pamje nga kreu, V217).
if (typeof window !== 'undefined') window.scrollTo = () => {}
