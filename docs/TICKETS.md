# Training Hub · Detyrat

Burimi: `docs/SPEC.md`. Çdo detyrë mbyllet kur kalojnë kriteret e pranimit. Logjika pa UI (TH-06, TH-07, TH-10, TH-14) ndërtohet me teste përpara kodit. Radha ndjek §17 të specifikimit. Detyrat me **D1** janë minimumi për ditën e parë në palestër.

| ID | Detyra | Varet nga | D1 |
|---|---|---|---|
| TH-01 | Skeleti i projektit dhe Omal UI v2 | – | D1 |
| TH-02 | Capacitor Android dhe APK nga GitHub Actions | TH-01 | D1 |
| TH-03 | Skema e Supabase, RLS, Auth, Storage | – | D1 |
| TH-04 | Ruajtja lokale dhe sinkronizimi | TH-01, TH-03 | D1 |
| TH-22 | Hyrja e parë | TH-03, TH-04 | D1 |
| TH-23 | Përditësimi brenda app-it | TH-02, TH-03 | |
| TH-05 | Spike 3D: pipeline-i i modelit dhe shikuesi minimal | TH-01 | |
| TH-06 | Motori i programit | TH-01 | D1 |
| TH-07 | Shortcut to Size, Java 0 dhe biblioteka e ushtrimeve | TH-06 | D1 |
| TH-08 | Ekrani "Sot" dhe seanca e stërvitjes | TH-04, TH-07 | D1 |
| TH-09 | Timer-i i pushimit me njoftim native | TH-02, TH-08 | D1 |
| TH-10 | e1RM, pesha e sugjeruar, rekordet | TH-08 | D1 |
| TH-11 | Editori i programeve | TH-06, TH-07 | |
| TH-12 | Matjet dhe fotot e progresit | TH-04 | |
| TH-13 | Grafikët e progresit | TH-10, TH-12 | |
| TH-14 | Objektivat e ushqimit dhe ditari bazë | TH-04 | |
| TH-15 | Open Food Facts me barkod, USDA përmes Edge Function | TH-14 | |
| TH-16 | Recetat, shablloni i Jimit, zëvendësimet | TH-14, TH-15 | |
| TH-17 | Suplementet | TH-14 | |
| TH-18 | Rikujtuesit | TH-09, TH-16, TH-17 | |
| TH-19 | Modeli 3D: katër funksionet | TH-05, TH-10 | |
| TH-20 | Videot e YouTube | TH-07 | |
| TH-21 | QA në telefon dhe rishikimi përfundimtar | të gjitha | |

### v2 (SPEC §0)

Detyrat e çdo etape shkruhen këtu në fillim të saj, me kriteret e pranimit, nga seksionet e rishkruara të specifikimit.

| ID | Detyra | Varet nga |
|---|---|---|
| V2-D1 | Tri drejtime vizuale me emër dhe logo; përdoruesi zgjedh | – |
| V2-D2 | Sistemi i dizajnit i drejtimit të zgjedhur | V2-D1 |
| V2-D3 | Të gjitha ekranet e v2 në sistemin e ri | V2-D2 |
| V2-E1 | Etapa 1 (0.20.0): sistemi i ri, dy gjuhët, stërvitja, ndërtuesi, PDF me AI, videot e formës, 3D | V2-D3 |
| V2-E2 | Etapa 2 (0.21–0.23): objektivat personale, Plani im, uji, rikujtuesit e zgjuar, dita e humbur, suplementet e mia; kutia e AI-së dhe trajneri; motivimi, pamja e re dhe lëvizja | V2-E1 |
| V2-E3 | Etapa 3 (0.40.0): uji sipas motit, gjendja dhe gatishmëria, zakonet, Health Connect, raporti PDF | V2-E1 |
| V2-E4 | Etapa 4 (0.50.0): miqtë, ftesat, sfidat, ndarja, kartat | V2-E1 |
| V2-E5 | Etapa 5 (0.60.0): app-i në Galaxy Watch | V2-E3 |

### Etapa 1 · 0.20.0 (plani i 08.11.2026)

**Mënyra e punës.** Sesioni kryesor është orkestruesi: mban planin, ndan detyrat, rishikon çdo ndryshim dhe e bashkon te `main`. Çdo detyrë e bën një nënagjent në një `git worktree` më vete, në degën `e1/<ID>`, dhe kthen përmbledhjen me rezultatet e provave. Logjika pa UI ndërtohet me prova përpara kodit. Çdo varësi e re verifikohet para instalimit. Ekranet ndjekin kanavacën "Vrull · Ekranet" dhe sistemin e dizajnit Vrull (me "Rregullat e temave"). Nuk ka publikim deri te V2-E1-16; prova në emulator vetëm kur ndryshon pjesa native (E1-08, E1-12, E1-13) dhe në fund. Të dhënat e v1 në telefonin e përdoruesit duhet të kalojnë të paprekura në v2.

| ID | Detyra | Varet nga |
|---|---|---|
| V2-E1-01 | Sistemi Vrull në kod: tokenat, fontet, komponentët, roja e dizajnit | – |
| V2-E1-02 | Dy gjuhët: katalogu sq/en, formatet, zgjedhja te Cilësimet | – |
| V2-E1-03 | Spike muzika: kontrolli i app-it të muzikës dhe burimi i tempos | – |
| V2-E1-04 | Logjika e progresit: peshat e javës, pragu i rekordit, pesha pa e1RM, rregullat e programeve të tua | – |
| V2-E1-05 | Korniza: tab-et, kreu, Cilësimet, Pamja, temat, sfondet, migrimi i të dhënave të v1 | E1-01, E1-02 |
| V2-E1-06 | Sot | E1-05 |
| V2-E1-07 | Seanca: seti, pushimi, ushtrimet, mbyllja, rekordi | E1-05, E1-04 |
| V2-E1-08 | Seti nga njoftimi | E1-07 |
| V2-E1-09 | Programi: Shortcut to Size, ushtrimi, biblioteka, krijo ushtrim, peshat e javës | E1-05, E1-04 |
| V2-E1-10 | Ndërtuesi i programeve me shabllone dhe nivelet e slotit | E1-09 |
| V2-E1-11 | Importi i programit nga PDF me AI dhe kufiri mujor | E1-10 |
| V2-E1-12 | Muzika "Trupi në ritëm" | E1-03, E1-07, E1-14 |
| V2-E1-13 | Videot e formës | E1-07 |
| V2-E1-14 | Trupi 3D: ngjyrat e Vrullit, shtresat, sipas matjeve, shto matjen | E1-05 |
| V2-E1-15 | Historiku dhe seanca e kaluar, ndryshimi i një seti | E1-05 |
| V2-E1-16 | Lëshimi 0.20.0: rishikimi, provat, emulatori, publikimi | të gjitha |
| V2-E1-17 | Hyrja dhe emri Vrull: hyrja, marrja e të dhënave, hapat e parë, emri i app-it | E1-05 |
| V2-E1-18 | Pastrimi pas valës B: një burim për peshat e javës dhe kohëzgjatjen, emrat e përbashkët, fotot e ushtrimeve, ikona e app-it, provat nën ngarkesë | E1-06, E1-07, E1-09, E1-14, E1-15, E1-17 |

**Pas rishikimit të E1 (08.11.2026), për fillimin e Etapës 2.** Rishikimi në tri boshtet mbi pjesët me rrezik (native, të dhënat dhe sinkronizimi, Supabase, `src/lib`) u ndreq te 0.20.0: kufiri i AI-së me rezervim dhe kostoja e stream-it të ndërprerë (me prova, `program-import/handler.ts`), videot pa u lexuar të gjitha në kujtesë, id-ja e qëndrueshme e peshave të javës, "nuk u gjet" i tempos, gjuha te rikujtuesit, `onResume` një herë, kontrolli i tipeve të funksioneve te `npm run lint`. Mbeten, si detyrë e parë pastrimi e E2: një helper për `numberOrNull` (5 kopje) dhe `settingsRow` (5 kopje), një fabrikë për cilësimet e sinkronizuara (gjuha dhe sfondi), `describeSync` pa përdorues, `label` vetëm shqip te `weekWeightsView`, kopjet `follow()`/`text()` te `SessionMusic.java` dhe `MusicPlugin.java`, ngjyra `EMBER` nga `@color/notification_ember`, kodet e gabimeve të importit në një vend (`shared.ts`), një tip për `{ blockName, blockWeeks, week, run }`, `programmeHome` sipas fjalorit; prova e2e me Supabase për `week_weights`, `form_videos` dhe `ai_usage`.

## V2-E1-01 · Sistemi Vrull në kod

- `globals.css` me tokenat e Vrullit për OLED, Natë dhe Ditë (përfshirë `track`, `model-light`, `volume-1..3`), nga `tokens.json` i sistemit të dizajnit; asnjë token i Omal nuk mbetet.
- Barlow dhe Barlow Condensed të paketuara në app (OFL), që app-i të mos presë rrjetin.
- Komponentët e sistemit: Button (52 / 58 px), Stepper, ListRow, StatTile, InsightCard, FactCard, ProgressBar, WeekStrip, TabBar, RirPicker, QuickAdd; ikonat me vijë 2 px.
- `DESIGN.md` zëvendësohet nga rregullat e Vrullit; `CLAUDE.md` dhe `scripts/check-design.mjs` përditësohen (prushi në vend të amber-it, pa hex në komponentë).

**Pranimi:** `npm run build`, `npm test`, `npm run lint` kalojnë; një faqe e brendshme me komponentët në tri temat, me provë pamjeje në 390 px; kontrasti ≥ 4,5:1 në çdo temë.

## V2-E1-02 · Dy gjuhët

- Katalog sq/en, `t()` me çelësa, shqipja parazgjedhje; emrat e ushtrimeve mbeten në anglisht.
- Formatet me `Intl` sipas gjuhës: numrat, datat, njësitë me hapësirë që nuk thyhet; shumësi me rregullat e shumësit.
- Zgjedhja e gjuhës te Cilësimet; `lang` i faqes ndjek gjuhën. Termat sipas SPEC §0.3a (Gjuhët).

**Pranimi:** prova për formatet dhe shumësin në të dyja gjuhët; ndërrimi i gjuhës ndryshon tekstet pa rinisje.

## V2-E1-03 · Spike muzika

- Android 13+ (Galaxy): `NotificationListenerService` + `MediaSessionManager.getActiveSessions`; çfarë jep Spotify dhe YouTube Music (titulli, artisti, kohëzgjatja, pozicioni, play/pause/para/mbrapa, radha e këngëve).
- **Pyetja kryesore:** a mund të nxirret përpara "kënga e setit" kur app-i i muzikës nuk e jep radhën? Nëse jo: zgjidhja e ndershme (p.sh. Vrull sugjeron "Kalo te kënga e radhës, 136 BPM" dhe e bën vetëm me prekjen e përdoruesit).
- Burimi i tempos: kushtet, atribuimi, kufijtë, kostoja; "Prek ritmin" si rezervë.

**Pranimi:** `docs/research/muzika.md` me burimet; V29 te SPEC përditësohet me atë që del e mundur.

## V2-E1-04 · Logjika e progresit

- Peshat e javës së radhës sipas §7, që përdoruesi i pranon ose i ndryshon (V23); pesha pa e1RM = pesha e fundit; pragu i rekordit për peshën e zgjedhur.
- Rregullat e programeve të tua: pragu i RIR-së dhe shtesa e peshës, nivelet e slotit (gjithë programi, blloku, java).

**Pranimi:** prova me shembujt e kanavacës: Bench Press 62,5 × 12 → e1RM 87,5, rekord +1,5; Java 3 → 67,5 kg × 6–8; pulpat → pesha e fundit; 12 përsëritje si prag te 62,5 kg.

## V2-E1-05 · Korniza

- Tab-et Sot, Programi, Ushqimi, Progresi, Miqtë (Miqtë bosh deri te Etapa 4; Ushqimi i v1 në stilin e ri); butoni "Profili dhe cilësimet" te kreu.
- Cilësimet e reja: Pamja (OLED, Natë, Ditë; sfondi "I plotë" ose "Vija shpejtësie"), Gjuha, Përditësimi.
- Migrimi i të dhënave të v1 te v2 pa humbje (seancat, setet, matjet, ushqimi), me provë.

**Pranimi:** të gjitha ekranet e v1 hapen në sistemin e ri në tri temat; prova e migrimit kalon me një kopje të të dhënave të v1.

## V2-E1-06 · Sot

Sipas bordeve Sot dhe Sot · Ditë e lodhur (gjendja e ditës vjen në Etapën 3; deri atëherë vetëm pamja energjike). **Pranimi:** ekrani përputhet me bordin në 390 px dhe në tri temat.

## V2-E1-07 · Seanca

- Seti me numrat e mëdhenj, "Herën e kaluar", pragu i rekordit, rest-pause si segmente; pushimi 90 s me −15 / +15 dhe njoftim; lista e ushtrimeve; mbyllja me rekordet dhe lëvizjen e rekordit (me "lëvizje të reduktuar").
- Vendi për mini-player-in e muzikës (E1-12).

**Pranimi:** një seancë e plotë e Stërvitjes 1 regjistrohet pa internet dhe sinkronizohet; rekordi del në moment.

## V2-E1-08 · Seti nga njoftimi

Njoftimi i seancës me veprime: ruaj setin me peshën dhe përsëritjet e propozuara, ndrysho, kapërce pushimin; edhe në ekranin e kyçur. **Pranimi:** në emulator, një set i ruajtur nga njoftimi del te seanca dhe sinkronizohet.

## V2-E1-09 · Programi

Ekrani i programit me ditët e javës, faqja e ushtrimit (foto bardh e zi, grafiku i e1RM-së, historia, video), biblioteka me filtrat, "Krijo ushtrim", "Peshat e javës". **Pranimi:** përputhen me bordet; ushtrimi i krijuar përdoret në një program dhe numërohet te volumi.

## V2-E1-10 · Ndërtuesi i programeve

Programet e mia, ndërtimi nga shabllonet, redaktori i ditës me tërheqje, sloti me nivelet, rregulli i progresit; motori i programit i mbështet programet e përdoruesit (prova përpara kodit). **Pranimi:** një program Sipër/poshtë 4 ditë ndërtohet, stërvitet dhe progreson sipas rregullit.

## V2-E1-11 · PDF me AI

- Edge Function në Supabase që lexon PDF-në me AI; çelësi i AI-së është secret i Supabase që e shton përdoruesi (§19), kurrë në app.
- Ushtrimet e pasigurta pyeten (Po / alternativa / tjetër); drafti hapet te ndërtuesi.
- Kostoja ruhet për përdorues dhe muaj; te €10 AI ndalet deri në muajin tjetër (V25).

**Pranimi:** PDF-ja e Shortcut to Size kthehet në draft programi; kostoja e importit shfaqet dhe ruhet.

## V2-E1-12 · Muzika "Trupi në ritëm"

Sipas spike-ut E1-03: lidhja dhe leja, player-i, pushimi, dita e lodhur, "Prek ritmin", mini-player-i te seanca; trupi pulson me BPM-në, me "lëvizje të reduktuar". **Pranimi:** në emulator me një app muzike prove, kënga shfaqet, kontrollet punojnë dhe pulsi ndjek tempon.

## V2-E1-13 · Videot e formës

Regjistrimi nga seanca, ruajtja në telefon dhe në Supabase Storage (private, RLS), shikimi dhe fshirja; mesazhi kur afrohet kufiri i hapësirës (V27). **Pranimi:** një video ruhet pa internet dhe ngarkohet kur kthehet rrjeti; vetëm pronari e sheh.

## V2-E1-14 · Trupi 3D

Ngjyrat e Vrullit dhe drita nga `model-light`; volumi me `volume-1..3`; shtresat (muskujt e thellë, TH-19); trupi sipas matjeve; "Shto matjen". **Pranimi:** trupi duket njësoj si në bordet e tri temave; matja e re ndryshon trupin sipas matjeve.

## V2-E1-15 · Historiku

Historiku i seancave sipas javëve, seanca e kaluar me setet dhe rekordet, ndryshimi i një seti që rillogarit e1RM-në dhe rekordet. **Pranimi:** përputhet me bordet; ndryshimi i një seti sinkronizohet.

## V2-E1-17 · Hyrja dhe emri Vrull

Shtuar më 08.11.2026: hyrja dhe hapat e parë mbetën jashtë kornizës (E1-05) dhe pa detyrë. Sipas bordeve Hyrja · Hyr, Hapja, Gjuha dhe pesha, Ditët dhe oraret, Programi: hyrja (pa "Kam një kod ftese", që vjen me Etapën 4), marrja e të dhënave, katër hapat e parë me gjuhën te hapi 1; te "Zgjidh programin" Shortcut to Size, kurse "Ndërto timin" dhe "Importo nga PDF" shtohen kur të jenë gati E1-10 dhe E1-11. Emri Vrull kudo ku përdoruesi e sheh: emri i app-it në Android, njoftimi i përditësimit (në gjuhën e app-it), skedari i eksportit, hyrja; `appId` mbetet `al.traininghub.app`. **Pranimi:** përputhen me bordet në tri temat dhe në dy gjuhët; një përdorues i v1 hyn dhe i gjen të dhënat; një përdorues i ri kalon hapat e parë dhe nis te Java 0.

## V2-E1-18 · Pastrimi pas valës B

Shtuar më 08.11.2026, pas bashkimit të valës B. Pesha e javës e një sloti del nga një funksion i vetëm për Sot, seancën, Programin dhe njoftimin (E1-08); kohëzgjatja "~65 min" nga një formulë e vetme; tema e ditës ("Dita e gjoksit") dhe pajisjet te emrat e domenit; fotot e ushtrimeve (`ExercisePhoto`) kudo ku bordet i tregojnë (historiku, Sot, mbyllja e seancës); ikona e app-it, ikona e njoftimeve dhe favicon-i me shenjën e Vrullit; provat e ekraneve që dështojnë nën ngarkesë bëhen të qëndrueshme; kodi që mbeti pa përdorim hiqet. **Pranimi:** për të njëjtin slot, Sot, seanca dhe Programi tregojnë të njëjtën peshë dhe kohëzgjatje (provë); `npm test` i plotë kalon tri herë rresht.

## V2-E1-16 · Lëshimi 0.20.0

Rishikimi i kodit në tri boshtet, provat e plota dhe e2e me Supabase, prova në emulator me përditësimin v1 → v2 dhe të dhënat e v1, publikimi në app-releases dhe njoftimi i përditësimit brenda app-it. **Pranimi:** të gjitha kontrollet jeshile; përdoruesi e merr 0.20.0 nga app-i.

**Veprimet e përdoruesit për këtë etapë:** çelësi i AI-së si secret i Supabase (E1-11); instalimi i 0.20.0 dhe një seancë prove në telefon.

**Gjendja (08.11.2026):** 0.20.0 u publikua (GitHub Release dhe përditësimi brenda app-it, "Çfarë ka të re" nga `docs/whats-new/0.20.0.txt`), pas provës në emulator në të gjitha pjesët dhe rishikimit në tri boshtet (ndreqjet te "Pas rishikimit të E1"). Migrimet dhe RLS (133/133) në Supabase; funksionet `program-import` dhe `song-tempo` me JWT. Importi nga PDF u provua me çelësin e vërtetë dhe PDF-në e Shortcut to Size (08.11.2026, me përdorues prove të përkohshëm, i fshirë pas provës): 3 faza × 4 javë, 4 ditë me 9/10/7/8 slote, 67 ushtrime (29 të shënuara si të pasigurta për t'u parë), 86 s, €0,25, kostoja e ruajtur një herë. Mbeten te përdoruesi: çelësi `GETSONGBPM_API_KEY` si secret, lista `docs/PROVA-NE-TELEFON.md` në telefon, dhe (sipas dëshirës) titulli i Release-it v0.20.0 "Vrull 0.20.0" me dorë; workflow-i i jep titullin Vrull nga versioni tjetër.


### Etapa 2 · 0.21, 0.22, 0.23 (plani i 08.11.2026)

**Mënyra e punës.** Tri versione të vogla, secili me bordet e dizajnit para kodit: bordet → komentet e përdoruesit → kodi me prova përpara (logjika pa UI) → rishikimi në tri boshtet → prova në emulator vetëm për pjesët native që ndryshuan (`skip` për të tjerat) → pyetet përdoruesi → publikimi. Lexo `docs/MESIMET.md` para çdo detyre. Çdo tabelë e re: migrim, `TABLES`/`INDEXES`, version i ri te `db.ts`, RLS e provuar. Çdo veçori me AI provohet me të dhëna të vërteta para lëshimit. Muzika është në pauzë (V45).

| ID | Detyra | Varet nga |
|---|---|---|
| V2-E2-00 | Pastrimi i E1 (lista te "Pas rishikimit të E1") | – |
| V2-E2-01 | Bordet e dizajnit 0.21 | – |
| V2-E2-02 | Kalkulatori i objektivave (logjika) | – |
| V2-E2-03 | Faqja Objektivat dhe hapi te hapat e parë | E2-01, E2-02 |
| V2-E2-04 | Kontrolli javor | E2-02, E2-03 |
| V2-E2-05 | Plani im | E2-01, E2-02 |
| V2-E2-06 | Oraret e vakteve | E2-01, E2-05 |
| V2-E2-07 | Uji | E2-01 |
| V2-E2-08 | Rikujtuesit e zgjuar | E2-05, E2-06, E2-07 |
| V2-E2-09 | Dita e humbur | E2-01 |
| V2-E2-10 | Suplementet e mia dhe etiketa me AI | E2-01 |
| V2-E2-11 | Lëshimi 0.21.0 | E2-00 … E2-10 |
| V2-E2-12 | Bordet e dizajnit 0.22 | E2-11 |
| V2-E2-13 | Kutia e AI-së: ushqimi, uji, suplementet | E2-12 |
| V2-E2-14 | Kutia e AI-së: setet | E2-13 |
| V2-E2-15 | Trajneri | E2-13 |
| V2-E2-16 | Foto e ushqimit, makrot e shpejta, të fundit, të preferuarat, "Si dje" | E2-12 |
| V2-E2-17 | Kufiri i AI-së për person dhe Admini | E2-13 |
| V2-E2-18 | Lëshimi 0.22.0 | E2-12 … E2-17 |
| V2-E2-19 | Bordet e dizajnit 0.23 | E2-18 |
| V2-E2-20 | Qëllimet javore dhe "Mirë se u ktheve" | E2-19 |
| V2-E2-21 | Rekordet, përmbledhja e së dielës, distinktivët | E2-19, E2-20 |
| V2-E2-22 | Pamja e re: Sot, Ushqimi, Seanca, Progresi | E2-19 |
| V2-E2-23 | Lëvizja | E2-22 |
| V2-E2-24 | Lëshimi 0.23.0 | E2-19 … E2-23 |

### Etapa 3 · 0.40.0 (plani i 09.11.2026)

**Mënyra e punës.** Si Etapa 2: bordet → komentet e përdoruesit → kodi, me hapat dhe agjentët e `docs/agents/ORKESTRIMI.md` dhe retron e çdo vale (V49). Një publikim i vetëm në fund, 0.40.0 (V51): pjesët ndërtohen njëra pas tjetrës te `main` pa ndryshuar versionin. Vala e parë është gatishmëria (rregullat te SPEC §0.3d, bordet te faqja "0.24 · Gatishmëria"). Pastaj vijnë Mëso, Health Connect me ujin sipas motit dhe zakonet, dhe raporti PDF; tiketat e tyre shkruhen kur nisin bordet e tyre.

| ID | Detyra | Varet nga |
|---|---|---|
| V2-E3-01 | Bordet e dizajnit 0.24 | – |
| V2-E3-02 | Logjika e gatishmërisë (provat përpara): pikët, nivelet, seanca më e lehtë, shtyrja | E3-01 |
| V2-E3-03 | Të dhënat: migrimi `daily_states`, `TABLES`/`INDEXES`, `db.ts`, `data/daily-state.ts` (skeleti i valës) | E3-01 |
| V2-E3-04 | Check-in-i: karta te Sot, katër pyetjet, gjumi, dhimbjet me figurën, "Jo sot", rikujtuesi | E3-02, E3-03 |
| V2-E3-05 | Pllaka "Gati" dhe fleta me pjesët dhe 14 ditët | E3-02, E3-03 |
| V2-E3-06 | Sugjerimi, seanca më e lehtë, "Shtyje për nesër", "Më e lehtë" te historiku | E3-02, E3-03 |
| V2-E3-07 | Pamja e ditës (rërë, lëvizja, tekstet) dhe "Pamja ndjek gjendjen" | E3-02 |
| V2-E3-08 | Bordet e Health Connect, ujit sipas motit, zakoneve dhe raportit PDF (Mëso: E3-12) | E3-01 |
| V2-E3-10 | Trupi 3D: drita, shkëlqimi dhe kamera e lirë (V53) | – |
| V2-E3-11 | Lëshimi 0.24.0: gatishmëria dhe Trupi 3D, më herët se 0.40.0 (V54) | E3-02 … E3-07, E3-10 |
| V2-E3-12 | Bordet e Mëso (V56, SPEC §0.3e) | – |
| V2-E3-13 | Paketa e fakteve: burimet, kontrolli, shqip dhe anglisht (provat e formës përpara) | E3-12 |
| V2-E3-14 | Të dhënat: migrimi `learn_events`, `TABLES`/`INDEXES`, `db.ts`, `data/learn.ts` (skeleti i valës) | E3-12 |
| V2-E3-15 | Logjika: fakti i ditës për çdo vend, kuizi i javës, vargu dhe arritja (provat përpara) | E3-13, E3-14 |
| V2-E3-16 | "A e dije?" te Sot, pushimi mes seteve dhe ushqimi, dhe cilësimi | E3-15 |
| V2-E3-17 | Faqja e ushtrimit dhe e pjatës, "Shpjegoje më shumë" | E3-13 |
| V2-E3-18 | Kuizi i së dielës dhe faqja Mëso te Progresi | E3-15 |
| V2-E3-19 | Sot i ri: bordet, pastaj kodi (V57, SPEC §0.3f): story-t, matësit e ditës, java me pika, fleta e ditës | E3-12 |
| V2-E3-20 | Bordet e seancës së re dhe të udhëzuesit të ushtrimit (V58, SPEC §0.3g) | – |
| V2-E3-21 | Udhëzuesi i 66 ushtrimeve të Shortcut to Size: burimet, tempo, sinjalet, kontrolli, shqip dhe anglisht (me paketën e fakteve, E3-13; del me 0.40.0) | E3-20 |
| V2-E3-22 | Seanca e re: tabela e seteve me rreshtin aktiv, ndryshimi i çdo seti, "Zhbëj", "Kontrollo setet" te mbyllja (provat përpara; 0.41.0) | E3-20 |
| V2-E3-23 | Lëvizja e ushtrimit nga dy fotot me tempon, fotot e dyta në app, videot YouTube të zgjedhura, "Filmo veten" (0.41.0) | E3-20, E3-21 |
| V2-E3-24 | Udhëzuesi i plotë i bibliotekës (689 ushtrime të tjera) në valë sipas grupit të muskujve, me videot, secila me version të ri (PLANI-UDHEZUESIT.md) | E3-21 |
| V2-E3-25 | Lëshimi 0.40.0 dhe 0.41.0 (gjithë Etapa 3) | të gjitha tiketat e Etapës 3 |
| V2-E3-26 | Bordet e Ushqimit të ri (V59, SPEC §0.3h) | – |
| V2-E3-27 | Lista e Vrullit (me V14 dhe faqet e Adminit të V31 për pjatat vendase): kontrolli i licencave, ndërtimi i listës nga burimet (me provat), tabelat `food_catalog` dhe `food_products` (migrimi SQL te përdoruesi), kopja në telefon me versionin dhe kërkimi pa internet | E3-26 |
| V2-E3-28 | Ushqimi i ri: rripi i suplementeve, vaktet si kartela, fusha "Çfarë hëngre?", kërkimi, sasia dhe shporta, etiketa e produktit, Plotëso makrot (provat përpara; 0.42.0) | E3-26, E3-27 |
| V2-E3-29 | Rregullimet e auditimit të 0.24.0: ora me 24 orë, faqja 404 dhe gabimi, uji 2,75 L, shembujt që duken si vlera, 0 kg te seanca, paketa e nisjes nën 800 kB, tekstet dhe "Kjo javë" (V60) | – |
| V2-E3-30 | Bordet e vendimeve të auditimit: kreu i nën-faqeve, tab-et e Progresit, arritjet me ikona, fillimi i stërvitjes dhe leja e njoftimeve, "Fillo" te dita e programit, Sipas matjeve bosh, Kutia bosh | – |
| V2-E3-31 | Ikonat dhe fotot e ushqimeve dhe të pjatave (V30), pas Listës së Vrullit | E3-27 |

## V2-E3-12 · Bordet e Mëso

Faqja "0.40 · Mëso" te kanavaca, në 390 px dhe në tri temat. Bordet:
- Sot me "A e dije?" në një ditë stërvitjeje;
- seanca, pushimi mes seteve me kartën;
- Ushqimi pas regjistrimit me kartën;
- faqja e ushtrimit me "Si punon", "Gabimet e zakonshme", "Pak histori" dhe "Shpjegoje më shumë";
- shpjegimi i AI-së me etiketën;
- faqja e pjatës;
- Sot të dielën me kartën e kuizit;
- një pyetje e kuizit pas përgjigjes;
- rezultati i kuizit me vargun;
- faqja Mëso te Progresi;
- Cilësimet me çelësin "A e dije?";
- një bord në anglisht.

Faktet e bordeve janë të vërteta, me burim të kontrolluar. Shënimi "Si ta komentosh" rendit vendimet që duhen miratuar. **Pranimi:** përdoruesi i miraton ose i komenton.

**Gjendja (15.11.2026, 02:20):** 12 bordet janë te faqja "0.40 · Mëso", me shënimin "Si ta komentosh" dhe 7 vendimet; presin komentet. I shkruan tre agjentë me Sonnet sipas brief-it të përbashkët me 8 faktet e kontrolluara (Stastny 2017, NASM, Iron Game History 1990, Schoenfeld 2016, Morton 2018, Lamon 2021, EFSA 2010, AramcoWorld 2024). Vendimi 6 (burimet e historisë dhe të prejardhjes) ndryshon §0.3e kur miratohet. Numrat e tavës së kosit janë vende-mbajtëse deri te lista vendase.

**Gjendja (15.11.2026, 02:30):** me kërkesën e përdoruesit kuizi u ribë si story (Instagram): hyrja, pyetja para përgjigjes, pyetja pas përgjigjes, rezultati (4 borde, 7 ekrane në rrjedhë). Bordet e kuizit u panë me built-in browser dhe u ndreqën pas pamjes; vendimi 4 te shënimi e përshkruan story-n.

**Gjendja (15.11.2026, 02:40):** me pyetjen e përdoruesit u shtua rreshti i katërt "Sot me story" (6 borde): rrathët e story-ve në krye të Sot-it ("Si ndihesh?", "A e dije?", mentori; të dielën "Java jote" dhe kuizi), gjendja e ditës si 5 story (4 pyetjet dhe gatishmëria me shembullin 54% të §0.3d) dhe "A e dije?" si story. Vendimi 8 te shënimi; ndryshon kartën e V50 dhe vendin e "A e dije?" te Sot (V56), ndaj pret miratimin. Bordet u panë me built-in browser dhe u ndreqën (vijat e shpejtësisë, shiriti i lëvizjes i fshehur, 6 orë si te shembulli).

**Gjendja (15.11.2026, 09:30), miratimi:** përdoruesi zgjodhi "Ushqimi tani": bordet e 0.42 miratohen siç janë, bashkë me bordet e auditimit (V2-E3-30). Ndërtimi në valë, një agjent pas tjetrit te repo-ja (izolimi me worktree u refuzua): 28a dita dhe fleta e vaktit, 28b kërkimi, sasia dhe shporta, 28c Plotëso makrot, 30 vendimet e auditimit; pastaj E3-27 (Lista e Vrullit, me SQL-në te përdoruesi). Skeleti: zonat `foodday` dhe `foodsearch`, `components/food/food-tile.tsx`.

**Gjendja (15.11.2026, 12:00), vala 1:** 28a (d88d201), 28b (22eea47) dhe 28c (37e17a0) te `main`, secila e parë live në 390 px me provat e plota. Rregullime të orkestruesit pas provës live: uji në dy rreshta, "Ndrysho listën" si lidhje, "Te" i dyfishtë te shporta, Plani im pa pluhurin e shënuar, dhe Plotëso makrot që mbush vetëm atë që nuk e sjell plani (SPEC §0.3h, AI-ja). SQL-ja e Listës së Vrullit (`food_catalog_versions`, `food_catalog`, `food_products`) iu dha përdoruesit; e provuar në Postgres 16 lokal. Mbetet: 30 (vendimet e auditimit), pastaj E3-27. Versioni nuk ndryshoi.

**Gjendja (15.11.2026), V2-E3-30:** shtatë vendimet e auditimit te `main` (c1f228a…c2745ec, një commit për pikë): kreu me një shigjetë dhe titull të madh (`BackHeader` me nëntitull; editori "Struktura" me datat e blloqeve), Progresi me një kre për katër tab-et, arritjet me ikona, fillimi i stërvitjes me "Po fillon" dhe fletën "Njoftimi i pushimit" (`?njoftimi=1`), "Fillo stërvitjen" vetëm te dita e radhës, "Sipas matjeve" bosh me modelin bazë dhe Kutia bosh me shembujt. Parë live në 390 px (OLED, shqip): pa scroll anësor, prekjet ≥ 44 px. Prova e Android-it: Trupi njihet nga adresa. Mbetet në telefon: leja e vërtetë e njoftimeve dhe kostoja për mesazh (konstante 0,001 €, e pamatur).

**Gjendja (15.11.2026), lëshimi 0.25.0:** përdoruesi tha "Po, nxirre tani" (V61). Versioni 0.25.0 me `docs/whats-new/0.25.0.txt` dhe pjesën 6 te `docs/PROVA-NE-TELEFON.md`. Pa migrime të reja te app-i (tabelat e Listës së Vrullit nuk përdoren ende nga app-i). Nisja 43714459487: prova e Android-it kaloi; puna `apk` nuk u nis nga faturimi i GitHub-it (annotation: "recent account payments have failed or your spending limit needs to be increased"). Pa tag dhe pa Release: telefonat nuk marrin asgjë. Pas rregullimit te GitHub › Billing & plans (ose pas rinisjes së minutave më 1 dhjetor), rinisen vetëm punët që ranë (`gh run rerun 43714459487 --failed`), pa përsëritur provën.

**Gjendja (15.11.2026, 22:30), lëshimi 0.26.0:** përdoruesi e bëri repo-n publike (Actions falas për repo-t publike) dhe tha "Kontrolloje tani". 0.25.0 nuk u publikua kurrë; 0.26.0 mban 0.25.0 plus V62 (programi dhe ushqimi si te PDF-ja). Para publikimit: pa çelësa në histori [V, kërkim me modele çelësash]; shembujt me 185 cm/88 kg te SPEC-u nuk thonë më "përdoruesi". Email-i i autorit mbetet te 30 commit-e të vjetra (rishkrimi i historisë vetëm me fjalën e përdoruesit). **Doli** [V]: nisja 43764491916 (prova e Android-it e gjelbër, APK-ja e nënshkruar, Release v0.26.0 me `TrainingHub-0.26.0.apk`, përditësimi brenda app-it i publikuar); CI 43764491901 e gjelbër.

## Vala 0.35 · Rregullimet e auditimit (V96–V99)

Auditimi i 04.12.2026 (katër lexues të pavarur dhe një validator mbi v0.34.0): 1 problem i rëndë dhe rreth 15 të mesme. Përdoruesi zgjodhi më 05.12.2026 valën me pikat 1–8 dhe 11–12; pikat 9–10 (dy telefona njëkohësisht) mbeten për më vonë. Dega `claude/project-thread-l2a51a`, katër ndërtues paralelë (ushqimi, stërvitja, gjuha, miqtë) në worktree.

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| "Zhvendos te dje" e fshihte vaktin | V96d | Ndërtuar: `nutritionDay` nuk lë asnjë regjistrim jashtë; `sameMealOn` te `meal-move.ts` |
| "U krye" te Mbyll ditën | V96a | Ndërtuar: kapërcen vaktet që u ka ardhur ora, "Zhbëj" te Ushqimi |
| Njoftimi i mbrëmjes "1 vakt pa shënuar" | V96b | Ndërtuar: `reminders/plan.ts` numëron vetëm vaktet deri te ora e rikujtuesit |
| Ditët e ushqimit 7 kundrejt 5 | V96c | Ndërtuar: `GOAL_DAYS` edhe te Progresi |
| Seancat e harruara | V97a | Ndërtuar: `closeForgottenSessions`, nisur nga Sot |
| Fushat e kuqe te "E bëra, po e shënoj" | V97c | Ndërtuar |
| "Vazhdo stërvitjen" e ngadaltë | V97d | Ndërtuar: `activePointer`; live 0,15 s (auditimi: 7–11 s) |
| "Java 0" dhe "java 1 nga 13" | V97b | Ndërtuar: `programProgress` dhe `activeProgramHome` pa Javën 0 |
| Anglishtja dhe RIR/e1RM pa shpjegim | V98 | Ndërtuar: emrat shqip vetëm, makrot me fjalë, `term-hint.tsx` |
| Heqja e një miku | V99a | Ndërtuar; migrimi `20261205120000_friend_removed.sql` pret përdoruesin (SQL Editor) |
| Karta e mikut e vjetër | V99b | Ndërtuar: `card-refresh.ts` pas sinkronizimit |

**Gjendja (05.12.2026, natë):** lint, 2 401 prova dhe build të gjelbra. Pamja live në 390 px (OLED, Ditë, anglisht): "Vazhdo stërvitjen" 146–152 ms, fushat neutrale, "?" i RIR-it 44 px, "U krye" me "Zhbëj", pa gabime në konsolë; dy gjetje të pamjes u ndreqën (Programi "java 1 nga 13", makrot që ndaheshin në dy rreshta). Rishikimi: aksi Standards/Spec dhe aksi Adversarial; të ndrequra: mbyllja e seancës së harruar vetëm nga Sot dhe pa kapërcim vetvetiu të seancës pa sete (P1 i "E bëra" për dje dhe §4), politikat kufizuese për shkrimet e të hequrit dhe kopja e grupit e fshirë, "U krye" pa vaktet që s'kanë ardhur dhe pa prekje të dyfishtë. Mbeten: (1) bërë më 06.12.2026: SQL e `friend_removed` u nis te SQL Editor (Chrome i përdoruesit; `apply_migration` u refuzua pesë herë, sepse pyetja e lejes nuk arrinte te përdoruesi) dhe u kontrollua me SELECT: RLS, 0 rreshta, 3 politikat e tabelës, 4 politikat kufizuese, `friend_is_removed`; këshilluesi i sigurisë jep paralajmërimin e pritur për funksionin security definer; (2) bërë: prova e Android-it 47581788748 e gjelbër (pa `kamera,muzika`); (3) [S] rikujtuesi i një vakti mund të vijë kur regjistrimi i tij i paplanifikuar del te ai vakt (vetëm pas ndryshimit me dorë të llojit të ditës); (4) [S] me dy telefona, seanca e harruar mund të mbyllet para se të vijnë setet e telefonit tjetër (pikat 9–10, të shtyra); (5) lëshimi pas pyetjes te përdoruesi.

**Lëshimi 0.35.0 (06.12.2026, 01:03):** "Po, lësho 0.35.0" i përdoruesit te karta e vendimit. SQL e `friend_removed` e nisur dhe e kontrolluar; CI dhe prova e Android-it të gjelbra te PR #8. `main` u çua përpara pa commit bashkimi dhe versioni u ngrit te 0.35.0.

## Vala 26–28 · Gjithçka që kishte mbetur (V227–V258)

Version 0.65.0 (SPEC §0.3ah), mbi 0.64.0, pa SQL dhe pa varësi të reja. Kërkesa e 27.12.2026: "bej plan qe ti ndertosh te gjitha ne detaje".

| Tiketi | Pjesa | Vendimi | Gjendja |
|---|---|---|---|
| W26-A | Karta e setit: shufra që ngarkohet, pajisjet, ritmi, receta "Kohë" | V227, V228 | Ndërtuar, rishikuar |
| W26-B | Ngrohja me hapa | V229 | Ndërtuar, rishikuar |
| W26-C | Trupi në kohë: gati për nesër, java që mbushet, Makina e kohës | V230 | Ndërtuar, rishikuar |
| W26-D | Stërvitja e lirë | V231 | Ndërtuar, rishikuar |
| W26-E | Mbyllja: muskujt e seancës, karta e rekordit, medaljet 3D | V232 | Ndërtuar, rishikuar |
| W27-A | Pauza dhe java e lehtë | V233, V234 | Ndërtuar, rishikuar |
| W27-B | Intervalet | V235 | Ndërtuar, rishikuar |
| W27-C | Skedarët: CSV, importi, programi si skedar | V236 | Ndërtuar, rishikuar |
| W27-D | Pjata, kopjimi i ditës, plani sipas ditës së javës | V237 | Ndërtuar, rishikuar |
| W27-E | Gara e javës, yndyra me shirit, xhiroja e kaluar | V238, V239 | Ndërtuar, rishikuar |
| W28-A | Gatimi | V240 | Ndërtuar, rishikuar |
| W28-B | Android: setet nga njoftimi, prekjet e widget-it, rikujtuesit, ora, pllaka e ujit | V247 | Ndërtuar, rishikuar |
| W28-C | Ndërrimi që mbahet mend, ngrohja e çdo muskuli të ftohtë | V243, V245 | Ndërtuar, rishikuar |
| W28-D | Setet për muskul ndër javë, fibra | V244, V246 | Ndërtuar, rishikuar |
| W28-E | Shto te stërvitja e sotme, "Bëje sot këtë" | V241, V242 | Ndërtuar, rishikuar |
| W28-F | Kutia dhe kërkimi | V248 | Ndërtuar, rishikuar |
| W28-G | Sinkronizimi, kopja, rekordet | V249 | Ndërtuar, rishikuar |
| W28-H | Tekste dhe pamje | V250 | Ndërtuar, rishikuar |
| W28-I | Seanca: setet, anulimi, pesha e nisjes, treguesi | V251 | Ndërtuar, rishikuar |
| W28-J | Ushqimi: doza, ndërrimet, zhvendosja, objektivat | V252 | Ndërtuar, rishikuar |
| W28-K | Programi, xhiroja, koha mes programeve | V253 | Ndërtuar, rishikuar |
| W28-L | 1RM me dorë, ushtrimet e mia, kërkimi i ushtrimeve | V254 | Ndërtuar, rishikuar |
| W29-A | Widget-i i vogël, pushimi te shiriti i gjendjes | V255, V256 | Ndërtuar, rishikuar |
| W29-B | Emrat shqip të Listës | V257 | E mbyllur (4 194 emra) |
| W29-C | Blerjet me përbërësit e gatimit, harta me javën e lehtë, njoftimi i kthimit | V258 | E mbyllur |
| W30-A | Gatimi dhe Kutia: një vlerë kudo | V259 | Ndërtuar, rishikuar |
| W30-B | Ushqimi: java, kopja, pjata, rikujtuesit | V260 | Ndërtuar, rishikuar |
| W30-C | Stërvitja: java e lehtë, pauza dhe e lira bashkë | V261 | Ndërtuar, rishikuar |
| W30-D | Progresi, intervalet, kopja dhe bashkimi | V262 | Ndërtuar, rishikuar |
| W31-A | Historiku me vite: emrat, kërkimi, muajt | V263 (a)–(c) | Ndërtuar, rishikuar |
| W31-B | Shpejtësia me shumë histori | V263 (d) | Ndërtuar, rishikuar |
| W32-A | Dy telefona, pa humbje | V264 | Në ndërtim |
| W32-B | Kutia, kërkimi dhe blerjet | V265 | Në ndërtim |
| W32-C | E njëjta orë dhe e njëjta stërvitje kudo | V266 | Në ndërtim |
| W32-D | Peshat dhe numrat e javëve të para | V267 | Në ndërtim |
| W32-E | Nis si të duash: pa program, pa pajisje | V268 | Në ndërtim |
| W32-F | Pesha e programit del vetëm nga programi | V269 | Në ndërtim |
| W32-G | Seanca kur ndryshon në mes | V270 | Në ndërtim |
| W32-H | Programi nga fillimi te fundi | V271 | Në ndërtim |
| W32-I | Importi nuk gjen ushtrim të gabuar | V272 | Në ndërtim |
| W32-J | Numrat e historisë pa program | V273 | Në ndërtim |
| W32-K | Ekranet me shkronja të mëdha dhe temën Ditë | V274 | Në ndërtim |
| W32-L | Shënimi pas palestrës dhe pesha në lb | V275 | Në ndërtim |

Gjetjet e kontrollit të 0.64 (27.12.2026): shtatë provues dhe lexues, dy verifikues; 71 gjetje, 64 të konfirmuara dhe të reja (S, F, P, G, C, N). Asnjë nga kthesa e vitit.

Kontrolli i 0.65 të bashkuar (27.12.2026): katër provues, tre verifikues; 35 gjetje (QF, QG, QT, QD), 33 të konfirmuara, 1 e dyfishtë, 1 me qëllim; dy ishin ndrequr ndërkohë (QF4, QG1).

## Vala 25 · Progresi që përgjigjet, dhe dita e parë (V218–V226)

Version 0.64.0 (SPEC §0.3ag), mbi Valën 24, pa SQL, pa varësi të reja dhe pa kod native. Numrat e gjetjeve (d5, a2…) janë te kontrolli i 0.60; f13 u rrëzua gjatë kontrollit.

| Tiketi | Pjesa | Vendimi | Gjetjet | Gjendja |
|---|---|---|---|---|
| W25-A | Forca: ushtrimet kryesore, ushtrimi nga Progresi, raporti mujor | V218 b–e, V219, V221 f | d5, d10, d12, d13, d14 | Ndërtuar, rishikuar |
| W25-B | Java, qëllimet, pesha dhe numrat e njëjtë | V218 a, V220, V221 a–e, V223 | d6, d7, d9, d11, a7, a11, g14 | Ndërtuar, rishikuar |
| W25-C | Fshirja nga historiku dhe zakonet | V222 | d3, d8 | Ndërtuar, rishikuar |
| W25-D | Hapat e parë dhe programet në dy gjuhë | V224 | a2, a3, a6, a10, a12 | Ndërtuar, rishikuar |
| W25-E | Cilësimet, Miqtë, njoftimet dhe fleta | V225 c, i–l | f4, f5, f7, f9, f14, g8 | Ndërtuar, rishikuar |
| W25-F | E njëjta pamje: zgjedhja, shkronjat e mëdha, shigjetat | V225 a, b, d–h | g5, g6, g9, g11, g12, g13, g14 | Ndërtuar, rishikuar |

Rishikimi: tre provues në app-in e ndërtuar dhe tre lexues të kodit gjetën 44 gjëra të konfirmuara, dy të rënda (numri i madh i Forcës lëvizte ±9% nga shkalla e përsëritjeve; një fshirje e ndalur në mes humbte sete). U ndreqën të gjitha në pesë pjesë (R1–R5), pastaj një kontroll i dytë.

Kontrolli i dytë (26.12.2026): dy provues dhe dy lexues mbi ndreqjet gjetën 34 gjëra të konfirmuara, një të rëndë: kur dy telefona ndryshonin të njëjtin program, treguesi mbetej te një ditë e hequr dhe Sot nuk hapej (më e vjetër se vala; V226). U ndreqën në pesë pjesë (F1–F5). Kontrolli i tretë mbi ndreqjet gjeti edhe shtatë, asnjë të rëndë, të ndrequra me provat e tyre. Prova e parë e plotë në Android: 12 nga 14 pjesë; te dy të tjerat skripti priste titullin e vjetër "Pamja" (app-i ishte në rregull).

**Lëshimi:** 0.62 dhe 0.63 dalin bashkë me 0.64, si një përditësim i vetëm ("Po, një përditësim i vetëm", 26.12.2026). `docs/whats-new/0.64.0.txt` i përmbledh të tria.

**Mbetet:** fleta "Të gjitha programet" te hapat e parë nuk rri te adresa (mbrapa kthen një hap); te "Sipas matjeve" me shkronja 130% në 360 px etiketat e modelit mbivendosen; kopjet e vjetra të Shortcut to Size (pa `template`) i mbajnë emrat shqip edhe në anglisht; receta me kohë te një ushtrim me përsëritje nuk ka kronometër; dy telefona që stërviten pa internet mund ta lënë treguesin te një stërvitje e bërë.

## Vala 24 · Stërvitja pa surpriza (V210–V217)

Version 0.63.0 (SPEC §0.3af), mbi Valën 23, pa SQL, pa varësi të reja dhe pa kod native. Numrat e gjetjeve (b5, e3…) janë te kontrolli i 0.60; b2 dhe b6 u mbyllën te Vala 22 (V196, V197).

| Tiketi | Pjesa | Vendimi | Gjetjet | Gjendja |
|---|---|---|---|---|
| W24-A | Kapërcimi që kthehet dhe faqja e stërvitjes së bërë | V210 | b5, e4, e10 | Ndërtuar, rishikuar |
| W24-B | Kronometri i seteve me kohë | V211 | b9, e6 | Ndërtuar, rishikuar |
| W24-C | Pesha e nisjes, "një dumbbell", "Peshat e javës" | V212, V213 | a4, a9, e11 | Ndërtuar, rishikuar |
| W24-D | Datat, java dhe ditët e humbura | V214 | a5, b13, e5, e8, e14 | Ndërtuar, rishikuar |
| W24-E | Ndërrimi i programit, editori dhe kërkimi i ushtrimeve | V215, V216 | e3, e7, e9, e12, e13 | Ndërtuar, rishikuar |
| W24-F | Seanca nuk lëviz dhe nuk kundërshton veten | V217 | b3, b4, b7, b8, b10, b11, b12 | Ndërtuar, rishikuar |

**Rishikimi:** tri raunde. I pari (tre provues në app, tre lexues të kodit) gjeti 57 gjetje, i dyti 19 të reja te vetë ndreqjet, i treti 12; të gjitha u mbyllën. Pesë faqe u panë në 390 px, në tri temat.

**Për më vonë:** një recetë "Kohë" e vënë me dorë te një ushtrim me përsëritje nuk ka kronometër; "Shtyje për nesër" ende e fshin një seancë të hapur pa sete (V210 e ruan kudo tjetër); dy telefona që stërviten pa internet mund ta lënë treguesin te një stërvitje e bërë.

## Vala 23 · Ushqimi që korrigjohet (V201–V209)

Version 0.62.0 (SPEC §0.3ae), mbi Valën 22, pa SQL, pa varësi të reja dhe pa kod native. Numrat e gjetjeve (c4, f2…) janë te kontrolli i 0.60.

| Tiketi | Pjesa | Vendimi | Gjetjet | Gjendja |
|---|---|---|---|---|
| W23-A | Fleta e vaktit: sasia, heqja, "vetëm sot" | V201, V202 | c2, c4 | Ndërtuar, rishikuar |
| W23-B | Uji, rikujtuesit dhe rreshtat e Cilësimeve | V203, V209 | c10, f1, f2, f3, f10, f12 | Ndërtuar, rishikuar |
| W23-C | Ushqimet e mia, Plani im, Plotëso makrot | V204, V205 | c3, c7, c9, c11, c12 | Ndërtuar, rishikuar |
| W23-D | Kutia dhe "Çfarë hëngre?" | V201, V206 | c5, c6, c13, f6, f8 | Ndërtuar, rishikuar |
| W23-E | Dita dhe ora: Ushqimi dhe Sot | V207, V208 | a8, a13, a14, c8, c14, g1, g2, g3, g4, g7, g10 | Ndërtuar, rishikuar |

## Vala 22 · I shpejtë dhe i saktë (V195–V200)

Dega `claude/project-thread-hgmf1d`, si PR, version 0.61.0 (SPEC §0.3ad), pa SQL dhe pa varësi të reja. Gjetjet e 0.60 dhe valët 0.62–0.64: dokumenti "Vrull 0.60: çfarë gjeta dhe katër valët e radhës".

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W22-0 | Tabelat në kujtesë; "Plani im" i shkruar bashkë | V195 | `data/table-cache.ts`, `data/db.ts`, `data/store.ts`, `data/app-data.ts`, `data/my-plan.ts`, `routes/workout-after.tsx` (+ provat) | Bërë |
| W22-1 | Peshat e javës dhe referenca e xhiros së dytë | V196 | `program/loads.ts`, `progress/week-weights.ts`, `routes/week-weights.tsx`, `data/programme.ts` (+ provat) | Bërë |
| W22-A | Suplementet jashtë vakteve | V198 | `nutrition/supplements.ts`, `data/nutrition.ts`, `reminders/plan.ts`, `components/food/{day-timeline,supplement-strip}.tsx`, `routes/ai-box.tsx` (+ provat) | Bërë |
| W22-B | "Ndrysho" te lista e seancës; matja ruan çfarë u prek | V197, V199 | `routes/session.tsx`, `routes/session-sheets.tsx`, `routes/body-measure.tsx`, `progress/measure-check.ts` (+ provat) | Bërë |
| W22-C | Progresi dhe Cilësimet pa zhvendosje | V200 | `components/layout/page-gate.tsx`, `routes/progress*.tsx`, `routes/settings*.tsx`, `data/week-now.ts` (+ provat) | Bërë |

**Rishikimi (25.12.2026):** katër lexues me nga një validues: 8 P2 dhe 8 P3; pastaj tre lexues mbi ndreqjet: 2 P2 dhe 5 P3; pastaj dy lexues mbi ndreqjet e fundit: 1 P1, 1 P2 dhe 2 P3. Të gjitha të ndrequra me provë. P1-ja: fleta e suplementeve e hapur nga njoftimi e rrëzonte Ushqimin kur mbyllej (MESIMET). Më të rëndësishmet: kujtesa e tabelave te Chrome e lexonte përsëri tërë tabelën pas çdo shkrimi, gjë që provat nuk e shihnin; "Pranuar" e ngrinte javën edhe kur stërvitja tjetër jepte pesha të reja; një prekje e dyfishtë mbi "Ruaj matjen" e kapërcente pyetjen; njoftimi i një suplementi jashtë vakteve nuk hapte asgjë; "pre workout" si emër suplementi humbiste pa fjalë.

Për më vonë: "Pesha sot" te Cilësimet nuk pyet për një numër të gabuar dhe ruan edhe vlerën e paprekur (vala 0.62); "1 scoop whey" lexohet ende vetëm nga AI-ja.

**Lëshimi 0.61.0 (26.12.2026, 03:41 UTC):** nisja 51885352395 nga `main` 950ed0a (PR #48), pas "Po, nxirre" të përdoruesit. Herën e parë prova e Android-it ra te "muzika" dhe "instalimi" vetëm sepse adb e humbi emulatorin tri herë; e njëjta nisje, e përsëritur një herë, kaloi. Release-i `v0.61.0` ka APK-në e telefonit dhe të orës; "Publiko përditësimin brenda app-it" del i kuq sa Supabase është i ndalur.

## Vala 21 · Shtrirja, fotoja me hijen dhe shkurtoret (V191–V194)

Dega `claude/project-thread-id7ng2`, si PR, version 0.60.0 (SPEC §0.3ac), pa SQL dhe pa varësi të reja. Zonat `stretch` dhe `photoCamera` te `src/i18n/areas/`; ekrani i ndezur: `lib/keep-awake.ts` dhe `KeepAwakePlugin.java`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W21-A | Shkurtoret te ikona | V193 | `res/xml/shortcuts.xml`, `ShortcutActivity.java`, `HomeWidgetPlugin.java`, `widget/widget-sync.ts`, `widget/use-home-widget.ts`, `scripts/android-smoke.mjs` (pjesa `shkurtoret`) (+ provat) | Bërë |
| W21-B | Kamera e fotove me hijen | V192 | `lib/form-camera.ts`, `progress/photo-compare.ts`, `routes/photo-camera.tsx`, `routes/photos.tsx`, zona `photoCamera`, `scripts/android-smoke.mjs` (pjesa `kamera`) (+ provat) | Bërë |
| W21-C | Shtrirja: lista, fotot, numërimi, shënimi | V191 | `program/stretches.ts`, `data/stretching.ts`, `routes/stretching.tsx`, `routes/session-summary.tsx`, `routes/program.tsx`, `tools/exercise-library/photos.mjs`, zona `stretch` (+ provat) | Bërë |
| W21-D | Risitë e versioneve të kapërcyera | V194 | `update/github-releases.ts`, `update/updater.ts`, `routes/app-update.tsx` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** tre lexues me nga një validues: 2 P2 dhe 9 P3, pastaj tre lexues mbi ndreqjet dhe V194: 6 P2 dhe 4 P3; të gjitha të ndrequra me provë. Më të rëndësishmet: "Fillo stërvitjen" i hapte seancën e djeshme kujt e kishte lënë hapur; "Shëno peshën" të nesërmen ruante te dita e djeshme; një stërvitje e mbyllur në telefonin tjetër mund të kalonte te dita e sotme; një përgjigje e ngadaltë e GitHub-it mund të humbte vetë versionin e ri. Mbetet: në anglisht shënimet e versioneve dalin shqip, si më parë.

**Lëshimi 0.60.0 (23.12.2026, 00:49):** PR #46 te `main` si 0da27e5, nisja 51188342329: prova e plotë e Android-it kaloi në përpjekjen e dytë (e para humbi emulatorin para pjesëve të app-it, MESIMET), `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra; mban edhe 0.59. "Publiko përditësimin brenda app-it" ra, sepse Supabase është i ndalur.

## Vala 20 · Synimet me datë dhe ngecja (V186–V190)

Dega `claude/project-thread-id7ng2`, si PR, version 0.59.0 (SPEC §0.3ab), pa SQL dhe pa varësi të reja. Zonat `goal` dhe `goalWeight` te `src/i18n/areas/`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W20-A | Logjika: ritmi me të njëjtin interval, data, ngecja, synimi i arritur | V186b, V187, V188 | `progress/strength-trend.ts`, `progress/exercise-goal.ts`, `data/exercise-goals.ts`, `data/set-ranges.ts` (+ provat) | Bërë |
| W20-B | Ekranet: faqja e ushtrimit, Forca, mbyllja, java | V186, V188 | `routes/exercise-goal.tsx`, `routes/exercise.tsx`, `routes/progress.tsx`, `routes/session-summary.tsx`, `routes/week-summary.tsx`, zona `goal` (+ provat) | Bërë |
| W20-C | Dyshemeja e kalorive, pastaj pesha e synuar | V189, V190 | `nutrition/calculator.ts`, `nutrition/weekly-check.ts`, `nutrition/goal-weight.ts`, `data/targets-profile.ts`, `data/weekly-check.ts`, `routes/nutrition-targets.tsx`, `routes/progress.tsx` (seksioni i peshës), `components/charts/trend-chart.tsx`, zona `goalWeight` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** dy raunde, 8 P2 dhe 15 P3 (pa P0 dhe P1), të ndrequra me provë. Më të rëndësishmet: kontrolli javor te dyshemeja u thoshte "Shto kalori" edhe atyre që humbnin me ritmin e zgjedhur; "forca nuk është rritur" dilte pas një pushimi; "+" pranë një numri që po shkruhej humbte.

**Lëshimi 0.59.0 (22.12.2026):** PR #45 te `main` si 75a0d04, nisja 51183272482: prova e plotë e Android-it, `npm test` dhe APK-të të gjelbra, por "Publiko Release-in" ra me 403, sepse ndërkohë te `main` ishte bashkuar 0.60.0 me një ndryshim te `.github/workflows` (MESIMET). 0.59 doli brenda 0.60.0.

## Vala 19 · Harta e programit, pasqyra e fazës dhe rezultati (V183–V185)

Dega `claude/project-thread-id7ng2`, si PR, version 0.58.0 (SPEC §0.3aa), pa SQL dhe pa varësi të reja. Zona `stage` te `src/i18n/areas/`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W19-A | Logjika: krahasimi i forcës dhe i trupit | V184b–d | `progress/stage-review.ts` (+ provat) | Bërë |
| W19-B | Harta, pasqyra dhe rezultati mbi bazën | V183–V185 | `data/programme-map.ts`, `forecastDates` te `data/programme.ts` (+ provat) | Bërë |
| W19-C | Ekrani i hartës | V183 | `routes/programme-map.tsx`, `routes/programme-format.ts`, `routes/program.tsx`, `router.tsx` (+ provat) | Bërë |
| W19-D | Pasqyra e fazës dhe rezultati, me hyrjet nga mbyllja, Sot dhe Programi | V184, V185 | `routes/stage-review.tsx`, `routes/session-summary.tsx`, `routes/today.tsx`, `routes/program.tsx` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** tre lexues me nga një validues: 8 P2 dhe 10 P3 (pa P0 dhe P1 pas validimit), të gjitha të ndrequra me provë përveç njërës, që është kufi i shkruar te SPEC (përshtatja mbetet në telefonin ku u bë). Më të rëndësishmet: rezultati i një programi të mbaruar humbte sapo nisje tjetrin; "Programe që të shkojnë" mund të propozonte një nën nivelin tënd; një matje e mesit të programit dilte si ndryshimi i gjithë periudhës; mbyllja e një programi që mbaron me deload nuk thuhej; një stërvitje e shënuar "dje" me kutinë i shtonte 32 orë kohës, edhe te Historiku dhe raporti i muajit.

**Lëshimi 0.58.0 (22.12.2026, 23:18):** PR #44 te `main` si 525bcf6, nisja 51176636987: prova e plotë e Android-it, `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra; mban edhe 0.57. "Publiko përditësimin brenda app-it" ra, sepse Supabase është i ndalur.

## Vala 18 · Përshtate për sot dhe shënimi i ushtrimit (V181, V182)

Dega `claude/project-thread-id7ng2`, si PR, version 0.57.0 (SPEC §0.3z), pa SQL dhe pa varësi të reja. Zonat `adapt` dhe `note` te `src/i18n/areas/`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W18-A | Logjika: çfarë ngarkon një ushtrim, zëvendësimet, koha | V181c–f | `program/joint-load.ts`, `program/adapt.ts` (+ provat) | Bërë |
| W18-B | Ruajtja te seanca, me "Vetëm sot", "Jo sot", peshat dhe njoftimin | V181g–j | `data/adapt.ts`, `data/session-adapt.ts`, `data/session-swap.ts`, `data/session-order.ts`, `todayPlan` te `data/training.ts`, `data/week-weights.ts` (+ provat) | Bërë |
| W18-C | Fleta te Sot dhe te seanca | V181a–b | `routes/adapt-sheet.tsx`, `routes/adapt-format.ts`, `routes/start-workout.tsx`, `routes/today.tsx`, `routes/session.tsx`, `routes/session-sheets.tsx`, zona `adapt` (+ provat) | Bërë |
| W18-D | Shënimi i ushtrimit | V182 | `routes/exercise-note.tsx`, `routes/session.tsx`, `routes/exercise.tsx`, `setExerciseNote` te `data/training.ts`, zona `note` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** katër lexues me nga një validues: 28 gjetje, pa P0 dhe P1 pas validimit; të gjitha P2-të dhe pothuajse të gjitha P3-të të ndrequra me provë. Më të rëndësishmet: një ushtrim i ndërruar për një vend që dhemb mund të mbante dështimin e planit; "pa pajisje" i jepte shpinës një ushtrim që kërkon stol; setet e një dite të përshtatur ndikonin peshën e javës tjetër dhe krahasimin e vëllimit; prekja e dytë mbi "Përshtate" ruante një set; shënimi që po shkruhej humbte kur një set ruhej nga njoftimi. Mbetet: minutat janë të përafërta (rrumbullakosen në 5), sepse vijnë nga pushimi dhe numri i seteve.

**Lëshimi 0.57.0 (22.12.2026):** PR #43 te `main` si 767dcff. Prova e Android-it ra dy herë te "muzika" (gabim i app-it, i ndrequr te 0.59), ndaj nuk pati Release më vete: doli brenda 0.58.0.

## Vala 17 · Ushqimi me fjalë, pa AI (V177–V180)

Dega `claude/project-thread-id7ng2`, si PR, version 0.56.0 (SPEC §0.3y), pa SQL dhe pa varësi të reja. Zonat `ownmeals` dhe `server` te `src/i18n/areas/`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W17-A | Kutia lexon në telefon | V177 | `nutrition/free-text.ts`, `data/ai-box.ts`, `routes/ai-box.tsx`, zona `box` (+ provat) | Bërë |
| W17-B | "Vaktet e mia" dhe "Si më parë" | V178, V179 | `data/own-meals.ts`, `data/quick-food.ts`, `components/food/own-meal-sheets.tsx`, `components/food/meal-sheet.tsx`, `routes/add-food.tsx`, zona `ownmeals` (+ provat) | Bërë |
| W17-C | Gjendja kur serveri nuk përgjigjet | V180 | `data/server-state.ts`, `components/layout/server-note.tsx`, `routes/use-friends.ts`, ekranet e Miqve, `data/friends.ts`, `app-data.ts`, zona `server` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** katër lexues me nga një validues: 2 P1, 11 P2 dhe rreth 20 P3, të gjitha të ndrequra me provë. P1: vakti dhe dita u ngjiteshin vetëm fjalëve pas tyre, ndaj "2 vezë dhe një fetë bukë në mëngjes" shkruhej në dy vakte dhe "… dje" te dita e sotme; dhe një numër pa njësi bëhej copa ("200 pulë" si 200 porcione). Tri nga P2-të: AI-ja e zëvendësonte vaktin e ruajtur me vlerësimin e vet, dy telefona pa rrjet bashkonin përmbajtjen e të njëjtit vakt, dhe kopja e Miqve e një jave të kaluar dilte si java e tanishme. Mbetet: një pyetje në të njëjtin mesazh me një vakt të ruajtur e çon të gjithë mesazhin te AI-ja; dhe te `field-merge.ts` një fshirje e vjetër lokale fiton ndaj një ruajtjeje më të re të serverit (vaktet e mia e shmangin me rresht të ri; tabelat e tjera duhen parë).

**Lëshimi 0.56.0 (22.12.2026, 21:44):** PR #42 te `main` si 7a751fb, nisja 51159371620: prova e plotë e Android-it, `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra. "Publiko përditësimin brenda app-it" ra sërish, sepse Supabase është i ndalur; telefoni e merr nga GitHub (V164).

## Vala 16 · Këshilla e drejtë, dita me një prekje (V168–V176)

Dega `claude/project-thread-id7ng2`, si PR, version 0.55.0 (SPEC §0.3x), pa SQL dhe pa varësi të reja. Skeleti: zonat `phase`, `later`, `closeday`, `comeback` te `src/i18n/areas/`, profili me gjashtë javë të dhënash (`tools/live-check/seed.mjs`).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W16-A | Pesha nga faza në fazë, krahasimi me të njëjtën gjë te mbyllja | V168, V169b–c | `program/loads.ts`, `progress/week-weights.ts`, `progress/week-review.ts`, `progress/close-stats.ts`, `progress/coach-note.ts`, `data/week-weights.ts`, `data/coach-note.ts`, `sessionSummary` te `data/training.ts`, `routes/week-weights.tsx`, `routes/session-summary.tsx`, zona `phase` (+ provat) | Bërë |
| W16-B | Seti nga pushimi me përsëritjet e vërteta, "Më vonë" dhe "Jo sot" | V169a, V170, V171 | `routes/session.tsx`, `routes/session-sheets.tsx`, `data/session-order.ts`, `trainingSnapshot` te `data/training.ts`, `program/session-progress.ts`, `lib/session-notification.ts`, zona `later` (+ provat), tekstet te prova e Android-it | Bërë |
| W16-C | "Krejt si në plan", kontrolli javor nga ditë të plota, porcionet | V172a–b, V173, V174 | `routes/close-day.tsx`, `nutrition/weekly-check.ts`, `data/weekly-check.ts`, `routes/weekly-check-card.tsx`, `routes/nutrition-targets.tsx`, `catalog/search.ts` dhe porcionet, zona `closeday` (+ provat) | Bërë |
| W16-D | Radha te Sot, rikujtuesit që çojnë ku duhet | V172c, V175, V176 | `routes/today.tsx`, `routes/day-rhythm.tsx`, faqja e stërvitjes te `routes/program.tsx`, `data/friends.ts`, `reminders/plan.ts`, `data/reminders.ts`, `data/reminder-actions.ts`, `lib/reminder-open.ts`, `RemindersPlugin.java`, `ReminderNotifier.java`, zona `comeback` (+ provat), pjesa `rikujtuesit` te prova e Android-it | Bërë |

**Rishikimi (22.12.2026):** katër lexues me nga një validues: 2 P1, 8 P2 dhe 11 P3. Të gjitha P1 dhe P2 u ndreqën me provë, dhe P3-të përveç dyve. P1: pesha e fazës së re dilte mbi forcën e tanishme pas një dëmtimi ose pushimi (V168h), dhe porcionet e reja nuk arrinin te ushqimet që përdoruesi i kishte përdorur tashmë (V174, `PORTION_RULES`). Një lexim i dytë vetëm mbi ndreqjet gjeti edhe 2 P1, 3 P2 dhe 1 P3, të ndrequra me provë: drafti i një seti shkonte te ushtrimi i ndërruar me "Vetëm sot" ose pas "Zhbëj", dhe rënia e forcës gjykohej nga një set i vetëm i vjetër (V168h). Mbeten: volumi te mbyllja i një seance me "Jo sot" krahasohet me seancën e plotë; kutia e AI-së nuk e njeh "Jo sot".

**Lëshimi 0.55.0 (22.12.2026, 20:39):** PR #41 te `main` si 442f214, nisja 51146392682: prova e plotë e Android-it, `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra. "Publiko përditësimin brenda app-it" ra sërish, sepse Supabase është i ndalur; telefoni e merr nga GitHub (V164).

## Vala 15 · App që nuk varet nga serveri (V162–V167)

Dega `claude/project-thread-id7ng2`, si PR, version 0.54.0 (SPEC §0.3w), pa SQL. Skeleti: zona `copy` te `src/i18n/areas/` dhe `openFromCopy` te `app-data.ts`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W15-A | Pronari në telefon, sesioni `live`, hyrja përsëri te Cilësimet, rikthimi nga hyrja | V162, V163, V166 | `data/auth.ts`, `data/supabase.ts`, `data/sync.ts`, `data/phase.ts`, `data/app-data.ts`, `data/sync-status-text.ts`, `routes/gate.tsx`, `routes/login.tsx`, `routes/settings.tsx` (+ provat), pjesa e sesionit të skaduar te prova e Android-it | Bërë |
| W15-B | Përditësimet nga GitHub | V164 | `update/github-releases.ts`, `update/sources.ts` (+ prova), lidhja te `app-data.ts` (vetëm `updater`), `android-release.yml` (trupi i Release-it), `routes/settings-privacy.tsx`, imitimi te prova e Android-it | Bërë |
| W15-C | Kopja automatike | V165 | `data/auto-copy.ts` (+ prova), `lib/copy-files.ts`, `routes/settings-account.tsx`, `routes/restore-sheet.tsx`, zona `copy` | Bërë |
| W15-D | Dita e duhur te Shto ushqim, rinisja nga blloku i duhur | V167 | `routes/add-food.tsx`, `routes/close-day.tsx`, `routes/ai-box.tsx`, `components/food/ask-dock.tsx`, `components/food/meal-sheet.tsx`, `routes/today.tsx` (`ProgrammeCompleted`), `program/` (+ provat) | Bërë |

**Rishikimi (22.12.2026):** katër lexues dhe validimi i gjetjeve: 2 P1, 2 P2, 9 P3, të gjitha të ndrequra me provë. P1: fleta "Dil" nuk paralajmëronte kur sesioni mungonte (telefoni që 0.53 e kishte lënë pa token), dhe kopja e parë e bënte të kuqe kontrollin e gabimeve te prova e Android-it. Një lexim i dytë vetëm mbi ndreqjet gjeti edhe 5 P3, po ashtu të ndrequra. Prova në emulator nxori edhe një rast që kodi nuk e mbulonte: një server që e pranon lidhjen dhe hesht (kufijtë te V162).

**Lëshimi 0.54.0 (22.12.2026, 18:14):** PR #40 te `main` si 2a9b2a2, nisja 51114990993: prova e plotë e Android-it, `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra. "Publiko përditësimin brenda app-it" ra sërish, sepse Supabase është i ndalur. Instalohet një herë me dorë mbi 0.53.2; nga ky version përditësimet lexohen nga GitHub.

## Vala 14 · Shtesat e konceptit (V155–V161)

Dega `claude/project-thread-4inqzg`, si PR, version 0.53.2 (SPEC §0.3v; 0.53.0 dhe 0.53.1 nuk dolën, shih më poshtë), pa SQL. Skeleti: zonat `widget`, `warmup`, `year`, `coach` te `src/i18n/areas/` dhe rruga `progresi/viti/:year` me faqen bosh.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W14-A | Widget-i "Vrull sot" | V155 | `src/widget/` (+ prova), `lib/home-widget.ts`, `HomeWidgetProvider.java`, `HomeWidgetPlugin.java`, `HomeWidgetState.java`, `res/layout|xml|drawable` e widget-it, `AndroidManifest.xml`, `MainActivity.java`, `routes/gate.tsx` (vetëm thirrja), `REST_CHOICE_KEY` i eksportuar nga `routes/start-workout.tsx`, pjesa `widget` e provës së Android-it, zona `widget` | Bërë (PR #36) |
| W14-B | Ngrohja | V156 | `src/program/warmup.ts` (+ prova), komponenti i seancës për rreshtin dhe fletën, zona `warmup` | Bërë (PR #33) |
| W14-C | Viti yt në Vrull | V157 | `src/progress/year-review.ts` (+ prova), `data/year-review.ts`, `routes/year-review.tsx` (+ prova), `today/stories.ts`, `routes/today-stories.tsx`, rreshti te `routes/progress.tsx`, zona `year`; `share/year-card.ts` (+ prova), `routes/year-review-row.tsx`, `trainingWeeks` te `data/weekly-goals.ts` | Bërë (story, karta, rrethi, rreshti) |
| W14-D | Shënimi i trajnerit dhe medaljet | V158, V159 | `src/progress/coach-note.ts` (+ prova), `data/coach-note.ts` (+ prova; `sessionSummary` mbeti pa ndryshim), `progress/achievements.ts`, `routes/achievement-parts.tsx`, `routes/session-summary.tsx` (+ `session-summary-coach.test.tsx`), zonat `coach` dhe `achievements` | Bërë (PR #32); pamja në 390 px në OLED, Natë dhe Ditë, shqip dhe anglisht |
| W14-E | Rregullimet e dizajnit | V160 | `routes/today.tsx` dhe karta e javës së parë, `routes/nutrition.tsx`, karta e ditës te Programi, zonat `today`, `foodday`, `programme` | Bërë (sot, ushqimi, programi) |
| W14-F | Titujt në sentence case | V161 | `styles/globals.css`, `button-variants.ts`, klasat `uppercase` te ekranet, DESIGN.md, CLAUDE.md | Bërë |

**0.53.0 nuk doli (20.12.2026):** nisja 50615016153 nga `main` c1127b3: prova e Android-it e gjelbër, por `npm test` te hapi i APK-së ra te `session-strip.test.tsx` ("/seanca: nuk del pa tab-bar"). Shkaku: pa program aktiv `/seanca` kthen te Sot, ku rripi del me të drejtë; nën ngarkesë kthimi ndodhte para kontrollit. Prova tani kontrollon që seanca është jashtë kornizës te rrugët. Del si 0.53.1, pa ndryshim në app.

**0.53.1 nuk doli (20.12.2026):** nisja 50619351756 ra dy herë te prova e Android-it, te "instalimi", menjëherë pas "instalim i ri: hyrja në gjuhën e telefonit": adb tha "no devices/emulators found" ndërsa qemu jetonte. Dy nisje diagnostike nga `main` kaluan: "instalimi" vetëm (50626933906) dhe widget-i + "instalimi" (50629574506). Shkaku: adb humb emulatorin për një çast në nisjen e plotë, jo app-i. `scripts/android-smoke.mjs` tani bën një herë `adb reconnect` + `wait-for-device` dhe e përsërit komandën, me shënim te raporti. Del si 0.53.2.

**Lëshimi 0.53.2 (20.12.2026, 15:01):** nisja 50632639687 nga `main` 46c21ec: prova e plotë e Android-it, `npm test`, APK-të e telefonit dhe të orës dhe Release-i në GitHub të gjelbra. "Publiko përditësimin brenda app-it" ra, sepse projekti i Supabase-it është i ndalur; kjo e bëri të nevojshme Valën 15.

## Vala 13 · Lëmimi i gjendjeve bosh (V154)

Dega `claude/project-thread-4inqzg`, si PR, version 0.52.0 (SPEC §0.3u), pa SQL. Kontrolli live me llogari të re: Sot, Ushqimi, Shto ushqimin (edhe pa gjetje), Progresi, Historiku, Rekordet, Arritjet, Trupi, Programi, Miqtë; 0 scroll anësor.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W13-A | "Vazhdo stërvitjen" te Progresi bosh, "Krijo … si ushqim të ri" te kërkimi, titulli i rekordeve bosh | V154 | `routes/progress.tsx`, `routes/add-food.tsx`, `routes/records.tsx`, zonat `foodsearch` dhe `progress`, provat | Gati |

**Lëshimi 0.52.0 (17.12.2026, 14:25 UTC):** nisja 50070635230 nga `main` (PR #29). Prova e Android-it e gjelbër, Release-i `v0.52.0` me APK-në e telefonit dhe të orës. "Publiko përditësimin brenda app-it" ra sepse Supabase është në pauzë (shih 0.50.0); pas rindezjes rinisen punët e dështuara të kësaj nisjeje.

## Vala 12 · Rekordet personale (V153)

Dega `claude/project-thread-4inqzg`, si PR, version 0.51.0 (SPEC §0.3t), pa SQL. Karta e së hënës te Sot u la jashtë: V57 e zëvendësoi me rrethin "Java jote", që ekziston.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W12-A | Faqja e rekordeve personale dhe lidhja te Forca | V153 | `progress/record-board.ts` (+ prova), `data/progress.ts` (`personalRecordBoard`), `routes/records.tsx` (+ prova), `routes/progress.tsx`, `router.tsx`, zona `progress` (`records.*`) | Gati |

**Lëshimi 0.51.0 (17.12.2026, 13:38 UTC):** nisja 50061246909 nga `main` d51c0da (PR #28). Prova e Android-it e gjelbër, Release-i `v0.51.0` me APK-në e telefonit dhe të orës. "Publiko përditësimin brenda app-it" ra sërish sepse Supabase është në pauzë (shih 0.50.0); pas rindezjes rinisen punët e dështuara të kësaj nisjeje, që publikon 0.51.0.

## Vala 11 · Rrjedhat e përditshme si app-et më të mira (V148–V152)

Dega `claude/project-thread-4inqzg`, si PR, version 0.50.0 (SPEC §0.3s), pa SQL. Gjetjet vijnë nga krahasimi në Mobbin me Hevy, Fitbod, MacroFactor dhe Whoop (17.12.2026). Zgjedhjet e shijes i bëri Claude dhe ia tregon Andit pas lëshimit.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W11-A | Rripi i seancës së hapur mbi tab-bar-in, me pushimin | V148 | `components/layout/app-shell.tsx`, `components/layout/session-strip.tsx`, `lib/session-strip.ts`, `routes/ai-box-dock.tsx`, `components/food/ask-dock.tsx`, `data/training.ts` (`openSessionStrip`), `sq.ts`/`en.ts` (`shell.strip.*`) | Gati |
| W11-B | Vakti i radhës në krye të Ushqimit | V149 | `routes/nutrition.tsx`, `components/food/` (karta e vaktit të radhës, `DayTimeline`), zona `foodday` | Gati |
| W11-C | Sa mbetet gjatë shtimit të ushqimit | V150 | `routes/add-food.tsx`, logjika e mbetjes pa UI me prova, zona `foodsearch` | Gati |
| W11-D | Mbyllja e seancës si festë: numri i stërvitjes dhe volumi me krahasimin | V151 | `routes/session-summary.tsx`, `data/training.ts` (`sessionSummary`) ose logjikë pa UI me prova, zona `session` | Gati |
| W11-E | Hapat e parë: objektivat te Sot, teksti i ditëve | V152 | `routes/onboarding.tsx`, `src/data/onboarding*` ose leximi i Sot, zona `entry` | Gati |

**Ndërtimi:** katër `vrull-builder` paralelë në worktree-t e krijuara nga orkestruesi (/home/user/w11a–d), C dhe E bashkë; të katër punuan te worktree-ja e vet. Bashkimet pa konflikt.

**Rishikimi (Standards + Spec, një lexues):** 0 P0, 0 P1, 2 P2, 4 P3. Të ndrequra: "Vazhdo" me `ember-text` mbi `surface-2` jepte 4,43:1 në Ditë (rripi tani mbi `surface`); prova e dytë e "Fillo programin" pas një gabimi krijonte program dyfish nga shablloni (tani ripërdoret); krahasimi i volumit kapërcen seancën e mëparshme pa sete me peshë dhe nuk krahason seanca pa ditë programi (me prova). Të pranuara: `sessionSummary` lexon të gjitha seancat dhe setet (një herë në mbyllje); me dy seanca të hapura rripi merr më të fundit.

**Prova live (17.12.2026, 390 × 844):** hapat e parë me "Të miat" → Sot 3 120 kcal / 176 g që në hapjen e parë (para: 3 988 / 361 g); Ushqimi "Si në plan" 629–681 px, fusha nga 697 px; Shto te Dreka "Mbeten 3 120 kcal · 176 g proteinë" → "Mbeten 2 233 …" pas "+ Të gjitha"; rripi te Ushqimi, Sot dhe Progresi, me "Pushimi 1:21" nga timer-i, në OLED, Natë dhe Ditë; mbyllja "Stërvitja jote e parë", "Volumi, kg 2 200", "Hera e parë me këtë ditë"; pa scroll anësor, pa gabime në konsolë. Provat: 3 322 + 3 të reja, të gjelbra.

**Lëshimi 0.50.0 (17.12.2026, 12:44 UTC):** nisja 50052148164 nga `main` 5004c4a (PR #27). CI ra një herë te një provë e `onboarding.test.tsx` (kthimi lb → kg pa pritje, MESIMET), u ndreq para bashkimit. Prova e plotë e Android-it e gjelbër, Release-i `v0.50.0` me APK-në e telefonit dhe të orës. Hapi "Publiko përditësimin brenda app-it" ra me "fetch failed": projekti i Supabase ishte në pauzë (plani falas, pa trafik prej ~10.12) dhe rindezja nga Claude u refuzua nga kufiri i 2 projekteve falas aktive të llogarisë. Mbetet: Andi liron një vend dhe rindez projektin, pastaj rinisen punët e dështuara të asaj nisjeje (hapi i Release-it e pranon tag-un ekzistues).

## Vala 10 · Lëmimi pas kontrollit (V143–V147)

Dega `claude/project-thread-un1rli`, si PR, version 0.49.0 (SPEC §0.3r). Gjetjet vijnë nga kontrolli faqe për faqe pas 0.48.1 (10.12.2026). Zgjedhjet e shijes i bëri Claude dhe ia tregon Andit pas lëshimit. SQL: `20261212090000_measurements_key.sql` para lëshimit (i nisur më 10.12.2026 me lidhësin e Supabase dhe i kontrolluar me SELECT: `UNIQUE (user_id, id)` pranë `PRIMARY KEY (id)`), `20261212100000_measurements_pk.sql` pas tij.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W10-A | Sot dhe java e parë: butoni mbi kutinë e AI-së, pa kërcime, 60% e ushqimit, dita e hapave të parë, "sot, kur të mundesh" | V143 | `routes/today*.tsx`, `routes/training-time.tsx`, `components/ui/story-row.tsx`, `progress/weekly-goals.ts`, `today/first-week.ts` | Gati |
| W10-B | Programi dhe stërvitja: "Si ecën", "E bëra, po e shënoj", koha te Struktura, programi aktiv, pushimi, ushtrimi i "Vetëm sot" | V144 | `program/template-facts.ts`, `routes/program-detail.tsx`, `data/workout-after.ts`, `data/program-editor.ts`, `routes/session*.tsx`, `data/learn.ts`, `data/training.ts` | Gati |
| W10-C | Ushqimi dhe progresi: mesatarja, koha me njësi, "Pa ndryshim", kufijtë e porcioneve, suplementi, emri i vaktit, emri i seancës, kardio | V145 | `data/body.ts`, `nutrition/fill-macros.ts`, `nutrition/my-plan.ts`, `i18n/domain.ts` (`mealName`), `routes/week-summary.tsx`, `routes/progress.tsx`, `components/food/supplement-strip.tsx`, `data/cardio.ts`, `data/history.ts` | Gati |
| W10-D | Lëmimi i pamjes: 44 px, sentence case, Trupi, Mbyll ditën, qëllimi te hapat e parë | V146 | `routes/program-library.tsx`, `routes/friend-challenges.tsx`, `components/layout/progress-tabs.tsx`, `routes/close-day.tsx`, provat e hapave të parë | Gati |
| W10-E | Privatësia e matjeve (çelësi `(user_id, id)`) dhe rreshti i fshirë që kthehet me kolonat e pastruara | V147 | `supabase/migrations/20261212*`, `data/remote-supabase.ts`, `data/field-merge.ts`, `data/sync.ts` | Gati; hapi 2 i SQL-së pas lëshimit |

**Ndërtimi:** katër `vrull-builder` paralelë (A–D), E nga orkestruesi. Tre nga katër punuan te repo-ja kryesore në vend të worktree-ve (MESIMET › Mënyra e punës me agjentë). Pika 20 (qëllimi te hapat e parë) ishte tashmë e ndërtuar që nga V102: u shtua vetëm prova. "Vetëm sot" e shtonte tashmë ushtrimin te `exercises`: tani kalon përmes `swapExerciseToday`, me provë.

**Rishikimi në tri akse (Standards, Spec, Adversarial; vetëm Claude):** 0 P0, 1 P1, 4 P2, rreth 12 P3. Të ndrequra me provë që bie pa ndreqjen: pluhuri i planit (lugë, pa suplementin) kalonte kufirin e 2 lugëve te "Plotëso makrot" (P1; tani `isPowderUnit` dhe kufijtë e përbashkët me Planin tim); rreshti i kthyer nga fshirja mbishkruante fushat që telefoni tjetër ndryshoi para fshirjes (tani vetëm kolonat që fshirja pastron, `SCRUBBED_ON_DELETE`); "Mëngjesi 1" mbetej te Mbyll ditën, ritmi i Sot, Plani im, oraret, kutia e AI-së, shporta dhe njoftimi "U shtua"; kardio pas mesnate të hënën te Historiku; "Pa ndryshim" pa provë; grupi i vetëm i suplementeve mbetej i hapur pas "U morën të gjitha". Pas pamjes live: "5:59 orë" te Java u mbyll thyhej në dy rreshta (tani njësia e vogël pranë numrit, si te Historiku). Të pranuara: rrumbullakimi poshtë vlen edhe për ujin te qëllimet; vargu i javëve mund të rritet kur dita e nisjes ka stërvitje; Sot pret fontet deri në 1,5 s para vizatimit të parë (lokale, pa rrjet).

**Prova live (11.12.2026, 390 × 844):** butoni "Fillo stërvitjen" 625,8–677,8 px, kutia e AI-së nga 699 px, në OLED, Natë dhe Ditë, shqip dhe anglisht. 62 faqe në Natë/shqip dhe Ditë/anglisht: pa scroll anësor, pa gabime në konsolë, pa tekst shqip në anglisht, prekjet nën 44 px vetëm te butonat `sr-only` të ritmit dhe te fushat e skedarëve. Çipat e Programeve 44 × 44, Sfidat 1–7 dhe zgjedhjet me shkronjë të madhe, Mbyll ditën 2 × 2, "Mëngjesi" pa numër, "Rekord i ri" poshtë rrethit të pushimit. Provat: 3 279 të gjelbra.

**Lëshimi 0.49.0 (11.12.2026, 07:34 UTC):** nisja 48676613407 nga `main` 0dc825a (PR #24). Prova e Android-it ra dy herë pa faj të app-it: në 23:57 te pjesa e v1 (v1 0.16.0 nuk ka "Vakti i radhës" nga 23:31 deri në mesnatë; skripti u ndreq te PR #25, MESIMET) dhe në 00:35 te "navigimi", kur emulatori i GitHub-it u fik ("no devices/emulators found"). Rinisja e tretë u bë me "Po, rinise" të Andit te karta e vendimit dhe kaloi e gjitha; Release-i ka APK-në e telefonit dhe të orës.

**Mbetet:** hapi 2 i SQL-së (`20261212100000_measurements_pk.sql`) pasi telefoni të ketë 0.49.0; `exercises` mbetet me id natyrore (tregon vetëm cilat ushtrime ke); raporti mujor e numëron kardion sipas ditës së ushqimit; Reverse Flyes pa video dhe 10 ushtrime pa udhëzues (valë përmbajtjeje).

## Vala 9 · Animacionet (V139–V142)

Dega `claude/project-thread-53jg4s`, si PR, një version për çdo valë (0.46.0, 0.47.0, 0.48.0); asnjëra nuk doli nga prova e Android-it (MESIMET, Vala 9), dhe të tri dalin bashkë si 0.48.1, që nisi pa ndryshim te `package.json`. Plani dhe vendimet P1–P7 i dha përdoruesi në intervistën e 10.12.2026 (V139).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W9-1 | Kalimet mes faqeve: tab-et zbehen, detaji rrëshqet, rreshti rritet, prekjet nuk humbin | V140 | `src/lib/page-motion.ts`, `App.tsx`, `globals.css`, `tab-bar.tsx`, `routes/program.tsx`, `routes/library.tsx` | Gati |
| W9-2 | Momentet: rekordi, java e plotë, pushimi, gota e ujit, logoja; "Për anë" te seti | V141 | `routes/session-motion.ts`, `session-banner.tsx`, `rolling-number.tsx`, `week-strip.tsx`, `today-week.tsx`, `ring.tsx`, `today-meters.tsx`, `layout/logo-intro.tsx`, `logo.tsx`, `App.tsx`, `routes/session.tsx` | Gati |
| W9-3 | Trupi 3D më i lehtë: meshopt dhe ndezja e butë | V142 | `public/anatomy/body.glb`, `components/body/body-scene.ts`, `body-model.tsx`, `tools/anatomy/build.mjs`, `read-body.mjs`, `body-glb.test.mjs`, `layers.test.mjs` | Gati |

## Vala 8 · Admini i ushqimeve dhe muzika ime (V134–V138)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.45.0 (SPEC §0.3p). Zgjedhjet e shijes i bëri Claude më 06.12.2026 dhe ia tregon Andit pas lëshimit. SQL: `20261211090000_catalog_admin.sql`.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W8-a1 | Telefoni merr listën: përditësimet e publikuara dhe fotot në sinkronizim, bashkimi me skedarët, fotoja te sasia dhe kërkimi | V134, V136 | `src/catalog/updates.ts`, `src/data/catalog-updates.ts`, `catalog/state.ts`, `components/food/*` | Gati |
| W8-a2 | Faqet e Adminit: lista, redaktori, pjata me recetën, USDA, fotografimi me udhëzuesin, publikimi | V135, V136 | `src/catalog/admin.ts`, `src/data/catalog-admin.ts`, `routes/admin-foods.tsx`, `routes/admin-food.tsx`, `i18n/areas/admin-foods.ts` | Gati |
| W8-b | Muzika ime: plugin-i `LocalMusic` me Media3, faqja, burimi i "Trupi në ritëm", prova e Android-it `mp3` | V137, V138 | `LocalMusicPlugin.kt`, `LocalMusicService.kt`, `src/music-local/*`, `lib/music.ts`, `routes/settings-music.tsx`, `i18n/areas/music-local.ts` | Gati |

## Vala 7 · App-i në Galaxy Watch (V129–V133)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.44.0 (SPEC §0.3o). Zgjedhjet e shijes i bëri Claude më 06.12.2026 dhe ia tregon Andit pas lëshimit. Pa SQL: mostrat e zemrës mbeten në telefon. Pse jo vetëm njoftimi: Wear OS nuk e kalon në orë njoftimin e vazhdueshëm të seancës dhe pamjet e tij.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W7-a | Telefoni: ura me Data Layer, prekjet e orës te radha e seancës, zemra te seanca dhe historiku, Cilësimet › Ora, Privatësia | V130–V132 | `WatchBridge.kt`, `WatchListenerService.kt`, `WatchPlugin.kt`, `SessionNotifier.java` (`watchState`), `src/watch/*`, `routes/settings-watch.tsx`, `i18n/areas/watch.ts`, `docs/INSTALL.md` §7 | Gati |
| W7-b | Ora: moduli `:wear` (seti, pushimi me dridhje, zemra me Health Services, aktiviteti i vazhdueshëm), CI dhe APK-ja e orës te Release-i | V129–V131, V133 | `android/wear/**`, `android/settings.gradle`, `android-smoke.yml`, `android-release.yml` | Gati |

**Rishikimi në tri akse:** 1 P0, 4 P1, rreth 10 P2, të gjitha të ndrequra. P0: moduli i orës nuk kompilohej (mungonte Guava për `ListenableFuture` të Health Services). P1: −/+ i orës nuk ndiqte rregullin e telefonit (sekondat ±5, kufijtë); etiketa `rest` bllokonte njoftimin edhe kur shërbimi i orës nuk ishte nisur, ndaj fundi i pushimit mund të mos dridhej fare; seanca e harruar mbante matjen e zemrës ndezur; versioni. P2: mostrat çdo sekondë mbushnin kufirin pas 50 minutash (tani mesatare çdo 5 s), radha e prekjeve pa lock, "Ruaj setin" pa lidhje pa asnjë shenjë, `skipRest` i vjetër që anulonte pushimin e ri, mostrat e seancës së harruar që humbnin, `/vrull/hello` vetëm një herë, `texts.setOf` i injoruar, fshirja e llogarisë pa mostrat te SharedPreferences.

**Mbetet:** prova me orën e vërtetë (lista e Andit): instalimi me ADB pa tel, një set i ruajtur nga dora, dridhja në fund të pushimit, ritmi i zemrës te seanca dhe mesatarja pas mbylljes. Emulatori i orës nuk provohet në CI; logjika pa Android ka prova JVM. Kurora (`AXIS_SCROLL`) dhe nisja e shërbimit nga sfondi te Wear OS 5–6 nuk janë parë në pajisje.

## Vala 6 · Health Connect dhe uji sipas motit (V125–V128)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.43.0 (SPEC §0.3n). Zgjedhjet e shijes i bëri Claude më 06.12.2026 dhe ia tregon Andit pas lëshimit. SQL: migrimi `20261210090000_weather_place.sql` (`user_settings.weather_place` me CHECK), i ekzekutuar me lidhësin e Supabase-it më 06.12.2026 dhe i kontrolluar me SELECT (kolona, CHECK-u, 0 rreshta të mbushur).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W6-a | Lidhja: plugin-i native, Cilësimet › Health Connect, shkrimi dhe fshirja e stërvitjeve, pëlqimi për llogari | V125, V126 | `HealthConnectPlugin.kt`, `HealthConnectAccess.kt`, manifesti dhe gradle, `health/plugin.ts`, `health/connection.ts`, `health/consent.ts`, `data/training-saved.ts`, `routes/settings-health.tsx`, `lib/health-rationale.ts` | Gati |
| W6-b | Leximi: hapat te Sot dhe Progresi, gjumi te check-in-i, zemra te gatishmëria, tabela lokale `_health_days` | V126 | `health/days.ts`, `health/summary.ts`, `health/store.ts`, `routes/today-steps.tsx`, `routes/progress-health.tsx`, `routes/readiness-health-note.tsx`, `routes/checkin-stories.tsx` | Gati |
| W6-c | Moti: qyteti, Open-Meteo, shtesa e ujit në çdo objektiv të ditës, tabela lokale `_weather_days` | V127 | `weather/weather.ts`, `data/weather-place.ts`, `data/weather-days.ts`, `data/water.ts`, `routes/settings-water.tsx`, `routes/use-today-weather.ts`, `routes/today-meters.tsx` | Gati |

**Rishikimi në tri akse:** 0 P0, 4 P1, rreth 12 P2, të gjitha të ndrequra me provë. P1: shtesa e vapës dilte vetëm te Sot (Ushqimi, qëllimet, raporti dhe rikujtuesit kishin objektiv tjetër; tani një burim, sipas datës); dita e motit ishte dita e kalendarit, jo e ushqimit (V46); kërkesa e lejeve mbetej BUSY kur dialogu mbyllej pa përgjigje; versioni. P2: të dhënat mbeteshin pas heqjes së lejes, llogaria tjetër në të njëjtin telefon lexonte Health Connect-in e së parës, gjumi i natës mund të humbiste sipas filtrit të Health Connect, propozimi i gjumit fshinte ndryshimin e përdoruesit, kardioja e fshirë mbetej te Health Connect, `fetch` pa afat.

**Mbetet:** prova në telefon me Samsung Health (lista e Andit): "Lidhe", hapat dhe gjumi nga ora, një stërvitje që del te Samsung Health; prova e emulatorit nuk e prek Health Connect. Stërvitjet e shënuara me "E bëra" ose nga AI-ja dhe seanca e harruar nuk shkruhen (pa kohë të besueshme). Kur procesi vritet menjëherë pas "Mbyll stërvitjen", shkrimi te Health Connect nuk riprovohet.

## Vala 5 · Progresi i thellë (V120–V124)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.42.0 (SPEC §0.3m). Zgjedhjet e shijes i bëri Claude më 06.12.2026 dhe ia tregon Andit pas lëshimit. SQL: migrimi `20261209090000_progress_deep.sql` (habits, habit_logs, cycle_logs, `user_settings.cycle_tracking`), i ekzekutuar me lidhësin e Supabase-it më 06.12.2026 dhe i kontrolluar me SELECT (RLS, katër politikat, indekset).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W5-a | Raporti mujor, PDF-ja pa varësi dhe njoftimi i datës 1 | V120 | `report/*`, `routes/progress-month.tsx`, `reminders/plan.ts`, `RemindersPlugin.java` (çelësi `month|`), `i18n/areas/report.ts` | Gati |
| W5-b | Forca kundrejt garuesve dhe fotot krah për krah | V121, V123 | `progress/strength-norms.ts`, `data/strength-norms.ts`, `progress/photo-compare.ts`, `routes/progress-strength-norms.tsx`, `routes/photos-compare.tsx`, `docs/research/strength-norms.md` | Gati |
| W5-c | Zakonet te Progresi dhe te Sot | V122 | `progress/habits.ts`, `data/habits.ts`, `routes/progress-habits.tsx`, `routes/habit-sheets.tsx`, `routes/today-habits.tsx` | Gati |
| W5-d | Cikli, privat dhe i fikur | V124 | `cycle/*`, `data/cycle.ts`, `routes/settings-cycle.tsx`, `routes/today-cycle.tsx`, `routes/readiness-cycle-note.tsx` | Gati |

**Rishikimi në tri akse:** 0 P0/P1, 6 P2, rreth 12 P3, të gjitha të ndrequra me provë. P2: id-ja natyrore e `cycle_logs` (`user_id` + data) mund të merrej me mend nga një mik dhe zbulonte datat përmes konfliktit të çelësit kryesor (tani id të rastit dhe bashkimi te 23505); "Fshi gjithë historinë" linte datat te serveri (tani pastrohen në të njëjtin shkrim me fshirjen); një llogari tjetër në të njëjtin telefon shihte të dhënat e të parit (tani pastrohen para sinkronizimit); shenja e ndryshimit të peshës në lb; çelësi i ciklit pas fshirjes; burimi i numrave të forcës.

**Mbetet:** `body_measurements` ka të njëjtin orakull për datat e matjeve (jo vlerat); krahasimi me sy i Tabelave 3–4 me PDF-në e artikullit (numrat u lexuan nga faqja HTML, 12 vlera u kontrolluan me abstraktin dhe rreshtat janë rritës); një ndryshim pa internet i një cikli që një telefon tjetër e ka fshirë mund të refuzohet nga CHECK-u.

## Vala 4 · Llogaria dhe besueshmëria (V113–V119)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.41.0 (SPEC §0.3l). Zgjedhjet e shijes i bëri Claude më 06.12.2026 dhe ia tregon Andit pas lëshimit. SQL: migrimi `20261208090000_account.sql` (kolonat e `user_settings`, tabela `feedback`, `delete_my_account()`); lidhësi i Supabase-it kërkoi konfirmim që nuk mori përgjigje (06.12.2026, 05:13), ndaj ekzekutohet para lëshimit.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W4-01 | Llogaria: fshirja e llogarisë dhe rikthimi nga eksporti | V113, V114 | `routes/settings-account.tsx`, `data/account.ts`, `data/restore.ts`, `i18n/areas/account.ts` | Gati |
| W4-02 | Profili (fotoja, emri), Ndihmë dhe sugjerime, Privatësia, sugjerimet te Admini | V116–V118 | `routes/settings-profile.tsx`, `routes/settings-help.tsx`, `routes/settings-privacy.tsx`, `routes/admin-feedback.tsx`, `data/profile-card.ts`, `data/feedback.ts`, `components/layout/screen-header.tsx`, `i18n/areas/profile.ts` | Gati |
| W4-03 | Njësia e peshës kg ose lb në gjithë app-in | V115 | `lib/weight-unit.ts`, `data/weight-unit.ts`, `i18n/format.ts`, ekranet me pesha, `i18n/areas/units.ts` | Gati |
| W4-04 | Dy telefona: bashkimi në nivel fushe, id natyrore, rreshti i serverit te 23505 | V119 | `data/sync.ts`, `data/store.ts`, `data/tables.ts`, skedarët e të dhënave me çelës unik | Gati |

**Rishikimi në tri akse:** 1 P0, 4 P1, rreth 15 P2, të gjitha të ndrequra me provë. P0: dërgimi vetëm i fushave të ndryshuara binte te NOT NULL i Postgres-it (rreshti i propozuar i INSERT-it kontrollohet para konfliktit), ndaj pesha e setit, "Mbyll stërvitjen" dhe çdo fshirje do të refuzoheshin; tani rreshti dërgohet i tëri pas bashkimit dhe serveri i rremë i provave e refuzon si ai i vërteti. P1: rikthimi te një llogari tjetër krijonte dy rreshta cilësimesh (tani bashkohet sipas çelësit unik, dhe 23505 bashkohet te çdo tabelë me indeks unik), "kg" e shkruar te tabela pas stërvitjes, ndryshimet e përmbledhjes së javës pa njësi. P2: kontrolli para skedarëve te fshirja, kopjet e telefonit pas fshirjes, pesha e trupit në lb te objektivat, roja e kg më e gjerë, inicialet te butoni i profilit, `danger` dhe `Avatar` te DESIGN.md, provat në anglisht deri te veprimi.

**Mbetet:** prova me dy telefona të vërtetë dhe fshirja e një llogarie prove në telefon (lista e Andit).

## Vala 3b · Udhëzuesit dhe videot e ushtrimeve të shablloneve

Dega `claude/project-thread-zeu0h3`, si PR, version 0.40.0. Pa SQL dhe pa kod të ri UI: faqja e ushtrimit i lexon udhëzuesit dhe videot që ka. Procesi: `docs/agents/PLANI-UDHEZUESIT.md`.

| Tiketi | Pjesa | Skedarët | Gjendja |
|---|---|---|---|
| W3-05 | Videot e 30 ushtrimeve të shablloneve (NASM, Jim Stoppani, ATHLEAN-X, Squat University), 5 pa video me arsyen | `program/exercise-videos.ts` (`LIBRARY_VIDEOS`, `LIBRARY_WITHOUT_VIDEO`) | Gati |
| W3-06 | Udhëzuesit e 27 ushtrimeve në 6 grupe, të kontrolluar nga `vrull-reviewer`; 10 pa udhëzues me arsyen | `program/guides/lib-*.json`, `program/exercise-guide-data.ts` (`LIBRARY_WITHOUT_GUIDE`), `docs/research/guides/lib-*.md` | Gati |

**Kontrolli i burimeve:** 12 P1 dhe rreth 20 P2. Barbell Glute Bridge pa udhëzues (asnjë burim me shufër), Reverse Flyes sipas ACE Incline Reverse Fly (varianti i bibliotekës) dhe pa videon e përkulur, Stiff-Legged Dumbbell Deadlift e thotë hapur se ndjek RDL-në e NASM-it; pohimet që burimi nuk i kishte u hoqën (lista te `docs/research/guides/lib-*.md` › Ndreqjet).

**Mbetet:** një video e pranuar për Reverse Flyes (varianti i pjerrët) kur YouTube-i përgjigjet; udhëzuesit e 10 ushtrimeve kur del një burim i pranuar.

## Vala 3a · Seanca: superset-et, "Vetëm sot", kardio (V110–V112)

Dega `claude/project-thread-zeu0h3`, si PR, version 0.39.0. Zgjedhjet e shijes i bëri Claude (çiftet e shablloneve, kardio pa kalori, "Vetëm sot" si parazgjedhje te ndërrimi) dhe ia tregon Andit pas lëshimit. SQL: migrimi `20261207100000_supersets_cardio.sql`, i ekzekutuar më 06.12.2026 me lidhësin e Supabase dhe i kontrolluar me SELECT (kolona `superset_group`, tabela `cardio_logs` me RLS, 4 politika si `water_logs`, trigger-i i `updated_at`).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W3-01 | Superset-et te seanca dhe njoftimi: raundi, pushimi pas raundit, çipi, lista e grupuar | V110 | `program/supersets.ts`, `program/session-progress.ts`, `routes/session.tsx`, `lib/session-notification.ts`, `i18n/areas/superset.ts` | Ndërtuar |
| W3-02 | Superset-et te editori, Programi, faqja e programit dhe shabllonet | V110 | `data/program-editor.ts`, `routes/slot-editor.tsx`, `routes/program*.tsx`, `program/templates.ts` | Ndërtuar |
| W3-03 | "Vetëm sot" me alternativat e të njëjtit muskul | V111 | `program/alternatives.ts`, `data/session-swap.ts`, `data/training.ts`, `routes/session.tsx` | Ndërtuar |
| W3-04 | Kardio: fleta, Sot, mbyllja, Progresi, historiku | V112 | `data/cardio.ts`, `routes/cardio-sheet.tsx`, `routes/today-cardio.tsx`, `routes/history.tsx`, `i18n/areas/cardio.ts` | Ndërtuar |

**Rishikimi në tri akse (Standards, Spec, Adversarial):** 0 P0. Të rregulluara: pesha pas "Vetëm sot" merrej nga setet e ushtrimit tjetër (`lastInSlot` me `exerciseId`), superset-i i nisur me dorë nga lista kalonte te ushtrimi i gabuar (`groupNext`), pushimi pas raundit merrte pushimin e slotit të fundit (tani më i gjati i grupit), njoftimi linte pushimin e vjetër të ndezur kur ruajtja vazhdonte raundin, "Lidhe me të mëparshmin" humbiste grupin e vet të slotit dhe kalonte kufirin 4, ndërrimi i fazës pa seancë të hapur, kardio që nuk dilte pa program, javët vetëm me kardio që mungonin te Historiku, fshirja e kardios pa konfirmim, ngjyra e grupit me `ember` në vend të `ember-text`, minutat e seancës pa pushimin e raundit. Mbeten: ushtrimi i ndërruar mungon te `exercises` kur nuk është në bibliotekë (i rrallë); java e kardios ndjek javën e qëllimeve të tjera edhe të hënën pas mesnate; `cardio_logs` lexohet e gjitha (tabelë e vogël).

**Prova live (06.12.2026, 390 px, OLED, Natë, Ditë, anglisht):** hapat e parë me Grua dhe Mesatare japin `upper_lower_glutes_4` me Superset A te Sipër B; lidhja te editori (Lying Leg Curls + Thigh Abductor) del te dita, lista e seancës dhe Programi; seanca: pas setit të parë kalon te Thigh Abductor pa pushim, pas raundit pushim 1:00 dhe pesha mbetet; "Vetëm sot" (Barbell Squat → Dumbbell Squat) mbetet pas rifreskimit, me etiketën dhe Sot me ushtrimin e ri; kardio: shto, ndrysho, "Fshije" → "Po, fshije", Historiku me javën vetëm me kardio. Të ndrequra pas pamjes: rreshti bosh i kardios te Sot zinte gjysmën e gjerësisë; Progresi tregonte "60 nga 150 min" pas 30 min vrapim pa thënë pse (tani rreshti "30 min të bëra, minuta e fortë vlen dy") dhe "Stërvitje 0 nga 0" kur programi nis të dielën (rreshti fshihet). Pa scroll anësor, pa gabime në konsolë.

## Vala 2 · Ushqimi sipas qëllimit (V106–V109)

Dega `claude/project-thread-zeu0h3`, si PR. Andi tha më 06.12.2026 "vazhdojme por mos ndalo me deri sa te kesh permfundurare cfo faqe dhje detaj" dhe "mos krijo varesi prej meje, dhe kur dicka nuk ecen merre ti vendimin": zgjedhjet e shijes (ushqimet e Planit të Vrullit) i bëri Claude dhe ia tregon pas lëshimit. Pa SQL (plani dhe baza te jsonb).

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W2-01 | Plani i Vrullit, baza e planit, regjistrimi dhe emrat | V106 | `nutrition/vrull-plan.ts`, `data/plan-base.ts`, `data/my-plan.ts`, `data/nutrition.ts`, `i18n/domain.ts` | Skeleti |
| W2-02 | Plani im: kalimi te Plani i Vrullit, "Kthe planin bazë", hapat e parë ruajnë bazën, ikonat; suplementet sipas planit | V106, V109 | `routes/my-plan.tsx`, `routes/onboarding.tsx`, `data/supplements.ts`, `nutrition/supplements.ts` | Gati |
| W2-03 | Lista e blerjeve | V107 | `nutrition/shopping.ts`, `data/shopping.ts`, `routes/shopping-list.tsx` | Gati |
| W2-04 | Dita e ushqimit pas mesnate | V108 | `components/food/day-summary.tsx`, `i18n/areas/foodday.ts` | Gati |

**Rishikimi në tri akse (Standards, Spec, Adversarial):** 0 P0, 0 P1. Të rregulluara: baza e llogarive të vjetra që kalonte vetë te Vrulli (P2, `savedPlanBase`/`pinPlanBase`), id natyrore për ushqimet e planit (P2), ndihmësit e datave të kopjuar (P2), "E mora" 7 ditë nga shënimi (P3), suplementet dy herë në hapat e parë (P3), radha e listës në anglisht, ora me `fmt.time`, anglishtja "common local foods", teksti i papërdorur, shënimi i Vrullit pa objektiva. Mbeten për Valën 4 (sinkronizimi në dy telefona): `user_settings.reminders` jsonb fiton i tëri me rreshtin më të ri, ndaj `plan_base` (si `training_profile`) mund të humbasë kur dy telefona shkruajnë pa u sinkronizuar. Mbeten të vogla: suplementet kthehen kur fshihen të gjitha (si më parë), ndërrimi i bazës në tre shkrime, buka e Jimit dhe e Vrullit në dy rreshta.

**Prova live (06.12.2026, 390 px, tri temat):** shkallëzimi me dy faktorë jepte porcione të çuditshme (3,5 lugë mjaltë, 80 g pulë); tani tri grupe me kufij (`scaleVrullPlan`). Hapat e parë pas mesnate jepnin objektivat e Jimit për ditën e parë dhe një listë blerjesh të përzier; tani objektivat nga dita e ushqimit, pesha e parë vlen për atë natë, lista nga data e kalendarit. Lista jep orizin, fasulet, mishin dhe patatet në peshën para gatimit. Karta "Plani yt është ende ai i Jimit" nuk del me Planin e Vrullit.

**Lëshimi 0.38.0:** pa SQL (gjithçka te jsonb dhe telefoni); CI dhe prova e plotë e Android-it te lëshimi.

## Vala 1 · Programi për çdo nivel (V101–V105)

Dega `claude/project-thread-zeu0h3`, si PR. Lista e programeve dhe 8 bordet u miratuan më 06.12.2026; rishikimi i pavarur i programeve kundër burimeve (ACSM 2009, Schoenfeld 2016/2017, Roberts 2020, Bell 2023, Coleman 2024) dha 15 vërejtje, të zbatuara te V101 dhe V105. SQL: `20261206120000_program_templates.sql` (kontrolli i `programs.template` pranon shabllonet e reja), ekzekutuar në Supabase dhe kontrolluar më 06.12.2026; rishikimi i kodit në tre akse e gjeti si P0.

| Tiketi | Pjesa | Vendimi | Skedarët | Gjendja |
|---|---|---|---|---|
| W1-01 | 7 shabllonet e reja, blloqet e të avancuarve dhe Ulja, fotot e ushtrimeve në app | V101 | `program/templates.ts`, `template-facts.ts`, `tools/exercise-library/photos.mjs`, `i18n/areas/builder.ts` | Ndërtuar; ndreqje pas rishikimit: migrimi i kontrollit të shablloneve dhe prova që e mbron |
| W1-02 | Rekomandimi, ditët sipas programit, profili i stërvitjes, nisja e shabllonit | V102, V103 | `program/recommend.ts`, `data/training-profile.ts`, `data/program-start.ts`, `i18n/areas/programs.ts` | Ndërtuar; rekomandimi mesatar/avancuar që zbret një nivel tregohet te filtrat |
| W1-03 | Hapat e parë me 7 hapa: gjinia te hapi 1, hapi 4 "Stërvitja jote", hapi 7 "Programi për ty" | V102 | `routes/onboarding.tsx`, `i18n/areas/entry.ts`, `scripts/android-smoke.mjs` | Ndërtuar; ndreqje: "Të gjitha" me fletën e 10 programeve, çipat të lexueshëm, ditët e javës me shkronjë të vogël |
| W1-04 | Programet me filtra dhe "Për ty", faqja e programit, fleta "Ndërro programin" | V103 | `routes/program-editor.tsx` (ProgramsPage), `routes/program-detail.tsx`, `routes/builder-parts.tsx`, `i18n/areas/programs.ts` | Ndërtuar; ndreqje: filtrat nisin nga programi "Për ty", Shortcut to Size i vjetër njihet si aktiv |
| W1-05 | Sot: karta "Mirë se erdhe"; Cilësimet: "Stërvitja ime" | V104 | `routes/today.tsx` (kartë e re), `routes/settings.tsx`, `i18n/areas/mytraining.ts` | Ndërtuar; ndreqje: karta 7 ditë saktë dhe pa lexuar stërvitjet pas javës së parë; pa profil, të tria pyetjet në një fletë |
| W1-06 | Pesha në ndërrimin e bllokut (e1RM me RIR, rregulli vetëm me të njëjtin interval, hapi deri 10%) | V105 | `program/loads.ts`, `routes/week-weights.tsx`, `i18n/areas/programme.ts` | Ndërtuar; ndreqje: progresion i dyfishtë (kufiri + 2) kur shtesa është mbi 10% |

## Vala 1 · Ushqimi (V68–V73)

Vendimet e miratuara më 26.11.2026 pas bordeve 1–3, 7, 13 dhe 22 të kanavacës "Vrull - Propozimi UX". Dega `feat/vala-1-ushqimi` (mbi `feat/ikonat-ushqimit`).

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| Vakti i kapërcyer | V71 | Ndërtuar: `setMealSkipped`, gjendja `skipped` te `nutritionDay`, rreshti te Dita, butoni te fleta e vaktit, rikujtuesit dhe ritmi i Sot-it |
| Mbyll ditën | V70 | Ndërtuar për sot dhe dje: `/ushqimi/mbyll` dhe `/ushqimi/mbyll?data=<dje>` (pa "Tjetër", sepse Shto ushqim regjistron vetëm te sot); lidhja te Ushqimi del sot dhe, kur mbetën vakte pa shënuar, edhe te dita e djeshme. Mbetet: hapja nga rikujtuesi i mbrëmjes (vala 3) |
| Plani yt si pikënisje | V68 | Ndërtuar si ekran i Ushqimit, jo si hap i hapave të parë: `/ushqimi/nisja` ("Si ha ti") me 3, 4 ose 5 vakte (`MEAL_SETS`, vlen nga nesër) dhe hapja e Planit tim pas ruajtjes; karta "Bëje Ushqimin tëndin" del te Ushqimi derisa të përgjigjet. Mbetet: vendimi nëse pyetjet hyjnë edhe te hapat e parë (prek skriptin e provës së Android-it), dhe Plani i Jimit si zgjedhje e jo parazgjedhje te Objektivat |
| Dy mënyra regjistrimi | V69 | Ndërtuar pjesërisht: përgjigjja ruhet te `meal_plan.logging`; me "në mbrëmje" lidhja "Mbyll ditën" del në krye të Ushqimit. Mbetet: rikujtuesi kryesor sipas përgjigjes (vala 3) |
| Proteina në krye | V72 | Ndërtuar: proteina si numri i madh me shiritin, vargu i ditëve të shënuara (`foodStreak`: çdo vakt i mbyllur dhe të paktën një i ngrënë), kaloritë te rreshti i makrove |
| Zhvendosja e një vakti | V73 | Ndërtuar: `meal-move.ts` (`moveDiaryEntries`, `saveMealAsUsual`), te fleta e një vakti të ngrënë "Zhvendos" (vaktet e tjera të ditës ose "Dje") dhe "Ruaje te Plani im", të dyja me "Zhbëj". Ruajtja vlen për llojin e ditës (stërvitje ose pushim); një artikull i ngrënë si në plan mban njësinë e vet, të tjerët hyjnë në gramë (hapi 10 g); suplementet dhe makrot e shpejta pa gramë mbeten jashtë |
| Porcionet shqip te Lista | (pika 1 e listës së përdoruesit) | Ndërtuar: `src/catalog/portion-sq.ts` (`portionSq`) dhe `commonPortion(…, 'sq')`: porcioni i parë që përkthehet i plotë ("1 cup, chopped" → "1 filxhan, grirë"); "1 oz", "1 lb", "1 fl oz" dhe etiketat e panjohura kapërcehen dhe rreshti bie te 100 g. Mbulimi: 590 nga 695 të zakonshmet me porcion, 8 369 nga 10 044 të tjerat. Ushqimet e ruajtura më parë mbajnë etiketën me të cilën u ruajtën |

**Gjendja (26.11.2026, mbrëmje):** V68–V72 me prova (`schedule-settings.test.ts`, `close-day.test.tsx`, `food-streak.test.ts`, `food-setup.test.tsx`, `nutrition.test.tsx`); lint, 2 280 prova dhe build të gjelbra në hapësirën e punës; parë live në 390 px: Ushqimi në OLED dhe Ditë, "Si ha ti" në OLED dhe Natë, "Mbyll ditën" në OLED, Natë dhe Ditë. Pa SQL: ruhet te `user_settings.meal_plan`. Pa ndryshim versioni.

**Gjendja (26.11.2026, natë):** V73 dhe porcionet shqip me prova (`meal-move.test.ts`, `portion-sq.test.ts`, `search.test.ts`, `add-food.test.tsx`); parë live në 390 px: fleta e vaktit në OLED dhe Natë, "Zhvendos" në OLED dhe Ditë, zhvendosja Darka → Dreka me "Zhbëj", ruajtja te Plani im, kërkimi "oriz" me "1 filxhan". Mbeten: "Mbyll ditën" nga rikujtuesi, prova e Android-it.

**Gjendja (26.11.2026, 19:45):** "Mbyll ditën" për dje me prova (`close-day.test.tsx`), parë live në 390 px në tri temat. Prova e Android-it nuk u nis: `actions-usage.mjs --month --check 20` doli me kodin 1 (rreth 2 327 nga 2 000 minutat e vlerësuara të muajit); vendimi i takon përdoruesit (ORKESTRIMI › Kostot).

**Gjendja (26.11.2026, 20:10), lëshimi 0.30.0:** "po" e përdoruesit; ikonat (V67) dhe vala 1 (V68–V73, porcionet shqip) te `main` me fast-forward. Prova e plotë e Android-it 45876981343 e gjelbër te `04354bc`; pa migrim (`user_settings.meal_plan`). Minutat: repo-ja është publike, ndaj vlerësimi i `actions-usage.mjs` nuk vlen si ndalesë (fjala e përdoruesit).

## Hapat e parë · "Si ha ti" dhe objektivat pa "Më vonë" (V94, V95)

Dega `feat/hapat-e-pare-ushqimi`. Dy pyetjet e hapura të Valës 1, të vendosura më 29.11.2026 ("a" e përdoruesit për të dy rekomandimet).

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| "Si ha ti" si hapi 5 nga 6 | V94 | Ndërtuar: `routes/food-setup-fields.tsx` (fushat e përbashkëta me `/ushqimi/nisja`), ekrani `ushqimi` te `onboarding.tsx`; vaktet ruhen me `saveFoodSetup` si të ndryshuara dje, që të vlejnë nga dita e parë |
| Me "Plani i Jimit" vetëm mënyra e regjistrimit | V94 | Ndërtuar: `saveFoodLogging` te `schedule-settings.ts`; vaktet mbeten ato të planit. Shtesë e ndërtimit, miratuar më 29.11.2026 |
| Karta "Plani yt është ende ai i Jimit" | V94 | Ndërtuar: `PlanCard` te `nutrition.tsx`, `lib/plan-card.ts` ("Jo tani" mbahet në telefon) |
| Hapi 4 pa "Më vonë" | V95 | Ndërtuar: burimi "Të miat" ose "Plani i Jimit" te `TargetsStep`; pa të dhënat hapi thotë çfarë mungon; `setTargetsChoice` në mbyllje |
| Prova e Android-it | V94, V95 | Skripti kalon hapin 4 me "Plani i Jimit" dhe hapin 5 me "Gjatë ditës", që vaktet dhe rikujtuesit e pjesëve të tjera të mbeten si më parë |

Pa SQL: gjithçka ruhet te `user_settings` (`reminders.targets_source`, `meal_plan`).

**Gjendja (29.11.2026, 05:30):** PR #7, CI e gjelbër te `893c429`. Prova: `onboarding.test.tsx`, `schedule-settings.test.ts`, `nutrition.test.tsx`, `plan-card.test.ts`; e plota lokale 2 365 nga 2 366 (ra vetëm roja e orës te prova e re, e ndrequr me `store.now()`). Parë live në 390 px, OLED / Natë / Ditë: hapi 4 (bosh me gabimin, "Të miat" për 60 kg: 120 g proteinë, "Plani i Jimit"), hapi 5 (dy pyetje; një me Jimin), Ushqimi pas hapave me 4 vakte që nga dita e parë dhe kartën e Planit tim. Prova e Android-it 46221784620: `instalimi` me hapat e rinj kaloi; ra `njoftimi` te "sinkronizimi i setit nga njoftimi" (MESIMET, e njohur), dhe përsëritja vetëm e `njoftimi` + `anglishtja` (46222822928) kaloi. Pa ndryshim versioni; pret miratimin e shtesës së V94 dhe "po"-në e lëshimit.

**Lëshimi 0.34.0 (29.11.2026, 05:15):** "po për planin e jimit dhe po për lëshimin" i përdoruesit. Pa SQL. CI e gjelbër te `0bec7c1`; prova e Android-it si më sipër (46221784620 dhe përsëritja 46222822928). `main` u çua përpara pa commit bashkimi dhe versioni u ngrit te 0.34.0.

## Vala 4b · Miqtë: sfidat, "Së fundi" dhe "Bravo" (V89–V93)

Dega `feat/vala-4b-sfidat`, mbi `feat/vala-4a-miqte`. U ndërtua pas "vazhdo me ndërtimin" me rekomandimet e propozuara; V89, V91, V92 dhe V93 i miratoi përdoruesi më 29.11.2026 bashkë me lëshimin (V90 është vendimi i tij i së njëjtës ditë).

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| Zgjedhja e sfidës dhe "Krijo tënden" | V89, V91 | Ndërtuar: `friend_challenges`, `src/friends/challenge.ts`, `chooseChallenge` te `data/friends.ts`, `friend-challenges.tsx` (`/miqte/sfida`) |
| Numrat e javës te karta | V90 | Ndërtuar: `FriendWeek` te `friends/card.ts`, `myCardPayload` (nga `weekNow`) |
| "Së fundi" dhe "Bravo" | V92, V93 | Ndërtuar: `friend_cheers`, `recentEvents` dhe `cheersFor`, lista te `friends.tsx` |

**Para lëshimit, nga përdoruesi:** SQL `supabase/migrations/20261129030000_friend_challenges.sql`, pastaj prova `supabase/tests/friends_rls.sql` (tani mbulon 4a dhe 4b) me `failed = 0`. Pa SQL-në, sfida mbetet "4 stërvitje këtë javë" dhe "Bravo" nuk ruhet; pjesa tjetër e Miqve punon.

**Gjendja (29.11.2026):** prova te `friends/challenge.test.ts`, `data/friends.test.ts`, `routes/friends.test.tsx`. Parë live në 390 px, OLED / Natë / Ditë, me miq prove: Miqtë me "Së fundi" dhe "Sfidat javore"; zgjedhja e një sfide dhe "Bravo" u provuan kundrejt mock-ut.

**Lëshimi 0.33.0 (29.11.2026, 03:50):** "i kam bërë të gjitha dhe jam dakort për lëshimin" i përdoruesit: SQL e 4b, prova e lejeve dhe miratimi i V89, V91, V92 dhe V93. Me SELECT u panë katër tabelat `friend_*` me RLS, 11 rregullat dhe asnjë mbetje prove; rreshtin e provës (`passed`, `failed`) e pa vetëm përdoruesi. 4a dhe 4b te `main` me fast-forward. Prova e plotë e Android-it 46214581136 e gjelbër te `b41421a`. Mbetet prova e parë me një llogari të dytë.

## Vala 4a · Miqtë: miku hyn dhe sheh javën (V84–V88)

Dega `feat/vala-4a-miqte`. Etapa 4 (SPEC §0.4) ndahet në dy: 4a (ftesa, java bashkë, profili) dhe 4b (sfidat, "Bravo", "Së fundi").

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| Ftesa dhe hyrja me kod | V84 | Ndërtuar: `friend_invites`, funksioni `supabase/functions/invite-redeem` (logjika te `logic.ts`), `friend-invite.tsx` (`/miqte/fto`), `invite-entry.tsx` (`/hyrja?ftesa=1`) |
| Një grup, karta për miqtë | V85, V86 | Ndërtuar: `friend_cards`, `src/friends/card.ts` (`parseCard`, `rankWeek`), `src/data/friends.ts` (`myCardPayload`, `loadFriends`), `friendsRemote` te `app-data.ts` |
| Java bashkë | V87 | Ndërtuar: `friends.tsx` |
| Profili i mikut | V86 | Ndërtuar: `friend-profile.tsx` (`/miqte/:friendId`) |
| Emri te miqtë | V88 | Ndërtuar te hyrja me kod dhe te faqja Miqtë. Ndryshim nga propozimi: jo te hapat e parë dhe te Cilësimet, sepse emri ruhet vetëm te `friend_cards` |

**Para lëshimit, nga përdoruesi:** (1) SQL `supabase/migrations/20261129020000_friends.sql` te SQL Editor; (2) prova `supabase/tests/friends_rls.sql` te SQL Editor, me `failed = 0`; (3) "po" për publikimin e `invite-redeem` me `verify_jwt` të fikur. Pa (1) faqja Miqtë tregon "Miqtë duan internet"; pa (3) hyrja me kod thotë "Nuk u krye".

**Gjendja (29.11.2026, 02:30):** SQL-në e nisi përdoruesi; me SELECT u panë dy tabelat me RLS, gjashtë rregullat dhe lejet (anon pa asnjë). `invite-redeem` u publikua me "po"-në e tij (versioni 1, `verify_jwt` i fikur); tri thirrje me kode që nuk ekzistojnë kthyen 404 `invalid_code` dhe 400 `weak_password`, pa krijuar llogari. Mbetet: rreshti i provës `friends_rls.sql` nga përdoruesi dhe prova me një llogari të dytë.

**Gjendja (29.11.2026):** prova te `friends/card.test.ts`, `data/friends.test.ts`, `routes/friends.test.tsx`, `routes/login.test.tsx`, `functions/invite-redeem/logic.test.ts`. Parë live në 390 px, OLED / Natë / Ditë, me miq prove te `tools/live-check/mock.js`: Miqtë, profili, "Fto një mik". Pa parë live: hyrja me kod. Prova e vërtetë me një llogari të dytë bëhet pas SQL-së dhe funksionit.

## Vala 3 · Rikujtuesit dhe progresi (V79–V83)

Dega `feat/vala-3-rikujtuesit`. Rikujtuesit e zgjuar (V37) ekzistonin: vala shton kohën përpara, mënyrat e ujit, "Mbyll ditën" dhe njoftimin e dytë të stërvitjes.

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| Koha përpara për vaktet; kufiri 5 | V79 | Ndërtuar: `SmartInput.lead` te `reminders/plan.ts`, `setReminderLead` te `data/reminders.ts`, fleta `?ndrysho=para` te `settings-reminders.tsx` |
| Njoftimi i dytë i stërvitjes | V80 | Ndërtuar te `reminders/plan.ts` |
| Mënyrat e ujit | V81 | Ndërtuar: `SmartInput.water`, `setWaterMode`, fleta `?ndrysho=uji` |
| "Mbyll ditën" si njoftim | V82 | Ndërtuar: lloji `close`, çelësi `close|<data>|`, `reminderRoute` → `/ushqimi/mbyll?data=` |
| Progresi, "Kjo javë" | V83 | Ndërtuar: `src/data/week-now.ts`, karta `ThisWeek` te `progress.tsx` |

**Gjendja (28.11.2026):** prova te `reminders/plan.test.ts`, `data/reminders.test.ts`, `settings-reminders.test.tsx`, `week-now.test.ts`. Parë live në 390 px, OLED / Natë / Ditë: Rikujtuesit dhe Progresi. Njoftimet vetë (ora, butonat, prekja e "Mbyll ditën") provohen vetëm në telefon. Pa migrim: cilësimet rrinë te `user_settings.reminders`.

**Lëshimi 0.32.0 (28.11.2026, 20:15):** "po, leshoje" e përdoruesit; vala 3 te `main` me fast-forward, kufiri ditor 5. Prova e plotë e Android-it 46176706380 e gjelbër te `8d01d6c`; pa migrim.

## Vala 2 · Stërvitja (V74–V78)

Dega `feat/vala-2-stervitja`. Bordet 10 (Seanca), 11 (Pushimi) dhe 5 (Faqja e ushtrimit) ekzistonin që nga 0.41 (V58, V63) dhe nuk u prekën.

| Pjesa | Vendimi | Gjendja |
|---|---|---|
| "E bëra, po e shënoj" | V74, V75 | Ndërtuar: `src/data/workout-after.ts` (`workoutAfter`, `saveWorkoutAfter`), ekrani `/programi/shenoje` (`workout-after.tsx`), butoni te karta e stërvitjes së radhës te Programi |
| Ora e stërvitjes vetëm për sot | V76 | Ndërtuar: `setTrainingTime` dhe `trainingTimeOn` te `schedule-settings.ts`, rikujtuesit te `reminders/plan.ts`, butoni dhe fleta `training-time.tsx` te Sot dhe te Programi (adresa `?ora=1`) |
| "Nuk shkoj sot, shtyje për nesër" | V77 | Ndërtuar te fleta e orës, me `postponeWorkout` ekzistues; kthimi "Ktheje për sot" mbetet te karta e gatishmërisë |
| Vakti pas stërvitjes te mbyllja | V78 | Ndërtuar: `post-workout-meal.tsx` te `session-summary.tsx` |

**Gjendja (27.11.2026):** prova te `workout-after.test.ts`, `workout-after.test.tsx`, `schedule-settings.test.ts`, `reminders/plan.test.ts`, `today.test.tsx`. Parë live në 390 px: Programi, tabela, fleta e orës dhe mbyllja me vaktin, në OLED, Natë dhe Ditë. Pa parë live: butoni i orës te Sot dhe shtyrja nga fleta (të dhënat e provës kishin një seancë me sete). Pa migrim.

**Lëshimi 0.31.0 (27.11.2026, 03:00):** "po" e përdoruesit; vala 2 te `main` me fast-forward. Prova e plotë e Android-it 45921804370 e gjelbër te `0694821`; pa migrim.

## V2-E3-31 · Ikonat e ushqimeve (V30, V67)

**Gjendja (26.11.2026), vala 1, dega `feat/ikonat-ushqimit`:** 58 ilustrime me ngjyra dhe rregullat ushqim → ikonë (V67), të lidhura me `FoodTile` te kërkimi, shporta, fleta e vaktit, dita dhe Plotëso makrot. Provat: `food-icon-map.test.ts` (rastet shqip dhe anglisht; çdo ushqim i Listës merr ikonë të vizatuar, të zakonshmet pa pjatën e përgjithshme); lint, 2 265 prova dhe build të gjelbra në hapësirën e punës; parë live në 390 px (kërkimi "vez", Ushqimi). Mbetet: prova e pamjes në Natë dhe Ditë, prova e Android-it, fotot e pjatave (V30), ndarja e ikonave shumë të gjera (mishi, pjeshka) dhe gabimet e rregullave te emrat e përbërë. Pa ndryshim versioni; nuk është te `main`.

## V2-E3-34 · Sot i ri, Mëso dhe seanca e re (ndërtimi i bordeve 0.40 dhe 0.41)

Përdoruesi i miratoi bordet "0.40 · Final: Sot dhe Mëso" dhe "0.41 · Seanca e re" siç janë (V63, 15.11.2026) dhe zgjodhi Sot-in së pari. Valët: 34a Sot i ri (matësit, ritmi, karta, java me pika, fleta e ditës); 34b story-t; 34c Mëso (faktet, `learn_events`, kuizi, faqja Mëso, "A e dije?"); 34d seanca e re. Dalin bashkë në një version.

**Gjendja (16.11.2026, 01:00), 34a:** dega `feat/sot-i-ri` (një `vrull-builder`, 13 commit). Kontrolli i orkestruesit në 390 px me të dhënat e provës gjeti dhe ndreqi tri gjëra, secila me provë që bie pa ndreqjen: rripi i javës thoshte "Java 1" kur kreu thoshte "Java 0"; prekja e ujit shfaqej vetëm pas 2–4 s (leximi rinisej bashkë me të gjitha leximet e Sot-it), tani menjëherë; fleta e së martës thoshte "Pa program të hapur" sa kohë lexohej stërvitja. Mbeten: rreshti "N pesha të reja presin vendimin" të dielën; lëvizja e vakteve vetëm me shtypje të gjatë (rruga tjetër: Plani im); `week-parts` dhe `goal-motion` pa përdorues. Pyetje për përdoruesin: lëvizja e një vakti te ritmi i Sot-it vlen nga sot (V57, bordi "Lëvize vaktin"), ndërsa V35 thotë që ndryshimi i orarit vlen nga nesër.

**Gjendja (16.11.2026, 08:30), 34b–34d:** të gjitha valët janë te `main` pas kontrollit të orkestruesit në 390 px; CI dhe prova e Android-it (dy herë) të gjelbra. 34b: story-t e "Si ndihesh?" dhe "Gati" (fletët e vjetra u hoqën; 14 ditët e "Gati" dhe "Ndrysho gjendjen" nuk janë te bordi, ndryshimi bëhet me ← te pyetja). V64: lëvizja e vaktit vlen vetëm sot. 34d-1: udhëzuesi te faqja e ushtrimit, videoja brenda app-it, lëvizja me dy foto (50 foto të dyta, 1,43 MiB). 34d-2: tabela e seteve, "Zhbëj" (15 ms në 390 px), ndryshimi i çdo seti, pushimi me tabelën, "Kontrollo setet". 34c: 100 fakte (10 grupe, secili i kontrolluar nga një `vrull-reviewer` që hapi burimet: 1 P1, rreth 25 P2, të ndrequra), "A e dije?" (story, pushimi, pas ushqimit), kuizi i së dielës, faqja Mëso, çelësi te Cilësimet; migrimi `20261116090000_learn_events.sql` (i provuar në Postgres 16 lokal me të gjitha migrimet: RLS, katër politikat, indekset unike, kontrolli i kuizit të hënën) e nis përdoruesi para lëshimit, sepse app-i i ri shkruan `user_settings.learn_facts`. Mbeten: "Shpjegoje më shumë" me AI (funksion i ri në server), rreshti "N pesha të reja presin vendimin" të dielën, butoni "Shufra" te tastiera e peshës, lëvizja e vakteve pa tastierë (rruga tjetër: Plani im).

**Gjendja (16.11.2026, 09:45), lëshimi 0.27.0:** përdoruesi e nisi migrimin `20261116090000_learn_events.sql` ("u nis"); kontrolli me SELECT [V]: RLS, katër politikat, indekset `learn_events_fact_day` dhe `learn_events_quiz_week`, trigger-i, `user_settings.learn_facts` me parazgjedhje `true`. Prova e plotë e Android-it 43825150065 e gjelbër te 056adbd (pas dy rënieve: emulatori offline te instalimi; pastaj përsëritja vetëm e instalimit, ku v2 → v3 nga app-i nuk u instalua brenda 90 s). Versioni 0.27.0 me `docs/whats-new/0.27.0.txt` dhe pjesën 7 te `docs/PROVA-NE-TELEFON.md`. Puna `apk` e nisjes 43832807377 ra te `npm test` (`readiness-sheets`, prova që shtypte ← para leximit, rreth 50% lokalisht); prova u ndreq (6 nga 6) dhe lëshimi u nis sërish me një koment te `android-release.yml`. **Doli** [V]: nisja 43836540943 (prova e Android-it e gjelbër, APK-ja e nënshkruar, Release v0.27.0, përditësimi brenda app-it i publikuar); CI 43836540899 e gjelbër.

**Gjendja (16.11.2026, 13:05), 34e (boshllëqet e bordeve):** dega `feat/boshlleqet` (një `vrull-builder`, 4 commit) te `main`: funksioni Edge `exercise-explain` (Haiku 5.5, kufiri i muajit me rezervim, kostoja te `ai_usage` me `feature=explain`, pa tekst personal; nuk është publikuar ende), "Shpjegoje më shumë" te faqja e ushtrimit (pa prush, "Shpjeguar nga AI", i ruajtur në telefon), butoni "Shufra" (20/15/10 kg, pa shufër, i ruajtur për ushtrimin) dhe rreshti i së dielës "N pesha të reja presin vendimin" që hap peshat e javës. Rishikimi në tri akse (Standards, Spec, Adversarial; i njëjti familje modeli, pa validator të veçantë: çdo gjetje P2 mori një provë që bie pa ndreqjen) gjeti 5 P2 dhe rreth 10 P3; të ndrequra: kufiri i serverit dhe lidhja që bie thonë pse (P2, gjetur nga dy akse), shpjegimi ruhet sipas shenjës së udhëzuesit (P2), "Më vonë" heq rreshtin për slotin pa peshë të kaluar (P2), provat e gabimeve të shpjegimit (P2), 3 000 tokena dalje, "Më e lehtë se shufra" dhe "Pa disqe", `BAR_KG`, "12–15 përsëritje" si te bordi. Mbeten: ilustrimi i shufrës te tastiera (bordi), rreshti i peshave del edhe të premten ose të shtunën kur stërvitja e radhës bie në javën tjetër [S], prova e shpjegimit me AI-në e vërtetë para lëshimit (MESIMET, AI-ja) dhe publikimi i funksionit (thirrja e parë u refuzua nga leja, 16.11 13:15). Shënimet e 0.28.0: `docs/whats-new/0.28.0.txt`, PROVA-NE-TELEFON §8. Edhe: ← te story-t kthen mbrapa te faqja me zgjedhje (shkaku i `readiness-sheets` në CI).

**Gjendja (17.11.2026, 09:10), 34e:** përdoruesi e miratoi publikimin; `exercise-explain` u publikua (versioni 4, verify_jwt; pa hyrje 401). Përdoruesi nisi SQL-në e 0.28 (`food_catalog`, `food_products`, `foods_source_check` me `catalog`; RLS, 8 politika, indekset dhe `sync_touch` të kontrolluara me SELECT) dhe përdoruesin e përkohshëm të provës. Prova me AI-në e vërtetë (`src/data/exercise-explain.e2e.test.ts`): Bench Press shqip, Squat anglisht, Arnold Dumbbell Press pa udhëzues; çdo numër i tekstit (45°, 2 s poshtë dhe 1 s lart, 5–10 min, 1,5 herë gjerësia e shpatullave) gjendet te udhëzuesi. Haiku bënte gabime në shqip, ndaj shqipja kaloi te Sonnet 5.5 (V66): rreth 0,013 € për Bench Press shqip, 0,0005 € për Squat anglisht, 7–14 s. Mbetet: fshirja e përdoruesit të provës (SQL te përdoruesi) dhe lëshimi 0.28.0.

**Gjendja (17.11.2026, 18:20), lëshimi 0.28.0:** përdoruesi nisi `vrull-0.28-lista.sql` (food_catalog 20261115120000, foods_source_catalog, food_products_sync); kontrolli me SELECT [V]: `food_catalog_versions`, `food_catalog`, `food_products` me RLS, 8 politikat, indekset, `sync_touch`, `foods_source_check` me `catalog`, INSERT (id) për `authenticated`, pa akses për `anon`. `exercise-explain` versioni 4 i publikuar dhe i provuar me AI-në e vërtetë (V66). CI 44135292205 e gjelbër; prova e plotë e Android-it 44131470482 e gjelbër te 9b1092d (pas saj ndryshuan vetëm prova e kapërcyer `exercise-explain.e2e.test.ts` dhe dokumentet). Mbetet: përdoruesi fshin përdoruesin e provës (`vrull-prova-shpjegimi-2-fshi.sql`), prova në telefon §8.

**Gjendja (26.11.2026), lëshimi 0.29.0 (vala 4 e Listës, V65):** përdoruesi miratoi 30 pjatat dhe fshiu përdoruesin e provës (SELECT: 0 rreshta). Një `vrull-builder` (`feat/pjatat`, 4 commit) i futi pjatat te të zakonshmet; rishikimi adversarial gjeti 2 P2 te renditja e kërkimit ("Sugar" para "Sheqer", "Pulë me oriz" para "Gjoks pule") dhe 5 P3; të ndrequra: pjatat me `common_rank` 100 pa rregulla të veçanta, "1 porcion" për japrakun, çipat mbi 2 kg të fikur, SPEC. Mbetet [S]: një telefon me 0.28 që merr nga sinkronizimi një pjatë të shtuar në 0.29 e tregon me etiketën "USDA" deri në përditësim. CI 45748802582 dhe prova e plotë e Android-it 45748809813 të gjelbra te a8e851d.

## V2-E3-29 · Rregullimet e auditimit të 0.24.0

**Gjendja (15.11.2026, 11:00):** pas auditimit live (`docs/research/auditimi-live-2026-11-15.md`) dhe zgjedhjes së përdoruesit ("Rregullimet + bordet", "Kjo javë · 9–15 nëntor"), një `vrull-builder` bëri F1–F10 te dega `fix/auditimi`, e bashkuar te `main`: `TimeField` me 24 orë dhe pa prerje (Oraret, Rikujtuesit), rruga `*` dhe `errorElement`, uji me 2 dhjetore, "–" dhe "p.sh. 1996" në vend të shembujve në gri, "Ruaj setin" i çaktivizuar me 0 kg dhe "Shkruaj peshën", paketa e nisjes 843 → 689 kB, "Pesë pyetje", fotot pa titull të dyfishtë, fjalori, "Kjo javë". `npm run lint`, `npm test` (1 670 prova), `npm run build` të gjelbra; kontrolluar live me Supabase-n e imituar në 390 px. Pa ndryshim versioni: del me lëshimin e radhës, me miratimin e përdoruesit.

## V2-E3-30 · Bordet e vendimeve të auditimit

Faqja "Auditimi · vendimet e dizajnit" te kanavaca: 9 borde (kreu i nën-faqeve, Progresi me të njëjtin kre për 4 tab-et, arritjet me ikona, fillimi i stërvitjes me "Po fillon" dhe leja e njoftimeve, "Fillo" te dita e programit, Sipas matjeve bosh, Kutia bosh). **Pranimi:** përdoruesi i miraton ose i komenton.

## V2-E3-26 · Bordet e Ushqimit të ri

Faqja "0.42 · Ushqimi i ri" te kanavaca, në OLED dhe shqip, me një bord anglisht. Rregullat: SPEC §0.3h (V59). Bordet: dita me rripin e suplementeve dhe vaktet si kartela, fleta e suplementeve, kërkimi me shportën, sasia, rishikimi i shportës, fjalia te AI-ja, barkodi pa produkt me etiketën, Plotëso makrot, anglisht. **Pranimi:** përdoruesi i miraton ose i komenton; kodi (E3-27, E3-28) nis pas miratimit dhe pas migrimit në Supabase.

**Gjendja (15.11.2026, 08:40):** pas analizës (5 hapa për çdo ushqim, kërkimi pa listë në telefon, Open Food Facts 10 kërkime në minutë, lista vendase e pandërtuar, suplementet në fund, AI vetëm te Sot) dhe referencave në Mobbin (MacroFactor, Ultrahuman, Bevel), përdoruesi zgjodhi me Q1–Q5: rripin e suplementeve në krye, fushën me shportën, Listën e Vrullit në Supabase dhe në telefon, burimet "nga të gjitha dhe më tepër" (jo ~800 ushqimet e USDA të rekomanduara), pilotin e bibliotekës pas bordeve. Një agjent kërkimi po kontrollon licencat e burimeve (`docs/research/food-sources.md`).

**Gjendja (15.11.2026, 09:20):** 9 borde te faqja "0.42 · Ushqimi i ri" (kanavaca, faqja e nisjes): dita me rripin e suplementeve dhe vijën e kohës (12:20, plani i Jimit, 17 suplementet e §10), fleta e suplementeve, anglisht, kërkimi me shportën, sasia, shporta, fjalia te AI-ja, barkodi pa produkt me etiketën, Plotëso makrot; parë në built-in browser. Raporti i burimeve (`docs/research/food-sources.md`): CC0 USDA (Foundation, SR Legacy, FNDDS), Ciqual 2025 (etalab 2.0), CoFID (OGL v3.0), Livsmedelsverket (CC BY 4.0); presin vendim Open Food Facts (ODbL), Frida, tabela shqiptare e Hoxha 2024 dhe pjatat shqiptare që mungojnë kudo. Limitet e Open Food Facts sot: 15 lexime dhe 10 kërkime në minutë, pa kërkim gjatë shkrimit.

**Gjendja (15.11.2026, 09:35):** përdoruesi vendosi A–D: Open Food Facts në tabelë më vete, të pandryshuar dhe me atribuim (ODbL); Frida po, me CC BY 4.0; tabela e Hoxha dhe kolegëve jo; pjatat shqiptare me recetë nga përbërësit. Te SPEC §0.3h dhe te raporti (§12). Plani i E3-27: `docs/agents/PLANI-LISTA-E-VRULLIT.md`. Bordet presin komentet.

**Gjendja (15.11.2026, 09:55):** përdoruesi i pëlqeu bordet dhe kërkoi më shumë përmirësime. Raundi 2: 14 borde (dita me ‹ ›, uji dhe Plotëso makrot si pllaka, gjurma e suplementeve, vaktet që vijnë me planin; mbrëmja para stërvitjes; "Zhbëj" pas shportës; kërkimi pa shkrim; fleta e vaktit me "Ndërro"; çipat e sasisë; fjalët e kuptuara te AI-ja; tema Ditë). Tokenat u ndreqën sipas `globals.css` (prushi si tekst në OLED është `#FF5B2E`, jo `#FF8A66` i bordeve të vjetra; AI = `data`) dhe çdo prekje është 44 px. U hoq "Ruaje si vakt të zakonshëm" te shporta: do të ishte një koncept i ri pranë "Si dje" dhe "Vakti i zakonshëm". SPEC §0.3h, "Raundi 2".

## V2-E3-20 · Bordet e seancës së re

Faqja "0.41 · Seanca e re" te kanavaca, në OLED dhe shqip, me një bord anglisht. Rregullat: SPEC §0.3g (V58). Bordet: fleta e ushtrimit me tabelën (seti i parë, mes setesh, me rekord), tastiera e peshës, "Zhbëj", ndryshimi i një seti të një ushtrimi të kaluar, pushimi me tabelën dhe me ushtrimin e ri, mbyllja me "Kontrollo setet", lëvizja (e palosur, e hapur, me "lëvizje të reduktuar"), videoja, faqja e ushtrimit me udhëzuesin. **Pranimi:** përdoruesi i miraton ose i komenton; kodi nis pas miratimit (0.41.0).

**Gjendja (15.11.2026, 04:20):** pas analizës (setet një nga një, ndryshimi i fshehur, seanca pa foto) përdoruesi zgjodhi me pyetjet Q1–Q8: tabelën me rreshtin aktiv, lëvizjen nga fotot me videon, "Zhbëj" dhe ndryshimin kudo, 3 sinjale te seti dhe udhëzuesin e plotë te faqja, ekspertët me titull, tempon te lëvizja, dhe gjithë bibliotekën në valë. Versionet: udhëzuesi i 66 ushtrimeve me 0.40.0, seanca me 0.41.0. Shkruar te SPEC V58 dhe §0.3g.

**Gjendja (15.11.2026, 04:35):** 13 borde te faqja "0.41 · Seanca e re": seanca me tabelën (seti 1 me lëvizjen e hapur, seti 3 me lëvizjen e palosur, tastiera me disqet, ndryshimi i një seti të gabuar pasi kalove te ushtrimi tjetër, lista me miniaturat), pushimi me "Zhbëj", pushimi para ushtrimit të ri me lëvizjen dhe sinjalet e tij, "Kontrollo setet", lëvizja në ekran të plotë dhe me lëvizje të reduktuar, videoja, faqja e ushtrimit me udhëzuesin e Bench Press në shqip dhe anglisht. Fotot janë të 9 ushtrimeve të ditës 1 (free-exercise-db, bardh e zi). Udhëzuesi u kontrollua nga orkestruesi kundrejt burimeve (NASM, ACE, Rodríguez-Ridao 2020, Schoenfeld 2015, Calatayud 2016, Green dhe Comfort 2007, Page dhe Ellenbecker 2020). Pas pamjes me built-in browser: karta aktive nuk zgjatet më, shenjat e seteve të ruajtura të bardha (jo prush), disqet dhe etiketa "e ndryshuar" pa vjollcë. Presin vendimet A–D të shënimit (tempo 2/2, videoja që lidh faqja e NASM, roja dhe rafti pa burim ende, këndi i Incline).

**Gjendja (15.11.2026, 05:10):** me kërkesën e përdoruesit, kontroll i dytë i burimeve në internet. Tempo bëhet "Poshtë 2 s · lart 1 s" (Wilk dhe kolegët 2021: ulja më e ngadaltë me ngritjen më të shpejtë; Korakakis, Schoenfeld dhe kolegët 2023: 2–8 s për përsëritje), në vend të tempos 2/2 të një protokolli studimi. Siguria ka tani burim: NSCA Standards and Guidelines 2017, Standard 3.2 (roja dhe rafti), ACSM dhe NASM (dhimbja do të thotë ndalo). Këshillat e avancuara janë 5, me ACSM Position Stand 2026 dhe rishikimin e Korakakis. Për Incline rekomandohet 30° (Rodríguez-Ridao 2020, Lauver 2016). Videoja mbetet ajo që lidh faqja e NASM; video në kanalet e NSCA, ACE ose NASM nuk u gjet. Bordet u panë me built-in browser.

**Gjendja (15.11.2026, 05:25):** me kërkesën e përdoruesit, raundi i tretë i burimeve, edhe në YouTube. Videoja kryesore është nga kanali zyrtar i NASM ("How to do a Barbell Bench Press | Proper Form & Technique", 0:26; "Sports Lodge" i shënimit të mëparshëm ishte lexim i gabuar i WebFetch-it). Faqja e ushtrimit ka seksionin "Më shumë video" me tri video nga autorë me titull (Jordan Feigenbaum, MD; Dr. Aaron Horschig, DPT, CSCS), të gjitha të hapura me built-in browser. Burime të reja: Jim Stoppani, PhD (Bench Press Master Class: pesë pikat e kontaktit, ulja drejt pjesës së poshtme të gjoksit) dhe Faigenbaum e Westcott, Youth Strength Training (Human Kinetics). Sinjali 3 te seanca bëhet "Bërrylat rreth 45° nga trupi". Pyetje e re te shënimi i kanavacës (B): a pranohen MD dhe DPT si ekspertë me titull. Vendimet A–E presin.

**Gjendja (15.11.2026, 05:35):** përdoruesi pranoi mjekët (MD) dhe fizioterapeutët (DPT) me titull si ekspertë (vendimi B; SPEC §0.3g). Videot e Bench Press janë te të dhënat e app-it, `src/program/exercise-videos.ts` (me provat), pas kontrollit me built-in browser: titulli, kanali, kohëzgjatja dhe luajtja brenda app-it (të katërtat po). Videoja e NASM zgjat 0:25 si te player-i (jo 0:26): u ndreq te bordet. Lëshimi i Etapës 3 merr ID-në V2-E3-25, sepse E3-20 ishte dy herë.

**Gjendja (15.11.2026, 06:20):** me kërkesën e përdoruesit ("kontrollo për të gjitha ushtrimet"), videot e 66 ushtrimeve të Shortcut to Size (pjesë e E3-23), me built-in browser: kërkimi në YouTube (dy kalime, 0 gabime), pastaj 146 video të hapura një nga një (titulli, kanali, kohëzgjatja, luajtja brenda app-it, prezantuesi te RP) dhe miniaturat për titujt e paqartë të NASM. 62 ushtrime kanë videon kryesore dhe deri në 3 të tjera; 4 pa video nga burimet e pranuara (`WITHOUT_VIDEO`). Kopja lokale u krahasua me të dhënat e shfletuesit me SHA-256 (e njëjtë). Variantet janë të shënuara te komentet. Kanalet dhe titujt e autorëve u kontrolluan: Jeff Cavaliere, MSPT, CSCS; Dr. Mike Israetel, PhD (vetëm videoja ku përshkrimi e emëron).

**Gjendja (15.11.2026, 06:40):** përdoruesi kërkoi video edhe për 4 ushtrimet pa burim ("add video"). Me built-in browser dhe me kontrollin e titujve në internet: Incline Cable Flye nga J2FIT (Michael Dewar, M.Ed., CSCS), me Champion PT and Performance si video shtesë; Oblique Crunch nga HealthspanMD (Robert Todd Hurst, MD); Cable Woodchopper nga Champion PT and Performance (klinika e Mike Reinold, PT, DPT). Machine Crunch mbetet pa video: gjetëm vetëm videon e prodhuesit (Hammer Strength), që nuk është burim i pranuar. Kanali "Dr. Kelsey Redman, PT, DPT" mbeti jashtë, sepse titulli nuk u vërtetua jashtë kanalit.

**Gjendja (15.11.2026, 08:10), E3-21 vala 0:** përdoruesi zgjodhi udhëzuesin e plotë për të gjitha ushtrimet (PLANI-UDHEZUESIT.md). 8 agjentë kërkimi (Sonnet) shkruan grupet, 8 kontrollues (`vrull-reviewer`) i lexuan burimet pa e parë punën, agjentët ndreqën gjetjet (P1: atribuime të gabuara, burime pa autor, lëvizje e huazuar nga një ushtrim tjetër). 53 nga 66 ushtrime kanë udhëzuesin te `src/program/guides/`; 13 pa burim të pranuar për teknikën (lista te plani). Fushat e tempos u bënë `eccentricS`/`concentricS`. Mospërputhjet e burimeve dalin te udhëzuesi me emrat e të dyja anëve; lista për përdoruesin është te raporti i valës.

## V2-E3-19 · Sot i ri

Bordet te faqja "0.40 · Mëso", rreshtat 4 dhe 5: dita e stërvitjes, e diela, dita e pushimit, fleta e një dite të kaluar dhe e një të ardhshme, plus story-t e gjendjes së ditës dhe "A e dije?". Rregullat: SPEC §0.3f (V57). **Pranimi:** përdoruesi i miraton ose i komenton; kodi nis pas miratimit dhe del me 0.40.0.

**Gjendja (15.11.2026, 02:55):** 5 bordet e Sot-it të ri u bënë pas pyetjeve Q1–Q6, u panë me built-in browser dhe u ndreqën (pikat e së dielës sipas numrave të ushqimit dhe ujit). Presin komentet.

**Gjendja (15.11.2026, 03:05):** përdoruesi kërkoi ikona dhe ndërveprim te kalorit, proteina dhe uji, ose një ide më unike. Rreshti 6 ka dy variante: A (matësit e gjallë: flaka me harkun e kalorive që mbeten, kofsha me 9 segmentet e vakteve, gota që mbushet; prekja e ujit shton 250 ml me "Zhbëj", shtypja e gjatë jep gotë, kanaçe, shishe) dhe B (A + "Ritmi i ditës" 07:00 → 23:30 me vaktet e orarit të app-it, stërvitjen dhe "Tani"). Pas pamjes: ikonat u bënë të dallueshme dhe vala e ujit u bë gotë anash, që të mos presë numrin. Pret zgjedhjen A ose B.

**Gjendja (15.11.2026, 03:25):** me komentin e përdoruesit te bordi B ("më interaktive dhe unike"), Ritmi i ditës u bë hark dielli 07:00 → 23:30 me "Tani" si diell prushi, pikat e vakteve dhe stërvitjen; çdo pikë preket, rrëshqitja e gishtit tregon momentin në qendër (bordi "B, rrëshqitja mbi hark") me "Kthehu te tani". U pa me built-in browser.

**Gjendja (15.11.2026, 03:30):** përdoruesi e gjeti harkun shumë të gjatë: Ritmi u kthye në vijë të ngjeshur, me ndërveprimin mbi vijë: prekja e pikës hap vaktin, rrëshqitja tregon një flluskë me çastin (bordi "B · Rrëshqitja mbi vijë"), shtypja e gjatë mbi një vakt që vjen e lëviz në orë tjetër dhe vaktet pas tij lëvizin bashkë, sipas V35 (bordi "B · Lëvize vaktin"). U pa me built-in browser.

**Gjendja (15.11.2026, 03:32):** përdoruesi zgjodhi B me rekomandimin; u shkrua te SPEC V57 dhe §0.3f (matësit e gjallë, Ritmi i ditës me tri prekje). Bordet A dhe harku mbeten vetëm si histori e kanavacës.

**Gjendja (15.11.2026, 03:50):** rishikimi kritik i të gjitha bordeve të 0.40 gjeti 6 kundërshti dhe i ndreqi: mëngjesi, dita e pushimit dhe e diela pa elementet e B-së; fletët e ditës mbi Sot të vjetër; vargu i Mëso-s me prush; faqja EN pa muskujt; njoftimi i ujit me një vlerë tjetër nga pllaka; përsëritjet e Javës 3 (9–11 në vend të 6–8 nga `LADDERS`, edhe te pushimi). Faqja e kanavacës u bë "0.40 · Final: Sot dhe Mëso" me katër rreshta (Sot, story-t, kuizi dhe Mëso, Mëso në kontekst) dhe shënimin përmbledhës; bordet e zëvendësuara nga V57 (Sot me "A e dije?", Sot i së dielës me kuizin, varianti A) kaluan te faqja "0.40 · Arkiva". Të gjitha u panë me built-in browser. Pret miratimin "Final" të përdoruesit.

**Gjendja (15.11.2026, 04:00):** përdoruesi miratoi vendimin 6: për "Pak histori" dhe "Prejardhja" pranohen edhe revistat me redaksi dhe institucionet kulturore (SPEC §0.3e). Vendimet e tjera dhe "Final" presin.

## V2-E3-01 · Bordet e dizajnit 0.24

Faqja "0.24 · Gatishmëria" te kanavaca, në 390 px dhe në tri temat. Bordet:
- Sot me kartën "Si ndihesh sot?";
- check-in-i;
- Sot me gatishmëri të ulët, me sugjerimin dhe pamjen e lodhur;
- Sot me gatishmëri të lartë;
- fleta "Gati";
- seanca më e lehtë;
- stërvitja e shtyrë;
- Cilësimet › Pamja;
- një bord në anglisht.

Shënimi "Si ta komentosh" rendit vendimet që duhen miratuar. **Pranimi:** përdoruesi i miraton ose i komenton.

**Gjendja (10.11.2026, 00:40):** përdoruesi i miratoi të 9 vendimet pa ndryshime. Kodi i E3-02 … E3-07 është te `main`. Migrimet `daily_states` dhe `daily_states_v2` (me `daily_choices`) i jep përdoruesi; e para u aplikua dhe u kontrollua me SELECT, e dyta pret. Rishikimi në tri akse gjeti 1 P1 (seanca pa pamjen e lodhur) dhe 10 P2. U ndreqën të gjitha, secila me provë që bie para ndreqjes. Gjendja e provave: 1 617 kaluan, lint dhe build të pastër. Prova e Android-it nuk u nis, sepse vala nuk prek native-n dhe tekstet e saj i ruan `smoke-texts.test.ts`; niset me valën e Health Connect. Mbetet QA në telefon me APK-në e provës.

**Gjendja e mëparshme (09.11.2026, 23:35):** 9 bordet janë te faqja "0.24 · Gatishmëria", me shënimin "Si ta komentosh" dhe 9 vendimet. I shkruan tre agjentë me Sonnet, sipas brief-it të përbashkët, dhe orkestruesi i njësoi. Presin komentet e përdoruesit.

## V2-E3-10 · Trupi 3D: drita, shkëlqimi dhe kamera e lirë

Jashtë planit të Etapës 3, me kërkesën e përdoruesit (11.11.2026): koncepti u vizatua te kanavaca (faqja "Trupi 3D · drita dhe kamera", 8 borde me pamje nga modeli i vërtetë), përdoruesi kërkoi të ndërtohet siç është vizatuar. Rregullat: SPEC §11, "Drita dhe shkëlqimi" dhe "Kamera e lirë te Trupi" (V53). Numri E3-09 i përket "Makinës së kohës" (dega `makina-e-kohes`).

- Skena e përbashkët: tri drita, lëkura si xham, shkëlqimi i toneve me `glow` (drita nga brenda, kontura, aureola), dyshemeja; Ditë pa dritë të shtuar.
- Trupi: kamera e lirë, shina e këndeve në vend të "Shiko mbrapa", "Pamja e plotë", ndihma e gjesteve, karta e muskulit me ushtrimet e programit në vend të çipit.
- Logjika pa UI me prova përpara kodit: `body/model-camera.ts`, `body/model-look.ts`.

**Pranimi:** Trupi në 390 px në tri temat dhe në anglisht përputhet me bordet; ekranet e tjera me modelin (Shtresat, Trupi sipas matjeve, muskujt e ushtrimit, Sot) vizatohen pa gabime me dritën e re; `npm test`, `npm run lint`, `npm run build` kalojnë; rrjedhshmëria provohet në telefon.

**Gjendja (11.11.2026):** me fjalën e përdoruesit kodi u bashkua te `main` dhe doli me 0.24.0 (V2-E3-11), bashkë me gatishmërinë. QA në Chrome headless (WebGL me CPU), 390 px: Trupi në OLED, Natë, Ditë dhe anglisht, shina, zvarritja, dy gishtat, "Pamja e plotë", karta dhe fleta, dhe katër ekranet e tjera me modelin; pa scroll anësor, prekjet 44 px, asnjë gabim në konsolë. Mbetet prova në telefon: rrjedhshmëria me aureolat, dhe kush e merr zvarritjen vertikale (faqja te trupi i plotë, modeli kur kamera është afruar), që shfletuesi i provës nuk e imiton.

## V2-E3-11 · Lëshimi 0.24.0

Gatishmëria (E3-02 … E3-07) dhe Trupi 3D (E3-10) dalin më herët se 0.40.0, me kërkesën e përdoruesit (V54), që t'i provojë në telefon. Versioni te `package.json`, "Çfarë ka të re" te `docs/whats-new/0.24.0.txt`. Migrimet `daily_states` dhe `daily_states_v2` janë te Supabase (SELECT më 11.11.2026: `daily_choices` ekziston; `daily_states` ka `recovery` dhe `sore_trained`, pa `choice`).

**Pranimi:** prova e Android-it kalon, Release-i `v0.24.0` del me APK-në dhe përditësimi brenda app-it e ofron; përdoruesi kalon listën e `docs/PROVA-NE-TELEFON.md`, me hapat e Trupit 3D.

**Gjendja (11.11.2026, 02:53):** doli. Porta e lëshimit kaloi në nisjen e parë (prova e Android-it, lint, provat, build, nënshkrimi), Release-i `v0.24.0` ka APK-në (30,4 MB) dhe `latest.json` te Supabase u përditësua në 02:52. CI te `main` është e gjelbër. Mbetet lista e `docs/PROVA-NE-TELEFON.md` nga përdoruesi, sidomos pika 5: rrjedhshmëria e Trupit 3D dhe gjestet me gisht.

## V2-E2-00 · Pastrimi i E1

Lista te "Pas rishikimit të E1", si detyrë e parë e etapës, pa ndryshuar sjelljen. **Pranimi:** `npm test`, `npm run lint`, `npm run build` kalojnë; provat e2e të reja për `week_weights`, `form_videos` dhe `ai_usage` kalojnë me përdorues prove të përkohshëm, i fshirë pas provës.

**Gjendja (09.11.2026):** gati. `settingsRow` dhe `syncedSetting` (gjuha, sfondi) te `data/settings-row.ts`; `numberOrNull` te `lib/number.ts`; `describeSync` u hoq (ekrani përdor `syncSummary`, provat e kohës kaluan atje); `weekWeightsView` jep `block: ProgramWeek` në vend të tekstit shqip; tipi `ProgramWeek` te `program/types.ts`; `programmeHome` → `activeProgramHome` ("Programi aktiv"); kodet e gabimeve të importit te `shared.ts` (`IMPORT_ERRORS`); `MusicPlugin.text` dhe `switchTo` për të dy klasat Java; ngjyra e njoftimeve nga `@color/notification_ember`. Provat e2e (7/7) kaluan me përdorues të përkohshëm, i fshirë pas provës; pastrimi i tyre nuk prek më `ai_usage`, që app-i nuk e shkruan. Java kontrollohet nga build-i i Android-it te prova e lëshimit.

## V2-E2-01 · Bordet e dizajnit 0.21

Borde të shpejta në stilin Vrull, në tri temat, shqip, në 390 px: faqja Objektivat (me "Di yndyrën time"), hapi i objektivave te hapat e parë, karta e kontrollit javor te Sot, Plani im (vakti, ndërrimi i ushqimit, porcioni, shto/hiq vakt), oraret e vakteve, karta e ujit te Sot, njoftimi i vaktit me dy butona (edhe në ekranin e kyçur), dita e humbur te Sot dhe te java, "Shto suplement" me "Fotografo etiketën". **Pranimi:** përdoruesi i komenton; ndryshimet shkruhen te SPEC para kodit.

**Gjendja (08.11.2026):** 12 bordet janë te kanavaca "Training Hub v2 · Vrull", faqja "0.21 · Ushqimi dhe dita" (OLED, shqip, me numrat e përdoruesit); presin komentet. Temat Natë dhe Ditë dhe anglishtja vijnë pas komenteve, që të mos përsëriten ndryshimet.

**Gjendja (09.11.2026):** përdoruesi i pranoi bordet pa ndryshime ("me bordet jam ok"). Bordet e Natës, të Ditës dhe në anglisht nuk u bënë veç: ekranet e ndërtuara u kontrolluan në 390 px në tri temat dhe dy gjuhët (QA në shfletues, pa scroll anësor, prekjet 44 px), që zë vendin e tyre për 0.21.

## V2-E2-02 · Kalkulatori i objektivave

Logjika pa UI te `src/nutrition/`, me prova përpara kodit, sipas Shtojcës C: Mifflin-St Jeor, Cunningham me yndyrën, US Navy nga perimetrat, aktiviteti, dita e stërvitjes, ritmi, makrot, kufijtë, rrumbullakimi, mirëmbajtja e njohur. **Pranimi:** shembulli i Shtojcës C del saktë (2 630 / 2 930 kcal, 176 g P, 79 g Y, 304 / 379 g K); kufijtë (1 500 / 1 200 kcal, karbohidratet ≥ 50 g, yndyra ≥ 20%) kanë prova; të njëjtat hyrje japin të njëjtat numra në të dy gjuhët.

**Gjendja (08.11.2026):** gati: `src/nutrition/calculator.ts` (`calculateTargets`, `navyBodyFat`) me 17 prova përpara kodit, të kontrolluara me mutacion (stërvitja 3,4 kcal/kg, yndyra 20%, 7 700 kcal/kg, kufiri i kalorive). Ekranet ende përdorin `nutritionTargets` deri te E2-03.

## V2-E2-03 · Faqja Objektivat

Sipas bordit dhe §9: Ushqimi › Objektivat, hapi te hapat e parë për përdoruesit e rinj, fushat e reja te `user_settings` (gjinia, viti i lindjes, gjatësia, aktiviteti, qëllimi, ritmi, proteina dhe yndyra g/kg, mirëmbajtja e njohur), të sinkronizuara. "Ruaj" vlen nga sot; objektivat e ruajtura të ditëve të kaluara mbeten. Përdoruesi ekzistues pa këto fusha sheh te Ushqimi një kartë "Llogarit objektivat e tua" dhe deri atëherë objektivat e vjetra. **Pranimi:** pas "Ruaj", Sot dhe Ushqimi tregojnë objektivat e reja; dje mbetet me të vjetrat (provë); shqip dhe anglisht; tri temat në 390 px.

**Gjendja (09.11.2026):** kodi dhe provat gati: `data/targets-profile.ts` (profili, `targetsFor`, `saveTargetsProfile` që rillogarit objektivat e ruajtura nga sot), `routes/nutrition-targets.tsx` (faqja, fletët e yndyrës dhe të mirëmbajtjes), hapi 4 nga 5 te hapat e parë me "Më vonë", ftesa dhe lidhja te Ushqimi. Migrimi `20261109090000_user_settings_targets.sql` pret përdoruesin (SQL Editor; `apply_migration` u refuzua). Mbetet kontrolli i pamjes në 390 px në tri temat, bashkë me ekranet e tjera të 0.21 para lëshimit.

## V2-E2-04 · Kontrolli javor

Logjika pa UI (pesha trend, mirëmbajtja e vërtetë, propozimi me gjysmën e diferencës dhe ±150 kcal, kushtet 4 ditë + 1 peshim) dhe karta te Sot dhe te Objektivat; pranimi ruhet si korrigjim me datë, i sinkronizuar. **Pranimi:** prova me javë sintetike: shtim i ngadaltë → +kcal, shtim i shpejtë → −kcal, të dhëna të pakta → pa propozim; "Po" ndryshon objektivat nga sot, "Jo tani" e heq kartën deri të hënën tjetër.

**Gjendja (09.11.2026):** kodi dhe provat gati: logjika `nutrition/weekly-check.ts` (pesha trend, mirëmbajtja e vërtetë me të njëjtën energji për kg si kalkulatori, ditët e regjistruara me ≥ 50% të objektivit, propozimi), `data/weekly-check.ts` (java e rishikuar, vendimi te tabela e re `weekly_checks`, Dexie versioni 7), korrigjimet e pranuara te objektivat (`targets-profile.ts`: `adjustments`, `withAdjustment`, karbohidratet ≥ 50 g) dhe rillogaritja e objektivave të ruajtura nga dita e pranimit. Karta `routes/weekly-check-card.tsx` te Sot dhe te Objektivat, me grafikun e 14 ditëve; te Objektivat edhe rreshti "Korrigjimet javore" dhe historia. Emri në kod dhe në anglisht është "weekly check/review", jo "check-in" (fjalori; check-in-i i mëngjesit është tjetër gjë). Migrimi `20261109120000_weekly_checks.sql` pret përdoruesin.

## V2-E2-05 · Plani im

Plani i përdoruesit për ditën e stërvitjes dhe të pushimit, nga shablloni i Jimit (tabelat `meal_templates` dhe `recipe_items` ose tabelë e re, sipas asaj që i përshtatet më mirë sinkronizimit). Shkallëzimi i porcioneve te objektivat me rrumbullakimin në njësi (logjika me prova përpara), ndërrimi i ushqimit (zëvendësimet e PDF-së së pari, pastaj ushqimet me makro të afërta), ndryshimi i porcionit, shto/hiq artikull dhe vakt, "Kthe planin e Jimit". "Regjistro <vaktin>" te Ushqimi regjistron artikujt e Planit tim. **Pranimi:** me objektivat e shembullit totali i Planit tim bie brenda ±5% te kcal dhe ±10 g te proteina (provë); një ndërrim ruhet dhe sinkronizohet; plani i ditës së pushimit nuk prek atë të stërvitjes.

**Gjendja (09.11.2026):** kodi dhe provat gati. Logjika: `nutrition/my-plan.ts` (`jimPlan`, `scalePlan` me dy faktorë për ushqimet me proteinë dhe të tjerat, rrumbullakimi në njësi dhe një kalim që e afron totalin te të katër makrot; `jimSwaps` sipas llojit të ushqimit, porcioni që mban proteinën ose kaloritë). Për përdoruesin: stërvitje 2 881 kcal / 177 P / 383 K / 80 Y (objektivi 2 930 / 176 / 379 / 79), pushim 2 594 / 177 / 306 / 81. Ruajtja: `data/my-plan.ts` te `meal_templates` (një rresht për vakt dhe lloj dite, `items` jsonb; skema e v1 mjafton, pa migrim); ndryshimi i parë ruan gjithë ditën, që vaktet e tjera të mos lëvizin më vetë. Faqja `routes/my-plan.tsx` (Ushqimi › Plani im): totali kundrejt objektivave, vaktet, fleta e vaktit (porcioni me hapin e njësisë, hiq, ndërro, shto ushqim, "Ruaj vaktin") dhe fleta e ndërrimit (ushqimet e Jimit, ushqimet e përdoruesit, kërkimi, ndryshimi në kcal); "Kthe planin e Jimit" me konfirmim. "Regjistro" te Ushqimi regjistron artikujt e Planit tim. Ndryshim nga bordi: "Shto vakt" dhe "Hiq vaktin" nuk dalin këtu, sepse numri i vakteve jeton te Oraret e vakteve (V35, nga nesër); faqja ka lidhjen "Oraret e vakteve".

**Gjendja (09.11.2026, pas rishikimit):** zëvendësimet e PDF-së u shtuan (`nutrition/pdf-swaps.ts`: 53 ushqime në gjashtë lista, makrot nga USDA SR Legacy, artikujt `pdf:<çelësi>`; `pdfSwaps`, `pdfFoodOptions`) dhe dalin të parat te fleta e ndërrimit; "Shto ushqim" i gjen me kërkim. Rregulli "brenda objektivave" kaloi te `nutrition/my-plan.ts` (`withinPlanTargets`) me provë.

## V2-E2-06 · Oraret e vakteve

Sipas §9 dhe bordit: zgjedhja e numrit të vakteve (3–9), lëvizja dhe heqja e secilit, ora e stërvitjes për çdo ditë (jo vetëm e ditës së parë, siç bën sot `settings.tsx`), ndryshimi nga dita tjetër. Rregulli i vaktit pranë stërvitjes mbetet. Dita e ushqimit ndërrohet 3 orë para zgjimit (V46): një funksion i vetëm jep "datën e ushqimit" për një çast dhe e përdorin Ushqimi, regjistrimi, uji, suplementet, rikujtuesit dhe dita e humbur. Defekti i 0.20 ishte te Ushqimi, jo te rikujtuesit: me gjumin pas mesnate "Para gjumit" (00:30) dilte "Pa regjistruar" gjithë ditën dhe dita ndërrohej në mesnatë. Rikujtuesit e kishin datën e duhur me një rregull "ora para 04:00 = nesër", që tani zëvendësohet nga minutat e orarit (`ScheduledMeal.minutes`). **Pranimi:** prova të logjikës për 3, 5 dhe 9 vakte, për stërvitjen në mëngjes dhe në mbrëmje, dhe për gjumin pas mesnate (zgjimi 08:20, gjumi 01:00: "Para gjumit" del në 00:30 të ditës tjetër kalendarike, por i përket ditës së ushqimit që mbaron); orari i ri del te Ushqimi dhe te rikujtuesit nga dita tjetër.

**Gjendja (09.11.2026):** kodi dhe provat gati: `nutrition/food-day.ts` (V46), minutat e vakteve te orari dhe te rikujtuesit, `data/schedule-settings.ts` (ora e stërvitjes për çdo ditë, plani i vakteve nga nesër me planin e mëparshëm për sot), faqja `routes/meal-times.tsx` (Ushqimi › Oraret e vakteve) dhe lidhja te Ushqimi. Migrimi `20261109110000_user_settings_meal_plan.sql` pret përdoruesin. Fleta "Oraret" te Cilësimet mbetet si ishte (një orë për të gjitha ditët).

## V2-E2-07 · Uji

Tabela e re e ujit (ml, ora, data), karta te Sot me një prekje dhe "Kthe mbrapsht", totali te Ushqimi, objektivi sipas §9. **Pranimi:** një gotë ruhet pa internet dhe sinkronizohet; objektivi ndryshon me llojin e ditës; prekja 44 px, tri temat.

**Gjendja (09.11.2026):** kodi dhe provat gati: `nutrition/water.ts` (objektivi), `data/water.ts`, tabela `water_logs` (Dexie versioni 6, migrimi `20261109100000_water_logs.sql` pret përdoruesin), karta te Sot me "Kthe mbrapsht" për 6 s, totali te Ushqimi. Data e ditës kalon te dita e ushqimit (V46) me E2-06.

## V2-E2-08 · Rikujtuesit e zgjuar

Sipas §13 (V37): pa rikujtues për atë që është regjistruar (edhe pas sinkronizimit), butonat te njoftimi, kufiri ditor dhe bashkimi, orët e qeta, uji sipas ritmit, heshtja pas 3 ditëve të injoruara. Butonat ndjekin modelin e `SessionActionReceiver` (E1-08): PendingIntent i qartë, veprimi ruhet në radhë native, app-i e zbaton sapo hapet ose kthehet, njoftimi bëhet "U regjistrua"; punojnë edhe me ekran të kyçur. **Pranimi:** prova të planit për çdo rregull; në emulator (pjesë e re e provës së Android-it, `rikujtuesit`): "Hëngra si në plan" nga ekrani i kyçur regjistron vaktin dhe rikujtuesi tjetër i tij nuk vjen; "Shty 30 min" e rikthen njoftimin.

**Gjendja (09.11.2026):** kodi dhe provat gati: plani `reminders/plan.ts` (kufiri 4 sipas përparësisë, pa të regjistruarat, uji sipas ritmit, orët e qeta, të heshturit, butonat dhe teksti pas prekjes, trupat nga Plani im, vaktet pas mesnate kur planifikohet pas 00:00), `reminders/ignored.ts` (3 ditë të injoruara), `data/reminders.ts` (cilësimet te jsonb, të dhënat, heshtja), `data/reminder-actions.ts` (zbatimi i radhës, "Kthe mbrapsht"), plugin-i native `RemindersPlugin`/`ReminderNotifier`/`ReminderReceiver` (alarmet, butonat, shtyrja, radha, ditari, rinisja pas ndezjes; kompilohet me gradle lokalisht), Cilësimet › Rikujtuesit (uji, orët e qeta, "Ndize përsëri") dhe pjesa `rikujtuesit` te prova e Android-it (ekrani i kyçur, procesi i vrarë, shtyrja, kthe mbrapsht). Mbetet: prova e Android-it në CI.

**Gjendja (09.11.2026, pas rishikimit):** butonat lexojnë rikujtuesin që njoftimi tregon (`shown` te `ReminderNotifier`), jo listën e re: plani i ri u jep id-të të tjerëve dhe shtyrja që ra hiqet nga lista. "U regjistrua" mbetet me "Kthe mbrapsht" deri në 10 minuta edhe kur plani i ri heq njoftimet e vaktit; "Kthe mbrapsht" hyn gjithnjë në radhë. Zbatimet njëkohësisht rreshtohen; plani rinovohet pas çdo sinkronizimi. Uji: një rikujtues në ditë edhe me një planifikim të dytë; heshtja e ujit kur nuk u regjistrua asnjë gotë. Dita e humbur te rikujtuesi përdor rregullin e Sot (`missedYesterday`) dhe kërkon program me stërvitje. Prova e Android-it shton shtyrjen që vjen sërish dhe id-në e ripërdorur.

## V2-E2-09 · Dita e humbur

Sipas §13 (V38): gjendja "E humbur" te java (Sot, Programi), karta dhe njoftimi i mëngjesit "Dje nuk u stërvite. Stërvitja N sot?", "Po" e bën sot ditë stërvitjeje (lloji i ditës, objektivat, orari), "Jo" e lë. **Pranimi:** prova me kalendarë: një ditë e humbur, dy rresht, dita e humbur e shtunë me javën që mbyllet; treguesi nuk lëviz pa seancë.

**Gjendja (09.11.2026):** kodi dhe provat gati: logjika `program/missed-day.ts` (dita e humbur, pyetja e sotme, ditët rresht), `data/missed-day.ts` (seancat, llojet e ditëve me dorë, "Po"/"Jo" si lloji i ditës së sotme, pa tabelë të re), gjendja "E humbur" te java e Sot me legjendën, karta `routes/missed-day-card.tsx`, "E humbur: …" te stërvitja e radhës te Programi, njoftimi i mëngjesit te `reminders/plan.ts`. Ditët e stërvitjes te java marrin unazën `subtle` të bordit, që legjenda të përputhet.

## V2-E2-10 · Suplementet e mia

Sipas §10: "Shto suplement" me dorë, makrot për lugë dhe regjistrimi te ushqimi për pluhurin e proteinës, ndryshimi dhe heqja; funksioni `supplement-label` (Supabase, JWT, kufiri dhe rezervimi i AI-së si te `program-import`, logjika në modul pa Deno me prova, `tsc` i funksioneve) që lexon foton e etiketës. Fotoja nuk ruhet. `ai_usage.feature` ka nevojë për vlerën e re (`supplement_label`) me migrim. **Pranimi:** etiketa e vërtetë e një whey-i lexohet saktë (provë me përdorues të përkohshëm, si te importi); pa internet fleta punon me dorë; "E mora" te proteina shton makrot te vakti një herë.

**Gjendja (09.11.2026):** kodi dhe provat gati: `data/supplements.ts` (shto, ndrysho, hiq; proteina me makro për lugë dhe "Numëroje te ushqimi": "E mora" shton te vakti një regjistrim me ushqimin e suplementit, një herë, edhe nga rikujtuesi), evidenca "E panjohur", faqja `routes/supplement-editor.tsx` (me dorë, "Fotografo etiketën", "Nga etiketa" me fushat e palexuara, pa internet), lidhjet te fleta e suplementeve, rreshti "Etiketat e suplementeve" te Cilësimet › AI, dhe funksioni `supplement-label` (logjika dhe rrjedha pa Deno me prova, një kufi me importin; prova kontrollon që modeli, çmimet, kursi dhe kufiri janë të njëjta). Migrimi `20261109130000_supplements_custom.sql` pret përdoruesin; pas tij: vendosja e funksionit dhe prova me etiketë të vërtetë me përdorues të përkohshëm.

**Gjendja (09.11.2026, pas migrimeve):** katër migrimet e 0.21 u zbatuan nga përdoruesi (kontrolluar me lexim: tabelat me RLS dhe katër politikat, kolonat, kufizimet, indekset; këshilluesi i sigurisë pa gjë të re). Funksioni `supplement-label` u vendos (v1, verify_jwt). Prova me një përdorues të përkohshëm: një etiketë whey e vizatuar (Nutrition Facts, për lugë dhe për 100 g, kJ dhe kcal) u lexua 8 nga 8 (emri, proteinë, 1 lugë, 30 g, 113 kcal, 26 g proteinë, 1,2 g karbohidrate, 0,3 g yndyrë) për 2,7 s dhe 0,004 €; një foto pa etiketë kthen `not_label` (422) me koston e ruajtur; pa hyrje 401. Me vendimin e përdoruesit (09.11.2026) leximi kaloi te Claude Haiku 5.5 (v2 e funksionit; rezervimi 0,01 €): e njëjta etiketë 8 nga 8 dy herë, 0,9–1,6 s, 0,0002 €; fotoja pa etiketë `not_label`. Përdoruesi i provës u fshi. Mbetet: etiketa e vërtetë e whey-t të përdoruesit, nga telefoni pas lëshimit.

## V2-E2-11 · Lëshimi 0.21.0

Rishikimi në tri boshtet, provat e plota, prova në emulator (pjesët e reja dhe `instalimi`), `docs/whats-new/0.21.0.txt`, pyetet përdoruesi, publikimi. **Pranimi:** të gjitha kontrollet jeshile; përdoruesi e merr 0.21.0 nga app-i.

**Gjendja (09.11.2026):** lëshuar si v0.21.0 (`TrainingHub-0.21.0.apk`, rreth 30 MB) pas pëlqimit të përdoruesit. Para lëshimit: rishikimi në tri boshtet (ndreqjet e P1 dhe P2 me prova), 1 261 prova, lint dhe build, QA në 390 px në tri temat dhe dy gjuhët, prova e plotë në emulator (83 kontrolle) dhe ajo e release-it, migrimet e zbatuara nga përdoruesi dhe të kontrolluara, funksioni i etiketës i provuar me përdorues të përkohshëm. Mbetet nga përdoruesi: oraret te Cilësimet (zgjimi 08:20, gjumi 01:00, stërvitja 21:00) dhe etiketa e whey-t nga telefoni.

## V2-E2-12 · Bordet e dizajnit 0.22

Kutia e AI-së te Sot (shkrimi, mikrofoni i tastierës, pyetja kur mungon diçka, përmbledhja për konfirmim), trajneri, foto e ushqimit, makrot e shpejta, të fundit dhe të preferuarat, "Si dje", kufiri te Admini. **Pranimi:** përdoruesi i komenton para kodit.

**Gjendja (09.11.2026):** 9 bordet janë te kanavaca "Training Hub v2 · Vrull", faqja "0.22 · AI dhe ushqimi i shpejtë" (OLED, shqip, me numrat e përdoruesit): Sot me kutinë, pyetja, përmbledhja, setet, trajneri, pa internet, kufiri te Admini, vakti i shpejtë, makrot. Foto e pjatës mbetet bordi ekzistues te "Vrull · Ekranet". Shënimi "Si ta komentosh" liston 9 vendimet që presin përgjigjen; kodi nis pas komenteve.

**Gjendja (09.11.2026, 09:54):** përdoruesi kërkoi ndërtimin ("mund t'i ndërtojmë?") pa komente mbi borde; sipas udhëzimit të tij të përhershëm ("vazhdo vetë me rekomandimet") bordet merren të pranuara me 9 vendimet e rekomanduara, të shkruara te SPEC (V40–V42, §9 "Kutia e AI-së").

## V2-E2-13 · Kutia e AI-së: ushqimi, uji, suplementet

Funksioni `log-parse` (JWT, kufiri, rezervimi, prompt caching me kontekstin e përdoruesit: Plani im, ushqimet dhe porcionet e tij, suplementet, të shpeshtat, shembuj në shqip) kthen një draft me ushqime (me gramë dhe vakt), ujë dhe suplemente; pyet vetëm kur mungon ora ose sasia; përmbledhja te Sot konfirmohet me një prekje dhe çdo rresht ndryshohet ose hiqet. **Pranimi:** mesazhi shembull i përdoruesit (08.11.2026, proteina në 07:00, tostet dhe vezët në 12:00, gjysmë pule dhe panetone në darkë, kreatina) jep regjistrimet e duhura pas një konfirmimi (provë me AI-në e vërtetë); pa internet kutia thotë që kërkon rrjet dhe ruan tekstin.

## V2-E2-14 · Kutia e AI-së: setet

Po ajo kuti regjistron sete te seanca e sotme ose e kaluar ("dje bëra 3×10 Bench 60 kg"), me përmbledhjen dhe konfirmimin; ushtrimet përputhen me programin dhe bibliotekën, të pasigurtat pyeten. **Pranimi:** setet e konfirmuara dalin te seanca dhe rillogarisin e1RM-në dhe rekordet; provë me AI-në e vërtetë.

## V2-E2-15 · Trajneri

Pyetjet e lira te po ajo kuti marrin përgjigje të shkurtra nga të dhënat e përdoruesit (objektivat, ushqimi i ditës, plani, stërvitjet e fundit), pa këshilla mjekësore. **Pranimi:** "Sa proteinë më mbetet sot?" dhe "Çfarë stërvitje kam nesër?" përgjigjen saktë nga të dhënat; kostoja numërohet te kufiri.

## V2-E2-16 · Ushqimi më i shpejtë

Foto e ushqimit me AI (vlerësim, gjithmonë me konfirmim), makrot e shpejta (kcal dhe makro pa ushqim), të fundit dhe të preferuarat me një prekje, "Si dje" për një vakt. **Pranimi:** secila regjistron me ≤ 2 prekje pas hapjes së vaktit; foto provohet me të dhëna të vërteta.

## V2-E2-17 · Kufiri i AI-së për person

Kufiri mujor për person (pronari €40, miqtë €10) në server, i ndryshueshëm nga pronari te Admini; kostot e të gjitha funksioneve me AI numërohen bashkë. **Pranimi:** prova e rezervimit me 50 kërkesa paralele për çdo funksion të ri; RLS: një mik nuk e ndryshon kufirin e vet.

## V2-E2-18 · Lëshimi 0.22.0

Si E2-11. **Pranimi:** përdoruesi e merr 0.22.0 nga app-i.


**Gjendja e 0.22 (09.11.2026, pasdite):** kodi i E2-13 … E2-17 është gati në degën main, me prova përpara (data, ekrane, funksione) dhe prova me AI-në e vërtetë (`scripts/ai-box-trial.mjs`): ushqimi, uji, suplementet, setet, pyetjet, mjeku për dhimbjen. Mbeten: (1) përdoruesi zbaton migrimin `20261109140000_ai_limits_favorites.sql` (mesazhi i 09.11 me SQL-në); (2) bërë më 09.11, deploy-i: log-parse v4 (foto + kufiri i personit), ai-admin v1, supplement-label v3, program-import v4, të katërt me `_shared/ai.ts`; pas ndreqjeve të rishikimit log-parse v5, ai-admin v2, supplement-label v4, program-import v5 (`limitReached`, ml dhe RIR të plotë); prova pa AI (403 për jo-adminin, not_image, not_pdf, bad_request) dhe me AI-në e vërtetë (rastet 1, 8, 10: titulli dhe teksti i trajnerit me të njëjtët numra); (3) bërë, prova e fotos me Haiku: sallatë makaronash me karkaleca 350 g (vlerësim, dreka), 0,00036 €; foto pa ushqim → asnjë rresht dhe fjalia "Në foto nuk dallova ushqim" (shenja `NO_FOOD_IN_PHOTO`); Haiku mjafton; (4) bërë: QA 390 px në tri temat dhe dy gjuhët (kutia, setet, trajneri, foto, fleta e vaktit, makrot, Si dje, Admini, Cilësimet › AI: pa scroll anësor, prekjet ≥ 44 px, pa gabime) dhe rishikimi në tri boshte (v0.21.0 → 0957529, 11 gjetje P0–P2 të konfirmuara nga një validator i veçantë, të gjitha të ndrequra me prova: `source_id` i veçantë për ushqimet e AI-së dhe makrot, uji mbi 2 000 ml i ndarë, RIR dhe ml të plotë, dozat e suplementit, makrot e shpejta si një porcion te konteksti, ditët te përmbledhja nga dita e ushqimit, foto te vakti i fletës, një rregull "u arrit" (`limitReached`), ai-admin me logjikën te `logic.ts`, provat që mungonin; P3: rekordi nga `e1rmRecord`, shenja e fotos si konstante, ylli si ikonë, vakti i suplementit te përmbledhja, fjalori, `shiftDate`); prova në Android (09.11): pjesa e re "kutia" kaloi (kutia me tastierën e WebView-it, makrot pa AI, foto e zvogëluar me canvas dhe te Darka e fletës); "njoftimi" ra një herë nga afati i sinkronizimit dhe kaloi në përsëritje (MESIMET); (5) fshirja e përdoruesit të provës `e2e-aibox-6cde362f@example.invalid` (SQL te mesazhi i 09.11); (6) lëshimi pas pyetjes te përdoruesi.

**Lëshuar (09.11.2026):** përdoruesi zbatoi migrimin dhe fshiu përdoruesin e provës (një përdorues te `auth.users`). Kontrolli me SELECT: `ai_limits` me RLS dhe vetëm `own_select`, pa INSERT për `authenticated`, pronari admin me 40 €, `foods.favorite_g` ekziston; pa hyrje `ai_limits` dhe `ai-admin` japin 401; këshilltari i sigurisë pa gjetje të reja. Commit-i be9b395 (versioni 0.22.0): CI dhe "APK për Android" të gjelbra, Release-i `v0.22.0` me `TrainingHub-0.22.0.apk` dhe sha256, përditësimi brenda app-it i publikuar me 7 rreshtat e `docs/whats-new/0.22.0.txt`. Mbetet: përdoruesi hap Admin › AI pas përditësimit dhe sheh veten me 40 € (lista me llogarinë e vërtetë).

**Pas rishikimit të 0.22, për pastrimin e radhës (P3, pa ndikim te përdoruesi):** një madhësi butoni për butonat me tekst të zakonshëm te fleta e vaktit dhe te kutia (7 kopje `font-text text-base font-semibold normal-case tracking-normal`); `cors`/`json`/`secretKey` dhe përshtatësi i `UsageStore` te `_shared/` (4 dhe 3 kopje); `memoryUsage` i provave te një helper; `plain` (3 kopje) dhe datat e tjera me `shiftDate`; −/+ e Adminit dhe e gramëve me `StepButton`; ushtrimet e paqarta te kutia si zgjedhje ("Dips": Chest ose Triceps) në vend të më të afërtit.

## V2-E2-19 · Bordet e dizajnit 0.23

Qëllimet javore, "Mirë se u ktheve", banderola e rekordit, përmbledhja e së dielës me kartën për ndarje, distinktivët, pamja e re e katër ekraneve, shembujt e lëvizjes (video të shkurtra ose prototip). **Pranimi:** përdoruesi i komenton para kodit.

**Gjendja (09.11.2026):** 17 bordet janë te kanavaca "Training Hub v2 · Vrull", faqja "0.23 · Motivimi dhe pamja e re" (OLED, shqip, Faza 1 · Java 3 me numrat e përdoruesit): Sot me javën, Qëllimet e javës, Mirë se u ktheve, Seanca, Pushimi me banderolën e rekordit, Mbyllja, Java jote (e diela), Karta për ndarje, Arritjet, Ushqimi, Progresi · Përmbledhja "Lëvizja e 0.23" (demo CSS me "lëvizje të reduktuar"), pastaj, pas pyetjes së përdoruesit për detaje: Sot të dielën me javën gati, java me ditën rezervë (2 qëllime nga 3, pa faj), detaji i arritjes dhe Today në temën Ditë në anglisht; ngjyrat e bordeve kaluan te tokenat e Vrullit (`ember-text` = prushi në OLED, disabled me 50%). Shënimi "Si ta komentosh" liston 12 vendimet që presin përgjigjen; kodi nis pas komenteve.

## V2-E2-20 · Qëllimet javore

Sipas SPEC §0.3c: java e hënë–e diel; stërvitja sipas ditëve të stërvitjes, ushqimi 5 ditë nga 7 (≥ 60% e kalorive), uji 5 ditë nga 7; dita rezervë një për bllok, e rillogaritur; vargu; "Mirë se u ktheve" pas 7 ditësh me peshat 90%. **Pranimi:** prova të logjikës përpara kodit për javë të plota, me ditë rezervë (një herë për bllok, jo dy stërvitje), pa objektiva, pas pushimit, me ditën e ushqimit (V46).

**Gjendja (09.11.2026):** logjika dhe të dhënat gati, pa ekrane (ato vijnë me E2-22). Rregullat: `progress/weekly-goals.ts` (java, objektivi, dita rezervë, vargu, ushqimi dhe uji, "Mirë se u ktheve", karta e së dielës); leximi: `data/weekly-goals.ts` (`weekGoalsView` për Sot dhe Qëllimet, `weekSummary(monday)` për përmbledhjen) dhe `data/welcome-back.ts` (`welcomeBack`, `setLighterFirstSession`, vetëm në telefon me `store.writeDevice`). Peshat 90% i vendos vetëm `workoutWeights` (`weekKg` = pesha e javës), ndaj Sot (`TodayView.welcomeBack`, `first.weekKg`), seanca, Programi dhe njoftimi thonë të njëjtën gjë.

## V2-E2-21 · Festimet dhe distinktivët

Sipas SPEC §0.3c: banderola e rekordit mbi pushim; e diela (njoftimi 20:00, karta te Sot, përmbledhja); karta PNG 1080 × 1350 vetëm me stërvitjen ("Ndaj", "Ruaj në galeri"); 10 arritjet (tabela `achievements`, migrim) me faqen dhe detajin. **Pranimi:** karta ndahet nga Android-i; arritjet jepen një herë dhe sinkronizohen; asnjë lëshim para migrimit.

## V2-E2-22 · Pamja e re

Sot, Ushqimi, Seanca dhe Progresi sipas bordeve, me komponentët e Vrullit. **Pranimi:** tri temat, dy gjuhët, 390 px pa scroll anësor, prekjet 44 px (`ds-screens` dhe provat e ekraneve).

## V2-E2-23 · Lëvizja

Sipas V44: kalimi rresht → detaj, numrat që rrotullohen, dridhjet e shkurtra, shtypja 100 ms, festimet vetëm te rekordet dhe qëllimet; "lëvizje e reduktuar" i fik. Pa librari të re, ose me një të verifikuar. **Pranimi:** me "lëvizje e reduktuar" asgjë nuk lëviz (provë); asnjë animacion nuk vonon një prekje.

## V2-E2-24 · Lëshimi 0.23.0

Si E2-11. **Pranimi:** përdoruesi e merr 0.23.0 nga app-i.

**Gjendja (09.11.2026, mbrëmje):** E2-20 … E2-23 janë te main (pesë degë me nënagjentë, të bashkuara nga orkestruesi): qëllimet e javës, dita rezervë, vargu, "Mirë se u ktheve" me peshat 90%, banderola e rekordit (e1RM ose pesha më e madhe për përsëritjet), çipat e seteve, Ushqimi i ri, Sot i ri, faqja e qëllimeve, e diela (njoftimi 20:00, karta te Sot, përmbledhja), karta PNG me "Ndaj" dhe "Ruaj në galeri" (GalleryPlugin), 10 arritjet (tabela `achievements`, migrimi i zbatuar nga përdoruesi dhe i kontrolluar me SELECT), Progresi me katër tab-e, lëvizja (100/150/200–250/320/600 ms, RollingNumber, lëvizja e reduktuar). Rishikimi në tri boshte (v0.22.0 → HEAD; vetëm lexues Claude, pa lexues të jashtëm): pa P0/P1; 5 P2 dhe 7 P3 të ndrequra me prova që bien pa ndreqjen (dridhja e lehtë te "Ruaj setin", zgjerimi 250 ms, ngjyrat e makrove te DESIGN.md, 90% sipas datës së seancës së hapur, provat e njoftimit dhe të galerisë, dita rezervë pa seancë, arritjet pa ri-datim nga telefoni i dytë, mesatarja e ushqimit me ditët e regjistruara, zëri i kohëzgjatjes, festimi i javës së plotë, fjalori, koka e Progresit). Prova: 1 483 kalojnë, lint dhe build të pastër; prova e Android-it: të gjitha pjesët kaluan (instalimi u përsërit vetëm pas ndreqjes së kontrollit të kartës së re dhe timeout-it të kapur të CapacitorHttp; një emulator u zhduk një herë). Pastrimet P3 që mbetën: kopjet e `atNoon`/`capitalize`/`isoWeekday`, kthimi mbrapa me fallback (10 kopje), çelësi i Sot te `SwitchRow`. Lëshimi (09.11.2026, 22:02): përdoruesi e miratoi; porta e parë ra te prova e Android-it (`triggerEvent` i Capacitor-it pas butonit mbrapa, faji i skriptit, MESIMET), e dyta kaloi. Release `v0.23.0` me `TrainingHub-0.23.0.apk` dhe SHA-256, përditësimi brenda app-it me 7 shënime. **E kryer.**

---

## TH-01 · Skeleti i projektit dhe Omal UI v2

- Vite + React + TypeScript, Tailwind v4, variantet e butonave të Omal UI v2 (cva, si shadcn), Vitest, oxlint.
- `globals.css` dhe `DESIGN.md` nga Omal UI v2 në repo; tema OLED si parazgjedhje; Inter; `tabular-nums`.
- Navigimi poshtë me pesë vende: Sot, Programi, Ushqimi, Progresi, Trupi (ekrane bosh).
- `CLAUDE.md` që tregon `docs/SPEC.md` dhe `DESIGN.md` si burime dhe rregullat e dizajnit (pa hex në komponentë, një veprim amber për ekran).

**Pranimi:** `npm run build` dhe `npm test` kalojnë; tri temat funksionojnë; në 390 px nuk ka scroll anësor.

## TH-02 · Capacitor Android dhe APK nga GitHub Actions

- Capacitor me platformën Android.
- Workflow që ndërton APK release të nënshkruar dhe e publikon si GitHub Release në çdo tag `v*`.
- Çelësi i nënshkrimit ruhet si secret i repo-s; nëse sesioni nuk i shton dot secret-et, `docs/INSTALL.md` jep hapat për përdoruesin.
- Manifesti deklaron `POST_NOTIFICATIONS` dhe `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM`.
- `docs/INSTALL.md`: instalimi i parë dhe përditësimet në telefon.

- Ikonë adaptive (me variant njëngjyrësh), nisje e zezë pa ndezje të bardhë, ekran nga cepi në cep me shiritat e sistemit sipas temës, butoni mbrapa i Android-it.

**Pranimi:** APK-ja instalohet në telefonin e përdoruesit, hapet, dhe një version i ri instalohet mbi të vjetrin pa humbur të dhëna.

## TH-03 · Skema e Supabase, RLS, Auth, Storage

- Migrime për tabelat e §15, me `user_id`, `updated_at`, `deleted_at` dhe RLS në secilën.
- Auth me email dhe fjalëkalim; llogaria e vetme krijohet nga paneli i Supabase dhe regjistrimet e reja çaktivizohen që në fillim.
- Bucket privat `progress-photos` me rrugë `<user_id>/...` dhe RLS te `storage.objects`.
- Datat e ditarit dhe të stërvitjes si datë lokale; kohët në UTC (§15).

**Pranimi:** këshilltari i sigurisë i Supabase pa paralajmërime (përveç mbrojtjes nga fjalëkalimet e rrjedhura, që në planin falas nuk ekziston, SPEC §18); një test vërteton që një përdorues tjetër nuk sheh asnjë rresht dhe asnjë foto; regjistrimi i një llogarie të re refuzohet.

## TH-04 · Ruajtja lokale dhe sinkronizimi

- Dexie me të njëjtat tabela; çdo shkrim lokal së pari.
- Motori i sinkronizimit: dërgon rreshtat e ndryshuar, merr më të rejat, fshirje e butë, fiton ndryshimi i fundit.
- "Eksporto të dhënat" te cilësimet: JSON me të gjitha tabelat.

**Pranimi:** një set i regjistruar pa internet del në Supabase kur kthehet rrjeti; teste për konfliktet dhe fshirjet; eksporti përmban çdo tabelë.

Prova reale: `src/data/sync.e2e.test.ts`, me një përdorues prove të përkohshëm (`E2E_EMAIL`, `E2E_PASSWORD`), që fshihet pas provës.

## TH-23 · Përditësimi brenda app-it

- Bucket-i privat `app-releases` (vetëm lexim nga app-i); workflow-i i Release-it ngarkon APK-në dhe `latest.json` me `SUPABASE_SECRET_KEY`.
- Kontrolli në hapje, në rikthim dhe kur kthehet interneti (6 orë mes kontrolleve automatike); rreshti te Sot, "Versioni" te Cilësimet, fleta me "Çfarë ka të re" dhe "Përditëso".
- Plugin-i native: shkarkimi me SHA-256, instalimi me `PackageInstaller` pa dritare konfirmimi pas lejes së parë; njoftimi pas përditësimit.

**Pranimi:** prova në emulator shkarkon me plugin-in një skedar HTTPS me SHA-256 të saktë dhe refuzon një të gabuar; e përditëson v1 → v2 nga vetë app-i, pa dritare konfirmimi, dhe refuzon një APK me SHA-256 të gabuar; të dhënat dhe tema mbeten; vjen njoftimi "Training Hub u përditësua" dhe APK-ja fshihet. Në telefon: 0.15.0 me dorë, 0.16.0 nga app-i.

## TH-22 · Hyrja e parë

- Hapat e SPEC §3a: hyrja, pesha, ditët dhe ora e stërvitjes, zgjimi dhe gjumi, programi aktiv.
- Çdo vlerë ndryshohet më vonë te cilësimet.

**Pranimi:** pas instalimit të ri, hyrja e parë përfundon në më pak se dy minuta dhe ekrani Sot tregon "Java 0 · Stërvitja 1"; pa internet pas hyrjes, app-i hapet direkt te Sot.

Prova në emulator e kalon gjithë rrugën me Supabase të imituar (build-i i provës përdor `VITE_SUPABASE_URL=https://smoke.invalid`), përfshirë përditësimin v1 → v2 dhe hapjen pa internet.

## TH-05 · Spike 3D

- `tools/anatomy/`: merr BodyParts3D 4.0 (OBJ 99%) dhe latissimus dorsi + rectus abdominis nga 3.0, të shkarkuara me dorë nga arkivi zyrtar (adresa te koka e `build.mjs`); zgjedh elementet sipas Shtojcës D; bashkon majtas/djathtas; thjeshton; nxjerr GLB me një nyje për çdo çelës.
- Ekran zhvillimi me modelin që rrotullohet dhe tregon emrin e muskulit të prekur.

**Pranimi:** GLB ≤ 5 MB me të gjithë çelësat e Shtojcës D, pjesët e 3.0 të pozicionuara saktë, rrotullim i rrjedhshëm në telefon, atribuimi i shkruar.

**Gjendja (07.11.2026, versioni 0.14.0):** GLB 1,92 MB me 34 çelësa; lats dhe rectus të kontrolluar me pamje nga përpara, mbrapa dhe anash. Në vend të ekranit të zhvillimit, modeli hyri drejt te Trupi pas zgjedhjes "2D / 3D", ku prekja e muskulit hap fletën e tij. Atribuimi: Cilësimet, "Burimet dhe licencat". Rrotullimi në telefonin e përdoruesit: i rrjedhshëm (07.11.2026).

## TH-06 · Motori i programit

- Modul TypeScript pa UI: tipat e recetave të §4 (`rep_ladder`, `timed`, `percent_1rm`, `linear`, `rpe`/`rir`), teknikat, pushimet.
- Nga programi dhe treguesi i radhës nxjerr planin e seancës; kalimi përpara dhe "Kapërce".
- Programi aktiv, ndërrimi i programeve me treguesin e secilit, ndryshimet që vlejnë nga stërvitja e radhës, gjendja "Përfunduar" dhe rinisja (§4).

**Pranimi:** teste për çdo lloj recete, për kalimin ndërmjet javëve dhe blloqeve, për fundin e programit dhe rinisjen.

## TH-07 · Shortcut to Size, Java 0, biblioteka

- free-exercise-db si bibliotekë; ushtrimet që mungojnë shtohen me muskujt e tyre.
- Çelësat e muskujve të çdo ushtrimi të programit sipas Shtojcës E; emrat e njëjtë bashkohen (§5).
- Programi si të dhëna sipas §5 dhe Shtojcave A dhe B, me Java 0 në fillim.

**Pranimi:** një test krahason çdo javë dhe fazë të programit me Shtojcat A dhe B, rresht për rresht; çdo ushtrim i programit ka çelësat e Shtojcës E; Java 0 ka setet e §5.

## TH-08 · Ekrani "Sot" dhe seanca

- Karta "Stërvitja e radhës", fillimi i seancës, regjistrimi i seteve (peshë, përsëritje ose sekonda, RPE/RIR, shënim), segmentet e rest-pause dhe drop set-it.
- Mbyllja e seancës e çon treguesin përpara; një seancë e ndërprerë vazhdon.
- "Ndrysho ushtrimin për këtë fazë" direkt nga seanca.

**Pranimi:** një seancë e plotë e Javës 0 dhe e Fazës 1 Java 3 (drop set) regjistrohet pa internet.

## TH-09 · Timer-i i pushimit

- Njoftim lokal në fund të pushimit, me zë dhe dridhje; anulohet kur nis seti tjetër; 15 s për rest-pause.
- Kërkesa e lejeve të njoftimeve dhe të alarmeve të sakta; nëse vonesa vazhdon, kërkesa për përjashtim nga optimizimi i baterisë.

**Pranimi:** me ekran të kyçur, njoftimi vjen brenda 2 sekondave nga koha.

## TH-10 · e1RM, pesha e sugjeruar, rekordet

- §7 i plotë: Epley, 28 ditë, vlera me dorë, rrumbullakimi sipas pajisjes, referenca e fazës së kaluar, pesha e drop set-it nga java 1.

**Pranimi:** teste për llogaritjet; seanca tregon sugjerimin dhe referencën.

## TH-11 · Editori i programeve

- Krijo, kopjo, ndrysho programe, blloqe, ditë, slote; redaktorë për pesë llojet e recetave; teknika sipas javës; kopjo javën ose bllokun; ndrysho ushtrimin vetëm për një bllok.

**Pranimi:** Shortcut to Size mund të rikrijohet nga zero me editorin dhe del i njëjtë me programin e gatshëm; një program 5/3/1 i thjeshtë funksionon.

## TH-12 · Matjet dhe fotot

- Format e §8; fotot kompresohen dhe ngarkohen në bucket-in privat, me radhë pritjeje pa internet.

**Pranimi:** matjet dhe fotot sinkronizohen dhe shfaqen në një telefon tjetër pas hyrjes.

## TH-13 · Grafikët

- e1RM për ushtrim, volumi javor për muskul, pesha me mesatare 7-ditore, perimetrat, përputhja me objektivat.

**Pranimi:** grafikët pasqyrojnë saktë të dhënat e testit; lexohen në tri temat.

## TH-14 · Objektivat dhe ditari

- Formula e Shtojcës C, dita e pushimit ose e stërvitjes, vaktet, ushqimet e përdoruesit, totalet kundrejt objektivave, shënimi për proteinën.

**Pranimi:** për 80 kg dalin vlerat e shembullit të Shtojcës C.

## TH-15 · Burimet e ushqimeve

- Open Food Facts sipas barkodit (skaner) dhe kërkimit, me User-Agent pa të dhëna personale; USDA përmes Edge Function me çelësin si secret, që pranon vetëm kërkesa me sesion; ushqimet e përdorura ruhen lokalisht.

**Pranimi:** një produkt i skanuar dhe një ushqim i përgjithshëm shtohen në ditar; pa internet gjenden ushqimet e përdorura më parë.

## TH-16 · Recetat, shablloni, zëvendësimet

- Recetat me përbërës dhe porcione; vaktet e Jimit si shabllone me një prekje; listat e zëvendësimeve të PDF-së.

**Pranimi:** dita shembull e Jimit regjistrohet me shtatë prekje dhe totali afrohet me 3100 kcal.

## TH-17 · Suplementet

- Tabela e §10, checklist ditore, etiketat e evidencës, çaktivizimi.

**Pranimi:** suplementet e ditës së stërvitjes dhe të pushimit dalin sipas orarit.

## TH-18 · Rikujtuesit

- Cilësimet e orareve; planifikimi i §13, përfshirë rregullin e vaktit afër stërvitjes; riplanifikimi kur ndryshojnë oraret.

**Pranimi:** njoftimet e një dite stërvitjeje dhe të një dite pushimi vijnë në kohët e pritshme.

## TH-19 · Modeli 3D: katër funksionet

- Muskujt e ushtrimit, harta javore, prek muskulin, gjendja e rikuperimit, në skedën Trupi dhe te çdo ushtrim.

**Pranimi:** pas një seance, harta dhe gjendja e rikuperimit ndryshojnë si pritet; gjendjet shkruhen me fjalë.

**Gjendja (08.11.2026):** të katër funksionet te figura 2D (0.12.0) dhe te modeli 3D (0.14.0); muskujt e ushtrimit në 3D te ekrani i ushtrimit dhe te seanca, fokusi me emrin e muskulit dhe zmadhimi me dy gishta (0.15.0); volumi kundrejt objektivit 10–20 sete në javë, me setet e çdo pjese të grupit (0.16.0). Pas tij: shtresat e muskujve.

## TH-20 · Videot

- Fusha e linkut, nxjerrja e ID-së, shfaqja me `youtube-nocookie.com`, butoni për app-in e YouTube.

**Pranimi:** linket `youtu.be`, `youtube.com/watch` dhe `shorts` shfaqen saktë.

## TH-21 · QA dhe rishikimi

- Kalim i plotë në telefon: Java 0, një javë e Fazës 1, një ditë ushqimi, rikujtuesit, 3D; rishikim i kodit kundrejt specifikimit.
