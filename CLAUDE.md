# Training Hub

App personal Android për palestrën (Shortcut to Size, ushqimi, matjet, modeli 3D). Një përdorues, funksionon pa internet, sinkronizon me Supabase.

## Burimet

- `docs/SPEC.md`: e vërteta për çfarë ndërtohet. Çdo ndryshim vendimi shkruhet aty.
- `docs/TICKETS.md`: radha e detyrave dhe kriteret e pranimit.
- `DESIGN.md`: sistemi i dizajnit Vrull (tokenat, temat, komponentët). Lexoje para se të shkruash UI. Komponentët në tri temat: faqja e brendshme `/dev/ds`.
- `GLOSSARY.md`: fjalori i domenit (bllok, stërvitje, seancë, slot, receta, gatim…). Emrat e rinj në UI, specifikim dhe kod ndjekin atë.
- `docs/agents/ORKESTRIMI.md`: si ndahet një etapë në valë me agjentët e `.claude/agents/` (modeli për çdo rol, brief-i, rishikimi, prova e Android-it, push-i). Lexoje para se të nisësh agjentë.
- `docs/MESIMET.md`: gabimet që kanë kushtuar kohë dhe rregulli që i shmang. Lexoje para një detyre; kur një gabim përsëritet ose një provë dështon jo për fajin e app-it, shto një rresht. Pas një dështimi përsërit vetëm pjesën që dështoi (skedarin e provës, pjesën e provës së Android-it), jo gjithçka.

## Komandat

- `npm run dev`: serveri lokal.
- `npm test`: Vitest (jsdom).
- `npm run lint`: oxlint + roja e dizajnit (`scripts/check-design.mjs`).
- `npm run build`: kontrolli i tipave + build.
- `node scripts/ds-screens.mjs <dosja>`: prova e pamjes së `/dev/ds` në 390 px me Chrome headless (pa scroll anësor, fontet pa rrjet, prekjet 44 px), shqip dhe anglisht, me pamjet e tri temave.
- `bash tools/live-check/build.sh`: build me Supabase të rremë dhe serveri lokal për provat live në 390 px; Chrome pa ekran me `tools/live-check/cdp.mjs` (README-ja aty).
- `npx cap sync android`: kopjon `dist` te projekti Android (`android/`). APK-ja dhe Release-i: `docs/INSTALL.md`, pika 6.
- `node tools/app-icon/build.mjs [--preview <dosja>]`: rikrijon ikonën e app-it, nisjen dhe `favicon.svg` nga shenja te `components/ui/logo.tsx`; skedarët që krijon nuk ndryshohen me dorë.
- `E2E_EMAIL=… E2E_PASSWORD=… npx vitest run src/data/sync.e2e.test.ts`: sinkronizimi kundrejt Supabase të vërtetë, me një përdorues prove të përkohshëm (pa këto, prova kapërcehet).

## Rregullat

- Teksti i UI në shqip, sentence case, pa emoji dhe pa pikëçuditje. Emrat e ushtrimeve mbeten në anglisht.
- Ngjyrat vijnë vetëm nga tokenat e Vrullit te `src/styles/globals.css` (vlerat e `tokens.json`; `src/styles/tokens.test.ts` i krahason dhe mat kontrastin ≥ 4,5:1 në çdo temë). Asnjë hex, `rgb()`, paletë Tailwind ose variant `dark:` në komponentë; `npm run lint` dhe testet i kapin.
- `ember` (prushi) është sfondi i veprimit kryesor të ekranit ("Fillo stërvitjen", "Ruaj setin", "Mbyll stërvitjen"), një për ekran, me tekst `on-ember`; në ditë të lodhura `sand`. Prushi si tekst, ikonë ose vijë e hollë është `ember-text`.
- Aliaset e v1 (`card`, `panel`, `brand`…) mbeten vetëm te skedarët e `LEGACY_FILES` te `scripts/check-design.mjs`: kur një ekran kalon te Vrull, hiqet nga lista; kod i ri përdor vetëm tokenat dhe komponentët e Vrullit.
- Teksti shkruhet në sentence case. Uppercase vjen vetëm nga stilet e titullit të ekranit dhe të numrit kryesor (`type-display-m`, `type-display-hero`, `type-display-xl`); titujt e kartave, etiketat dhe butonat mbeten në sentence case (V161). Numrat me `tabular-nums`.
- Çdo gjë që preket ka 44 px; ekranet kontrollohen në 390 px pa scroll anësor dhe në tri temat OLED, Natë, Ditë (OLED është parazgjedhja).
- Lokale-së-pari: asnjë ekran nuk pret rrjetin.
- Logjika pa UI (motori i programit, e1RM, ushqimi) ndërtohet me teste përpara kodit.
- Çdo varësi e re verifikohet para instalimit (burimi, mirëmbajtja, licenca).

## Struktura

- `src/components/ui`: komponentët e Vrullit (Button, Stepper, ListRow, StatTile, InsightCard, FactCard, ProgressBar, WeekStrip, TabBar, RirPicker, QuickAdd, ikonat), sipas modelit shadcn (cva + `cn`). Shtohen me dorë: `npx shadcn` mos u përdor, sepse mbishkruan tokenat te `globals.css`.
- `src/components/layout`: korniza (`app-shell.tsx`: tab-bar-i, rripi "Pa internet", sfondi), kreu i pesë ekraneve kryesore me butonin e profilit (`screen-header.tsx`), `BackHeader` (`page.tsx`), grupet e rreshtave, fleta, gjendja bosh (DESIGN.md › Korniza).
- `src/routes`: ekranet. `src/router.tsx`: rrugët; çdo rrugë brenda kornizës thotë tab-in aktiv me `handle: { tab }` (`null` = pa tab-bar). Tab-et: `/`, `/programi`, `/ushqimi`, `/progresi` (Trupi: `/progresi/trupi`), `/miqte`; Cilësimet: `/cilesimet`, `/cilesimet/pamja`, `/cilesimet/rikujtuesit`. `routes/gate.tsx` është i vetmi vend që vendos rrugën sipas fazës (hyrja, marrja e të dhënave, hapat e para, app-i).
- `src/components/forms`, `src/components/ui/field.tsx`: fushat dhe zgjedhja e ditëve (të v1, me tokenat e Vrullit).
- `src/lib`: logjika e përbashkët (tema, `cn`, butoni mbrapa).
- `src/program`: logjika e programit pa UI dhe pa bazë: motori (`engine.ts`), Shortcut to Size si të dhëna, biblioteka e ushtrimeve (`library.json`, nga `tools/exercise-library/build.mjs`), superset-et dhe raundi (`supersets.ts`, `session-progress.ts`), alternativat e "Vetëm sot" (`alternatives.ts`), shtrirjet jashtë bibliotekës (`stretches.ts`, `stretch-clock.ts`, V191).
- `src/widget`: widget-et "Vrull sot" dhe "Uji dhe proteina" (V155, V255; në Java të dy i rivizaton `HomeWidgetProvider.renderAll`) dhe shkurtoret e ikonës (V193): gjendja pa UI (`widget-state.ts`), veprimi → rruga (`widget-sync.ts`), lidhja me app-in te `routes/gate.tsx`.
- `src/today`: logjika e Sot pa UI: ritmi i ditës (pikat, flluska, lëvizja e vakteve), rrathët e story-ve, pikat e rripit të javës (§0.3f).
- `src/catalog`: Lista e Vrullit në telefon (V2-E3-27), pa rrjet: skedarët e app-it `data/foods-*.json` (nga `tools/food-catalog/app-file.mjs`), dekoduesi, ngarkimi (të zakonshmet menjëherë, pjesa tjetër një herë te Dexie `_catalog` me versionin), kërkimi pa UI (`search.ts`), porcionet shqip (`portion-sq.ts`), emrat shqip/anglisht (`names.ts`; ato jashtë të zakonshmeve nga `tools/food-catalog/names/sq.json` me `names.mjs`, V257), ilustrimet e ushqimeve (`food-icons.ts`) me rregullat ushqim → ikonë (`food-icon-map.ts`, V67) dhe burimet me licencat (`sources.ts`, faqja te Cilësimet › Burimet). Produktet e grupit: `src/data/products.ts`.
- `src/friends`: karta e mikut dhe kodi i ftesës, logjikë e pastër (`card.ts`); të dhënat te `src/data/friends.ts`, jashtë bazës lokale.
- `src/nutrition`: logjika e ushqimit pa UI: objektivat (Shtojca C), orari i vakteve (§13), shablloni i Jimit me makrot e ushqimeve.
- `src/reminders`: plani i rikujtuesve pa UI (§13); njoftimet në telefon: `lib/reminders-native.ts`.
- `src/update`: përditësimi brenda app-it pa UI (`updater.ts`); plugin-i native `AppUpdaterPlugin.java`, publikimi `scripts/publish-update.mjs` (SPEC §3b).
- `tools/anatomy`: pipeline-i i modelit 3D nga BodyParts3D (`public/anatomy/body.glb`); shikuesi: `components/body/body-model.tsx`, i ngarkuar me `lazy`.
- `src/data`: baza lokale (Dexie) dhe sinkronizimi. Ekranet lexojnë dhe shkruajnë vetëm përmes `store` nga `app-data.ts`; asnjë ekran nuk thërret Supabase direkt. `store.all` dhe `store.where` kthejnë rreshta nga kujtesa (`table-cache.ts`, V195): janë të përbashkët dhe nuk ndryshohen në vend (në prova janë të ngrirë). Programi dhe stërvitjet: `training.ts`; editori: `program-editor.ts`; ndërrimi "Vetëm sot": `session-swap.ts`; "Përshtate për sot": `adapt.ts` dhe `session-adapt.ts` (logjika te `src/program/adapt.ts`); kardio: `cardio.ts`; ushqimi: `nutrition.ts`; stërvitja e lirë: `free-session.ts`; pauza dhe java e lehtë: `pause.ts`, `light-week.ts`; gatimet: `dishes.ts`; importi: `workout-import.ts` (leximi i skedarit te `src/files`). Cilësimet e reja hyjnë te `user_settings.reminders`, një çelës i parë për çdo zë, me `store.patchKeys`; dy telefona bashkohen sipas fushës (`field-merge.ts`, V249). Një tabelë e re: migrim i ri, `TABLES` dhe `INDEXES` te `tables.ts` (testi i krahason me migrimet), dhe version i ri te `db.ts` kur ndryshojnë indekset.

## Tekstet në dy gjuhë

Tekstet e UI-së vijnë nga katalogu `src/i18n` (SPEC V22, §0.3a); ekranet që kanë mbetur kalojnë një nga një, me detyrën e secilit.

- Një tekst i ri: çelësi në shqip (burimi i çelësave, emri sipas vendit: `login.title`) dhe i njëjti çelës në anglishten britanike (Programme, yoghurt, litres). Zonat e Etapës 1 (Sot, seanca, programi, trupi, historiku, hyrja) kanë skedarin e tyre te `src/i18n/areas/`, me të dyja gjuhët; korniza dhe pjesa tjetër te `sq.ts` dhe `en.ts`. Zonë e re: skedar te `areas/`, i shtuar te `AREAS` dhe te bashkimet e `sq.ts`/`en.ts`. Tipet dhe `catalog.test.ts` kapin çelësin që mungon, parametrin ose çelësin e dyfishtë.
- Në komponentë: `const { t, fmt } = useI18n()` (`@/i18n/use-i18n`), që ndërrimi i gjuhës t'i rivizatojë; jashtë React-it: `currentI18n()` nga `@/i18n`.
- Parametrat: `'{count} sete'` me `t('x', { count })`. Një numër te parametri formatohet sipas gjuhës (62,5 / 62.5, 2 900 / 2,900); vitet dhe kodet jepen si tekst.
- Shumësi: mesazh me forma (`{ one, other }`, `'=0'`, `ordinal: true`), që rregullat e gjuhës zgjedhin formën.
- Numrat, njësitë, datat dhe orët me `fmt`: `fmt.unit(62.5, 'kg')` (hapësirë që nuk thyhet), `fmt.date(d)` ("e diel, 8 nëntor"), `fmt.time(d)` (24 orë). Chrome dhe WebView nuk e kanë shqipen në `Intl`; `format.ts` e plotëson.
- Emrat e ushtrimeve mbeten jashtë katalogut, në anglisht në të dyja gjuhët. Grupet e muskujve dhe emrat e Shortcut to Size (blloqet, ditët, që ruhen shqip në bazë) vijnë nga `@/i18n/domain` (`muscleName`, `programDayName`, `programBlockName`, `programWeekLabel`), jo nga çelësa të rinj te çdo zonë.
- Gjuha ruhet në telefon (`i18n/language.ts`) dhe te `user_settings.language` (`data/language.ts`), që sinkronizohet. Sfondi njësoj: `lib/background.ts` dhe `user_settings.background` (`data/background.ts`). Tema mbetet vetëm në telefon (`lib/theme.ts`), si te v1.
- Provat e një ekrani të kaluar kontrollojnë edhe anglishten: `language.set('en')`, dhe `language.set('sq')` në `afterEach`.
