# Uji sipas motit (V127)

Burimet e lexuara më 06.12.2026. Asnjë numër pa burim; ku një vlerë është zgjedhje e app-it, shkruhet shprehimisht.

## 1. Open-Meteo

- Parashikimi: `https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&daily=temperature_2m_max&timezone=auto&forecast_days=1` (pa çelës). Përgjigja ka `daily.time[]` dhe `daily.temperature_2m_max[]` (°C).
- Gjeokodimi: `https://geocoding-api.open-meteo.com/v1/search?name=…&count=5&language=sq|en&format=json`. Parametrat: `name` (një emër ose kod postar; me dy shkronja duhet përputhje e saktë, me tre e më shumë përputhet fillimi), `count` 1–100 (parazgjedhja 10), `language` (shkronja të vogla), `format`. `results[]` ka `name`, `latitude`, `longitude`, `country`, `admin1`; fushat bosh mungojnë (`admin1` mund të mungojë), dhe pa përputhje `results` mungon krejt. https://open-meteo.com/en/docs/geocoding-api
- Kushtet: API-ja falas është vetëm për përdorim jo-komercial (faqe private ose jofitimprurëse, pa abonim e pa reklama), pa çelës; "më pak se 10 000 thirrje në ditë, 5 000 në orë dhe 600 në minutë" (dhe 300 000 në muaj), për IP dhe për aplikacion. Të dhënat: CC BY 4.0, ndaj atribuimi shkon te Burimet. https://open-meteo.com/en/terms
- Rrjedhimisht: një thirrje parashikimi në ditë për qytetin është shumë nën kufijtë; gjeokodimi thirret vetëm kur përdoruesi kërkon.

## 2. Shtesa e ujit sipas temperaturës

Burimet:

- Sawka MN, Cheuvront SN, Carter R 3rd. Human water needs. Nutr Rev 2005;63(6 Pt 2):S30–9. PDF: https://apps.dtic.mil/sti/pdfs/ADA455935.pdf. Figura 1 e kapitullit (grafik: nevoja ditore për ujë sipas temperaturës së ajrit ditën, 15–40 °C, për shpenzime energjie 1900, 2400, 2900 dhe 3600 kcal/ditë = ulur, pak aktiv, aktiv, shumë aktiv; sipas FNB/IOM 2004). Teksti jep: "kërkesat për ujë mund të rriten 2 deri 6 herë nga baza me ndryshimin e aktivitetit ose të temperaturës" dhe për të njëjtin shpenzim energjie mund të trefishohen nga 20 °C në 40 °C. Vlerat numerike të kurbave nuk lexohen nga teksti i nxjerrë (janë vetëm te grafiku), prandaj nuk përdoren.
- IOM (2005). Dietary Reference Intakes for Water, Potassium, Sodium, Chloride, and Sulfate, kapitulli 4. https://www.nationalacademies.org/read/10925/chapter/6. Tabela 4-5 (f. 88, sipas Welch et al. 1958): marrja e ujit e burrave aktivë ≈ 3,0 L/ditë nga −20 °C deri +20 °C dhe ≈ 6,0 L/ditë në +30 °C. Gjithashtu: AI për ujin total, 3,7 L (burra) dhe 2,7 L (gra) në ditë (f. 73); humbja ditore e djersës te gjithë ata në klimë të nxehtë shpesh kalon disa litra (f. 84).

## 3. Rregulli i app-it

Nga Tabela 4-5: nga 20 °C në 30 °C nevoja e një burri aktiv rritet 3,0 L, pra ≈ 0,3 L për gradë (tabela vlen për burra aktivë në klimë të nxehtë, jo për një përdorues që stërvitet brenda).

Rregulli (zgjedhje e app-it, e dokumentuar këtu):

- Pa shtesë deri në 25 °C (pragu është 5 gradë mbi 20 °C të Tabelës 4-5: një kuti sigurie, sepse një person që ushtrohet brenda dhe jeton në ambient të klimatizuar djersit më pak se ushtari i Welch-it).
- Mbi 25 °C: 100 ml për gradë, pra një e treta e ritmit 0,3 L/°C të tabelës. Një e treta, sepse (a) pjesa tjetër e ujit vjen nga ushqimi dhe pijet e tjera, (b) Sawka et al. thonë se gjatë ushtrimit rreth gjysma e djersës zëvendësohet vullnetarisht, dhe (c) nga burimi vjen vetëm ritmi për burra aktivë në diell, jo për një përdorues që shumicën e kohës është brenda.
- Rrumbullakosje te 250 ml (gota e app-it, V36), me kufi sipër 1 000 ml (katër gota; shumë nën 3 L që do dilnin nga Tabela 4-5 kur temperatura kalon 30 °C, ndaj rregulli mbetet konservator).
- Shembull: 31 °C → 6 × 100 = 600 ml → 500 ml ("+0,5 L nga vapa (31°C)"); 36 °C e lart → 1 000 ml.

Kufijtë e ndershëm: vlerat 25 °C, 100 ml/°C dhe 1 000 ml janë zgjedhje e konservatore e app-it, e bazuar te rendi i madhësisë i burimeve, jo një formulë e botuar. Burimet nuk japin një "shtesë për gradë" për përdorues që stërviten brenda. Faqja e Cilësimeve e thotë këtë me fjalë të thjeshta.
