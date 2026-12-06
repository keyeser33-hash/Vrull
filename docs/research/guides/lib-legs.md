# Provat e grupit lib-legs (Vala 3b, 06.12.2026)

Skedari i të dhënave: `src/program/guides/lib-legs.json`. Për kontrolluesin; nuk hyn në app. Prova `GUIDE_FILE=lib-legs.json npx vitest run src/program/exercise-guides.test.ts` kalon (9/9).

Shënim: [D] = lexuar me WebFetch më 06.12.2026 (përmbledhje, jo tekst fjalë për fjalë; citatet në thonjëza janë ato që dha WebFetch). [S] = gjykim i agjentit. Kufizim: WebFetch u kufizua gjatë punës (100 thirrje në orë, e përbashkët); Wilk 2021, Korakakis 2023 dhe studimet e lunge-s nuk u hapën, ndaj nuk përdoren.

Tempo (të katër ushtrimet): 2 s poshtë, 1 s lart = parazgjedhja e brief-it, pa burim të veçantë. Rreshti e thotë këtë hapur.

## Kredencialet
- **Dan Austin, MSCC** dhe **Bryan Mann, PhD, CSCS** (HK, https://us.humankinetics.com/products/powerlifting-2nd-edition, [D]): Austin: "assistant director of sport performance at the University of South Carolina", MSCC; Mann: "assistant clinical professor of kinesiology and sport science at the University of Miami", PhD në health education and promotion (2011), CSCS nga NSCA.
- **Joni Boyd, PhD, CSCS** (Winthrop University) dhe **Katy Milton, MS**: kredencialet i jep vetë PDF-ja e NSCA [D]; nuk u vërtetuan nga burim i dytë (shih pyetjet).
- **Heather Cherry, NBC-HWC, IC-FHS, CPT, NTP**, Content Strategist te NASM [D]: jo studiuese; burimi është organizata NASM (shih pyetjet).

## 1. Goblet_Squat
- NASM exercise library (https://www.nasm.org/resource-center/exercise-library/goblet-squat) [D]: "Stand with feet hip-width apart"; "with both hands cupping the top of the weight"; "Engage your core and maintain upright posture."; "Drive through your heels to stand upright."; gabime: gjunjët brenda, anim përpara, ulje e cekët, lëvizje e shkundur ("raises injury risk"), kraharori bie ose pesha largohet.
- NASM blog, Cherry (https://www.nasm.org/resource-center/blog/training/how-to-perform-goblet-squats) [D, përmbledhje]: këmbët midis ijëve dhe shpatullave, gishtat përpara ose paksa jashtë; "cue a breath and tight core before each rep"; "squeeze the glutes"; gabime: anim përpara (peshë si kundërpeshë), gjunjë brenda (brez i lehtë mbi gjunjë), këmbë jashtë, ulje e cekët, humbje e forcimit; siguria: ushtrimi "self-limiting"; "Persistent knee, hip, or back pain during squatting is a signal to modify"; referim te mjeku ose fizioterapisti.
- ACE Goblet Squat (https://acefitness.org/education-and-resources/lifestyle/exercise-library/362/goblet-squat) [D]: "Keep the elbows close to the rib cage and the back straight."; kriteri i uljes "hips drop below the knees" (te udhëzuesi shkruhet versioni i NASM, paralel ose më thellë; ACE nuk është cituar për thellësinë).
- NASM Red Flags (https://www.nasm.org/resource-center/blog/corrective-exercise-red-flags) [D]: "Sharp or sudden pain tends to come out of nowhere."; "Stop the exercise and decide whether continued training is right."; "Localized fatigue or burning during high effort sets." (e zakonshme).
- Burimi i përjashtuar: Kevin Carr, Prescribing Movement as Medicine (HK excerpt): faqja nuk jep kredenciale; nuk u përdor.

## 2. Front_Squat_Clean_Grip
- Austin dhe Mann, HK excerpt (https://us.humankinetics.com/blogs/excerpt/learn-this-foundational-exercise-front-squat) [D]: "holding the bar in either a clean grip or with the arms crossed"; "Keep the elbows high during this exercise."; ngritja e shpatullave krijon raft; "Once the crease of the hips goes below the crest of the knee, return to the starting position."; "knees in line with the ankles"; "pay special attention to the heels"; "break or prevent the habit of leaning forward" (chest tall). Kjo faqe nuk përmend rastin e kapjes clean vs. tjetër përtej kësaj fjalie.
- NASM Dumbbell Front Squat (https://www.nasm.org/resource-center/exercise-library/dumbbell-front-squat) [D]: **variant me dumbbell**, përdorur vetëm për pozicionin e këmbëve (shpatulla, gishtat paksa jashtë), frymën ("Take a deep breath, brace your core, and initiate the squat by pushing your hips back and bending your knees."), "Lower until your thighs are at least parallel", "Don't let your elbows drop", "Keep your upper back extended rather than rounded", "Don't cut depth short of parallel", "Stand tall at the top, fully extending your hips and knees."
- ACE Front Squat (dumbbell) (https://www.acefitness.org/education-and-resources/lifestyle/exercise-library/22/front-squat) [D]: **variant me dumbbell**: "Exhale and drive through your heels"; ulja deri kur "heels begin to lift, or your torso starts to round forward"; gjunjët mbi gishtin e dytë; trupi nga ijët, jo nga beli; pasqyra.
- NSCA Standard 3.2 (PDF, [D]): "In conjunction with appropriate safety equipment (e.g., power racks), attentive spotting must be provided" "for participants performing activities in which free weights are supported on the trunk or moved over the head/face". Standardi nuk e emërton front squat-in; zbatimi është [S].
- NASM Red Flags si më sipër.
- Pa burim për vendosjen e shufrës në raft (lartësia) dhe për gjerësinë e kapjes clean: nuk u shkruan.

## 3. Dumbbell_Lunges
Asnjë burim i hapur nuk e emërton "dumbbell lunge" si ushtrim më vete. Teknika e lunge-s është e njëjtë; pesha "në dorë anash" vjen nga NASM Bulgarian Split Squat ("Hold dumbbells at your sides") [D], një variant tjetër.
- NSCA, Boyd dhe Milton, The Undervalued Lunge (https://dxpprod.nsca.com/contentassets/24dd7222ed1b4caeb8a0a46b81bd11f3/ptq-4.4.9-the-undervalued-lunge.pdf) [D, përmbledhje]: hapi më i gjatë se një hap normal; këmbët nis sa ijët; trupi i drejtë, barku i forcuar, skapulat prapa e poshtë, sytë përpara; "Make sure the front knee is directly above the ankle"; të dy gjunjët rreth 90°; thembra e pasme ngrihet dhe këmba e pasme shikon përpara; shtyj me thembrën e përparme (gluteet, kuadriceps, kavilet). Gabime: këmbët afër (stres te tendini i patelës), gjuri brenda, këmba e pasme jashtë, anim përpara (forcë prerëse). Siguria: "Lunges can aggravate previous lower-body injuries"; modifikime: mbështetje, lëvizje e reduktuar, karrige. Pohimi "gjuri nuk kalon gishtat" e burimit shfaqet vetëm te këshilla (e ruajtur si dha burimi: "not past the toes").
- ACE Forward Lunge (https://acefitness.org/resources/everyone/exercise-library/94/forward-lunge/) [D] (pa pesha): thembra prek e para; "focus more on dropping your hips towards the floor"; kofsha e përparme paralele; "Firmly push off with your front leg"; "Avoid any sideways tilting or swaying in your upper body."; "try not to move the stance (supporting) foot."; "We suggest you first learn how to perform single leg-stands on the ground before performing this forward lunge."
- NASM Red Flags si më sipër.

## 4. Dumbbell_Step_Ups
- ACE Dumbbell Step Up (https://www.acefitness.org/exerciselibrary/28/dumbbell-step-up) [D]: këmbët paralele, sa ijët, dumbbell pëllëmbët nga trupi; shpatullat poshtë e pas, pa e ngritur; hapi lart/poshtë si te teksti; gabime: shpatullat lart, anim përpara ("past vertical"), gjuri/kyçi brenda ose jashtë ("aligned over your second toe"); progresioni: "Step up and stand on one leg before stepping back down."
- NASM Red Flags [D]: "Stop when safety or movement integrity is compromised." dhe "Sharp or sudden pain..."
- Frymëmarrja: asnjë burim; rreshti i vetëm te `breathing` thotë tempon bazë dhe se ACE nuk jep frymë.

## Ushtrimet e lëna jashtë
- **Dumbbell_Squat** (dumbbell-ët anash): asnjë burim i pranuar i hapur nuk e përshkruan. Hapa: ACE/NASM Dumbbell Front Squat (dumbbell në shpatulla), ACE/NASM goblet, HK "Sample dumbbell exercises: lower body" (faqja u kthye si faqe kryesore e HK, pa përmbajtje). Nuk u shkrua nga kujtesa.
- **Split_Squat_with_Dumbbells** (të dyja këmbët në dysheme): ACE Bulgarian Split Squat u hap por jep vetëm pamje të prera; NASM Bulgarian Split Squat përshkruan variantin me këmbën e pasme në stol (ndryshim i qartë); asnjë burim për variantin me këmbët në dysheme.
- **Barbell_Walking_Lunge**: asnjë burim i hapur për shufrën mbi shpinë dhe ecjen; NSCA "Undervalued Lunge" përshkruan lunge-n e përgjithshme (shih pyetjet).

## Burimet që nuk u hapën
- Wilk, Zając dhe Tufano 2021 (europepmc.org/articles/PMC8310485): dështoi ("client_error"), buxheti i WebFetch mbaroi; tempo mbetet parazgjedhje pa burim.
- Studimet e lunge-s (PubMed 18591759, 23584319): Europe PMC u kufizua/buxheti mbaroi; nuk u përdorën.
- NASM blog "lunge-effective-lower-body-training-exercise": ridrejtohet te lista e ushtrimeve; ACE Bulgarian Split Squat: vetëm parapamje.
- YouTube: nuk u përdor.

## Pohimet e hequra
- Setup i raftit për front squat (lartësia, pinat): nuk ka burim të hapur për shufrën me kapje clean; mbeti vetëm NSCA.
- Frymë për lunge dhe step-up: pa burim.
- "Pak histori": null për të gjitha.

## Pyetjet e hapura
1. Dumbbell Lunges dhe Front Squat (Clean Grip) mbështeten pjesërisht te burime për variant tjetër (lunge pa pesha ose me dumbbell te Bulgarian; front squat me dumbbell). Fjalitë janë ato të përbashkëta; kontrolluesi të vendosë.
2. Kredencialet e Boyd (PhD, CSCS) dhe Milton vijnë vetëm nga PDF-ja e NSCA, botuesi i vetë artikullit.
3. NASM goblet: autore Heather Cherry është Content Strategist; pranuar si organizatë (NASM).
4. Walking lunge me shufër: pranohet NSCA Undervalued Lunge si burim për lunge-n e ecjes? Nuk e emërton.

## Ndreqjet pas kontrollit (06.12.2026)

Kontrolluesi `vrull-reviewer` hapi lidhjet e këshillave dhe të sigurisë dhe një pjesë të të tjerave. Ndreqjet:

- Goblet Squat: hiqet "ule aq sa beli të mos rrumbullakoset"; këshillat me NASM si organizatë.
- Dumbbell Lunges: këshilla vetëm me "Joni Boyd, PhD, CSCS · NSCA" (MS i Milton nuk u vërtetua); dumbbell-et anash "si te split squat-i i NASM-it"; gabimi i gjurit pa "këmbën".
- Front Squat: "power rack" në vend të pinave.
- Dumbbell Step-Ups: animi i lehtë përpara është normal; gabim është vetëm përtej vertikales.
