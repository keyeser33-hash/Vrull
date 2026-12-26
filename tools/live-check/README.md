# Provat live në 390 px

Mjetet që orkestratori dhe `vrull-builder` përdorin për të parë ekranet në Chrome pa ekran, me Supabase të rremë dhe pa rrjet.

- `build.sh`: build me `VITE_SUPABASE_URL=https://smoke.invalid`, kopjon `mock.js` në `index.html` dhe nis `serve.mjs` (porta 4173, `LIVE_PORT` e ndryshon). Shtyp skriptin që shërbehet dhe atë të build-it: duhet të jenë i njëjti (MESIMET: një server i huaj në portë shërbeu build-in e vjetër).
- `mock.js`: Supabase i rremë në shfletues (hyrja, REST, Storage, funksionet `log-parse`, `exercise-explain` etj.). `window.__explainStatus = 500` e bën shpjegimin të dështojë. `localStorage['live-paused'] = '1'` është projekti i ndalur: çdo kërkesë merr 540 dhe sesioni nuk mbillet (V162); me `vrull.owner` = `out` del hyrja.
- `cdp.mjs`: `open()` nis Chrome me profil të përhershëm (`LIVE_PROFILE`, parazgjedhja `/tmp/live/profile`) në 390 × 844 dhe kthen `go`, `click`, `evaluate`, `waitFor`, `shot`, `sleep`, `errors`, `close`. `waitFor` do një shprehje boolean (`!!document.querySelector(...)`). `open({ now: '2026-12-22T12:10' })` e nis orën e faqes nga aty në çdo ngarkim (ora e Tiranës), për ekranet që varen nga ora. `open({ fakeCamera: true })` jep kamerën e rreme të Chrome-it, me lejen të dhënë, për videon e formës dhe fotot e progresit.
- `seed.mjs`: mbush një profil me gjashtë javë të dhëna (më poshtë).
- `reset.mjs`: pastron gjendjen e ditës (story-t e para, check-in-i).
- `table-cache.mjs`: kujtesa e tabelave (`src/data/table-cache.ts`, V195) kundrejt IndexedDB-së së vërtetë të Chrome-it: leximet e plota pas shkrimeve, shkrimet njëkohësisht dhe një varg i rastësishëm krahasuar me bazën. Nuk do build dhe as server; del me 1 kur diçka nuk përputhet. Nise pas çdo ndryshimi të kujtesës, sepse `fake-indexeddb` i provave i rendit ndryshe ngjarjet e transaksionit.

Shënime:
- Një profil i ri ose një portë e re nis nga hyrja dhe hapat e para: mbushe me `seed.mjs`, ose kaloji në një skript të vetëm, sepse çdo origjinë (edhe porta) ka IndexedDB-në e vet.
- Gjuha ndërrohet te `/cilesimet/pamja` (gjuha e profilit mbishkruan `localStorage`).
- Shembull: `node -e "import('./tools/live-check/cdp.mjs').then(async ({ open }) => { const b = await open(); await b.go('/'); await b.shot('/tmp/sot.png'); await b.close() })"`.

## Të dhënat e provës (`seed.mjs`)

Një përdorues në mes të Shortcut to Size, me datat sipas ditës së sotme. Skripti ndërton app-in, i thërret funksionet e vërteta të `src/data` në faqe me një orë që ecën ditë pas dite, dhe në fund hap Sot nga build-i i prodhimit që të provojë se të dhënat u ruajtën. Zgjat rreth gjysmë minute dhe nuk lë asnjë proces.

```bash
export LIVE_ROOT=/tmp/live-x/root LIVE_PROFILE=/tmp/live-x/profile LIVE_PORT=4187
node tools/live-check/seed.mjs                       # sot = data e sotme; --data 2026-12-22 për një ditë tjetër; --javet 13 = programi i mbyllur
node tools/live-check/serve.mjs                      # serveri i profilit, në një proces më vete; ndale me pid-in e tij
```

- Një profil me të dhëna nuk preket: `--rinis` i fshin dhe e mbush përsëri. Për prova që i ndryshojnë të dhënat (një seancë, një vakt) kopjo dosjen e profilit (`cp -r`) kur Chrome është mbyllur dhe puno te kopja.
- Hap faqet me `open({ now: '<sot>T12:10' })`: dita e fundit është e mbushur deri në mesditë (mëngjesi, dy gota ujë, kreatina), pa stërvitjen.
- Çfarë ka: burrë, 185 cm, 88 kg në nisje dhe rreth 89,3 tani, 4 ditë stërvitje (hën, mar, enj, pre, ora 18:00), objektiva personale me Planin e Vrullit dhe 4 vakte. Nisja është e hëna gjashtë javë para kësaj jave: Java 0, Faza 1 dhe Faza 2 deri dje, me një stërvitje të kapërcyer me dorë te java 3 e Fazës 1. Treguesi varet nga dita e javës: nga e hëna te e premtja Faza 2 · Java 2, të shtunën dhe të dielën Java 3.
- Peshat vijnë nga propozimi i app-it dhe përsëritjet nga një 1RM që rritet 10% në gjashtë javë; ushqimi 6 ditë nga 10 (dy vetëm deri në drekë); matjet çdo dy javë. Rastësia ka farë: e njëjta datë jep të njëjtat vlera.
- Nuk ka: check-in-e, kardio, zakone, foto, kuize, përgjigje të kontrollit javor, pesha jave të pranuara. Miqtë (Arbri, Dea) vijnë nga `mock.js`.
- Një funksion i `src` që ndërron emër e ndal build-in te lista `ENTRY`; ndreqe aty.
