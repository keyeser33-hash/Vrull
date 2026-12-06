# Forca kundrejt garuesve: tabelat e përqindjeve (V121)

Kërkimi për `src/progress/strength-norms.ts` (Vala 5, pjesa 5b, 06.12.2026).

## Burimi

- van den Hoek DJ, Beaumont PL, van den Hoek AK, Owen PJ, Garrett JM, Buhmann R, Latella C. "Normative data for the squat, bench press and deadlift exercises in powerlifting: Data from 809,986 competition entries". *Journal of Science and Medicine in Sport* 27(10), 734–742 (2024). DOI [10.1016/j.jsams.2024.07.005](https://doi.org/10.1016/j.jsams.2024.07.005), PubMed 39060209.
- Licenca: **CC BY 4.0** (faqja e ECU-së dhe e USC-së: "Creative Commons Attribution 4.0"; ScienceDirect: open access me lidhjen CC BY 4.0). Lejohet ripërdorimi me atribuim: komenti te `strength-norms.ts` dhe shënimi te ekrani japin autorët, titullin dhe revistën.
- Të dhënat e artikullit: openpowerlifting.org, gara 1968–2022, vetëm federata me kontroll dopingu dhe pa pajisje ("un-equipped"; artikulli nuk thotë nëse lejoheshin fashat e gjunjëve). Forca relative = përpjekja më e mirë e suksesshme e ushtrimit ÷ pesha e trupit në atë garë. Përqindjet janë decile (10–90), me Stata 18 dhe 95% CI për secilën.

## Ku u lexuan numrat

| Faqja | Rezultati |
|---|---|
| [ro.ecu.edu.au/ecuworks2022-2026/4617](https://ro.ecu.edu.au/ecuworks2022-2026/4617) | U hap (WebFetch, kopje e 05.12.2026): titulli, autorët, DOI, licenca, abstrakti. PDF-ja (`cgi/viewcontent.cgi?article=5618…`) nuk u hap: gabim i faqes. |
| [research.usc.edu.au … /991048879502621](https://research.usc.edu.au/esploro/outputs/journalArticle/Normative-data-for-the-squat-bench/991048879502621) | U hap: licenca CC BY 4.0 dhe lidhja e PDF-së së botuar; PDF-ja nuk u hap (gabim i faqes). |
| [sciencedirect.com/science/article/pii/S1440244024002469](https://www.sciencedirect.com/science/article/pii/S1440244024002469) | **Burimi i numrave.** Teksti i plotë i botuar (WebFetch, kopje e ruajtur më 16.09.2026): Tabela 3 (gratë) dhe Tabela 4 (burrat). |
| sportrxiv.org, preprint 318 (lidhja e brief-it) | Është një artikull tjetër i të njëjtit grup ("Is powerlifting a viable method for engaging adults of all ages in resistance training?…"), me krahasime ndaj normave të Cooper Institute dhe pa tabela decilesh. Nuk u përdor. |
| PubMed, PMC | PubMed nuk ktheu përmbajtje te WebFetch; artikulli nuk u gjet te PMC. |
| curl te ECU, USC, sportrxiv | Refuzuar nga proxy-ja (403). |

Tabelat u lexuan dy herë nga e njëjta faqe, me dy forma të ndryshme (një herë vetëm vlerat, një herë me 95% CI rresht për rresht); të gjitha 270 vlerat përputhen mes dy leximeve, dhe çdo kolonë rritet nga decili 10 te 90. Leximi bëhet nga modeli i WebFetch-it mbi kopjen e ruajtur, jo nga PDF-ja: para lëshimit vlen një krahasim me sy me PDF-në (ECU ose USC) kur hapet.

Verifikimi i 06.12.2026 (ndërtuesi i dytë i 5b):

- Leximi i tretë i Tabelave 3 dhe 4 nga e njëjta faqe e ScienceDirect-it, i shkruar veçmas dhe i krahasuar me `NORMS` nga një provë e përkohshme: 270 nga 270 vlera të njëjta.
- Burim i pavarur nga ai lexim: abstrakti te faqja e ECU-së jep 12 vlera të decilit 90 (burrat dhe gratë 18–35 dhe 80+, tri ushtrimet). Të 12 përputhen me tabelat, përveç bench press-it të burrave 18–35 (abstrakti 1.95, tabela 1.96; shënimi më poshtë).
- PDF-ja e ECU-së (`cgi/viewcontent.cgi?article=5618…`) dhe PubMed nuk u hapën as këtë herë; faqet që kopjojnë normat (fitnessnorms.pages.dev, fitnessvolt.com) nuk i japin decilet e artikullit, ndaj nuk shërbejnë si kontroll.

## Tabelat

Titujt e tabelave në artikull:

- **Tabela 3:** "Deciles for relative strength of females stratified by age classification in the squat, bench press, and deadlift."
- **Tabela 4:** "Deciles for relative strength of males stratified by age classification in the squat, bench press, and deadlift."
- Tabelat 5 dhe 6 janë sipas kategorive të peshës (nuk përdoren); S4 dhe S5 totali dhe pikët GoodLift.

Vlerat janë kg të ngritura për kg peshë trupi (vlerësimi i pikës, pa CI). Kolonat: decilet 10…90.

### Tabela 4, burrat

| Ushtrimi | Mosha | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 |
|---|---|---|---|---|---|---|---|---|---|---|
| Squat | 12–17 | 1.32 | 1.52 | 1.67 | 1.80 | 1.92 | 2.04 | 2.16 | 2.30 | 2.50 |
| Squat | 18–35 | 1.75 | 1.93 | 2.06 | 2.17 | 2.28 | 2.38 | 2.50 | 2.63 | 2.83 |
| Squat | 36–59 | 1.48 | 1.67 | 1.81 | 1.92 | 2.03 | 2.13 | 2.24 | 2.38 | 2.58 |
| Squat | 60–79 | 1.04 | 1.23 | 1.38 | 1.50 | 1.62 | 1.74 | 1.85 | 1.98 | 2.16 |
| Squat | 80+ | 0.52 | 0.79 | 0.89 | 0.99 | 1.11 | 1.22 | 1.37 | 1.52 | 1.72 |
| Bench press | 12–17 | 0.85 | 0.99 | 1.09 | 1.17 | 1.24 | 1.32 | 1.40 | 1.49 | 1.63 |
| Bench press | 18–35 | 1.19 | 1.31 | 1.40 | 1.48 | 1.56 | 1.63 | 1.71 | 1.81 | 1.96 |
| Bench press | 36–59 | 1.13 | 1.26 | 1.36 | 1.44 | 1.51 | 1.59 | 1.67 | 1.77 | 1.92 |
| Bench press | 60–79 | 0.88 | 1.00 | 1.09 | 1.16 | 1.23 | 1.30 | 1.38 | 1.47 | 1.60 |
| Bench press | 80+ | 0.61 | 0.73 | 0.80 | 0.86 | 0.93 | 1.00 | 1.10 | 1.21 | 1.31 |
| Deadlift | 12–17 | 1.61 | 1.85 | 2.01 | 2.15 | 2.28 | 2.41 | 2.53 | 2.69 | 2.90 |
| Deadlift | 18–35 | 2.03 | 2.24 | 2.40 | 2.51 | 2.63 | 2.75 | 2.87 | 3.03 | 3.25 |
| Deadlift | 36–59 | 1.75 | 1.95 | 2.09 | 2.22 | 2.34 | 2.46 | 2.59 | 2.75 | 2.98 |
| Deadlift | 60–79 | 1.42 | 1.61 | 1.75 | 1.89 | 2.02 | 2.14 | 2.27 | 2.44 | 2.64 |
| Deadlift | 80+ | 0.96 | 1.12 | 1.24 | 1.40 | 1.50 | 1.63 | 1.81 | 2.07 | 2.30 |

### Tabela 3, gratë

| Ushtrimi | Mosha | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 |
|---|---|---|---|---|---|---|---|---|---|---|
| Squat | 12–17 | 1.01 | 1.15 | 1.26 | 1.36 | 1.45 | 1.55 | 1.65 | 1.77 | 1.95 |
| Squat | 18–35 | 1.23 | 1.40 | 1.52 | 1.62 | 1.72 | 1.82 | 1.93 | 2.07 | 2.26 |
| Squat | 36–59 | 1.01 | 1.17 | 1.30 | 1.41 | 1.51 | 1.61 | 1.73 | 1.85 | 2.05 |
| Squat | 60–79 | 0.72 | 0.87 | 0.99 | 1.08 | 1.17 | 1.26 | 1.36 | 1.48 | 1.65 |
| Squat | 80+ | 0.29 | 0.32 | 0.49 | 0.55 | 0.67 | 0.78 | 0.90 | 0.96 | 1.01 |
| Bench press | 12–17 | 0.56 | 0.63 | 0.70 | 0.75 | 0.81 | 0.87 | 0.94 | 1.02 | 1.14 |
| Bench press | 18–35 | 0.67 | 0.77 | 0.84 | 0.90 | 0.96 | 1.03 | 1.10 | 1.20 | 1.35 |
| Bench press | 36–59 | 0.62 | 0.70 | 0.77 | 0.84 | 0.90 | 0.97 | 1.04 | 1.14 | 1.28 |
| Bench press | 60–79 | 0.49 | 0.56 | 0.62 | 0.67 | 0.72 | 0.77 | 0.85 | 0.93 | 1.04 |
| Bench press | 80+ | 0.41 | 0.43 | 0.46 | 0.49 | 0.55 | 0.59 | 0.67 | 0.74 | 0.92 |
| Deadlift | 12–17 | 1.26 | 1.43 | 1.55 | 1.66 | 1.76 | 1.87 | 1.98 | 2.11 | 2.30 |
| Deadlift | 18–35 | 1.49 | 1.68 | 1.82 | 1.94 | 2.06 | 2.17 | 2.30 | 2.45 | 2.66 |
| Deadlift | 36–59 | 1.32 | 1.50 | 1.64 | 1.76 | 1.88 | 2.00 | 2.13 | 2.28 | 2.51 |
| Deadlift | 60–79 | 1.11 | 1.27 | 1.39 | 1.49 | 1.60 | 1.71 | 1.85 | 1.98 | 2.19 |
| Deadlift | 80+ | 0.61 | 0.70 | 0.84 | 0.97 | 1.16 | 1.28 | 1.47 | 1.61 | 1.68 |

### Çfarë vura re te burimi

- Abstrakti jep për bench press-in e burrave 18–35 përqindjen e 90-të **1.95**; Tabela 4 shtyp **1.96** (CI 1.96–1.96). Përdoret vlera e tabelës.
- Tabela 4 shtyp për Squat-in e burrave të njëjtat N si bench press-i i grave (20 004, 103 984, 39 817, 3 925, 36): ka gjasa një gabim kopjimi te N-të; vlerat e decileve nuk preken.
- Disa CI janë të shtypura jashtë rendit (p.sh. Deadlift, burrat 18–35, decili 70: 2.87 me CI deri 2.28). Nuk përdoren.
- Grupi 80+ ka pak hyrje (gratë: 36–103); vlerat janë më pak të sakta.

## Çfarë mungon: përqindjet 25 dhe 75

Artikulli jep vetëm decile (10, 20, …, 90), në tabelat kryesore dhe sipas përshkrimit edhe te shtojcat. **Përqindjet 25 dhe 75 nuk janë në burim**, ndaj brezat e V121 "10–25%", "25–50%", "50–75%", "75–90%" nuk ndërtohen dot pa shpikur numra (interpolimi mes decileve 20 dhe 30 do të ishte vlerë e jona, jo e artikullit).

Zgjidhja në kod: tabelat mbajnë të nëntë decilet siç janë, dhe kufijtë e brezave janë një konstante e vetme, `BAND_EDGES = [10, 30, 50, 70, 90]`: gjashtë breza si te V121 ("Nën 10%", "10–30%", "30–50%", "50–70%", "70–90%", "Mbi 90%"), me kufijtë e brendshëm te decilet më të afërta që ka burimi. Teksti i brezit merr kufijtë si parametra, ndaj një ndryshim i vendimit (p.sh. 10/20/50/80/90) është një rresht te `BAND_EDGES`.

## Grupet e moshës

Artikulli përdor klasat e moshës së OKB-së: 12–17 (adoleshentë), 18–35 (të rritur të rinj), 36–59 (moshë e mesme), 60–79 (të moshuar), 80+ (shumë të moshuar). App-i e ka vetëm vitin e lindjes, ndaj mosha = viti i sotëm − viti i lindjes (si objektivat e ushqimit, `nutrition/calculator.ts`), dhe grupi është ai i artikullit:

| Mosha në app | Grupi i tabelës |
|---|---|
| nën 12 ose pa vit lindjeje | 18–35, me shënimin "pa moshë" |
| 12–17 | 12–17 |
| 18–35 | 18–35 |
| 36–59 | 36–59 |
| 60–79 | 60–79 |
| 80 e lart | 80+ |

SPEC-u (§0.3m, V121) thotë që moshat 36–39 krahasohen me grupin 36–59, si te artikulli, që e ndan te 35/36; grupi 18–35 vlen për moshat 18–35. Pa gjini: burrat; pa moshë: 18–35; ekrani thotë me cilin grup krahason dhe çfarë mungonte.
