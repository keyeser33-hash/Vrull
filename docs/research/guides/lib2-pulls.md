# Provat e grupit lib2-pulls (27.12.2026)

Skedari i të dhënave: `src/program/guides/lib2-pulls.json` (6 udhëzues). Për kontrolluesin; nuk hyn në app. Prova `GUIDE_FILE=lib2-pulls.json npx vitest run src/program/exercise-guides.test.ts` kalon (9/9).

Shënim ndershmërie. WebFetch kthen përmbledhje: thonjëzat janë fjalët që dha WebFetch si citat, [P] është përmbledhje. Kuota e WebFetch (100 në orë, e përbashkët) mbaroi gjatë punës; Europe PMC me curl u refuzua nga proxy (403). Burimet e shënuara [R] nuk u rihapën sot: janë marrë nga skedarët e mëparshëm të provave (`sts-back.md`, `lib-back-hinge.md`) dhe ruajnë datën e tyre të kontrollit.

## Ushtrimet e lëna jashtë
- `Straight-Arm_Pulldown`, `Rope_Straight-Arm_Pulldown`: asnjë burim i hapur nuk e përshkruan lëvizjen. Stoppani "Back-Building Workout Breakdown" thotë vetëm të qëndrosh me shpinë nga makina; "Straight Arm Pushdown Master Class" është ushtrim tjetër (ulje e shpatullave për trapezin e poshtëm). Kandidat i pahapur (kuota): https://www.barbellmedicine.com/blog/straight-arm-pulldown-hypertrophy/ (autori dhe titulli të verifikohen).
- `V-Bar_Pullup`: asnjë burim për pull-up me kapje neutrale ose me dorezën V mbi shufër.
- `T-Bar_Row_with_Handle`: u gjet vetëm një sinjal për T-bar row me gjoks të mbështetur (variant tjetër) dhe një përmendje e emrit; asnjë përshkrim i T-bar row në këmbë me dorezë.
- `Inverted_Row`: Stoppani përshkruan lartësinë e shufrës dhe variantet (shufra e Smith-it në pozicionin më të ulët, krahë të shtrirë, vetëm thembrat në dysheme; më lehtë: shufra më lart, gjunjët 90°; më vështirë: peshë, këmbët në stol), por jo tërheqjen as kapjen. Kandidat i pahapur (kuota): https://pmc.ncbi.nlm.nih.gov/articles/PMC5294946/ . Me një burim për lëvizjen, udhëzuesi bëhet shpejt.

## Kredencialet
- Jim Stoppani, PhD: titulli i vërtetuar te Human Kinetics (shih `sts-back.md`) [R].
- Heather Cherry (blogu i NASM): byline "NBC-HWC, IC-FHS, CPT, NTP, Content Strategist" [P]; përdoret si faqe e organizatës NASM. Titulli nuk u vërtetua veçmas, ndaj emri dhe titulli nuk dalin te etiketa e burimit.
- ACE, NASM: organizata. Andersen 2014, Wilk 2021, Korakakis 2023: studime të rishikuara.

## Burimet dhe fjalitë
- ace_chin (https://www.acefitness.org/resources/everyone/exercise-library/190/chin-ups/): "Stand under the chin-up bar and reach your arms overhead with your palms facing you." [P]: gishti i madh rreth shufrës, këmbët të kryqëzuara, bark i forcuar, kyçe neutrale, shpatulla poshtë e pas; nxirr frymën; "driving your elbows directly down towards the floor"; trup vertikal pa lëkundje; mjekra në nivelin e shufrës ose duarve, pushim, ulje e ngadaltë deri në shtrirje; brez peshash; "without compromise to the shoulder".
- nasm_chin (blogu Chin-Ups vs. Pull-Ups): "pull the shoulder blades down and back" [P]: supinim, gjerësia e shpatullave ose pak më ngushtë; shmang kipping dhe përsëritjet e pjesshme; mos e zgjat qafën; "via a belt or dumbbell"; stabilitet shpatulle para vëllimit, përparim gradual, irritim i tendinave te bërryli.
- ace_pull, nasm_pull [R]: citatet te `lib-back-hinge.md` pika 1.
- stop_back (Back-Building Workout Breakdown) [P, sot]: chin-up: kapje nga poshtë, gjerësia e shpatullave ose pak brenda, lats e poshtme, bicepsi disi më shumë. Rreshti me stol: "set an incline bench so that the top of the bench is just below hip height" [R]; dumbbell-et varen poshtë shpatullave, tërhiqen drejt ijëve, bërrylat mbi shpinë, ulje e ngadaltë [P]; "the dumbbells allow you to pull them higher" [R]; "remove stress from the lower back" [R]; "hard time minimizing biceps involvement on pulling exercises like pulldowns and rows" [R]; "one of the best exercises for developing overall size and strength in the back" [R].
- stop_lat (Lat Pulldown) [sot]: "the elbows stay in front of the body instead of flaring out."; "neutral-grip (palms facing each other using a cable row attachment)."; "using a stirrup handle (aka, D-handle) on the machine."; "what I like to do is sit \"side saddle.\""; "what you don't want to do is sit too far forward on the seat." [P]: kapja e ngushtë dhe neutrale, lats e poshtme, me të ngushtën tërheqje deri te kraharori; neutralja ka të njëjtën rrugë bërrylash; një krah: çdo lat veç, ndreq disbalancat, jastëkët e gjunjëve nuk duhen; prapambetja e kthen në rresht; shtrëngimi i fortë ua kalon punën krahëve.
- stop_row (5 Row Alternatives for a Bad Lower Back): shtrirje me fytyrë poshtë, gjoksi i mbështetur [P]; "Find a height where the bench provides support without causing any discomfort"; te T-bar me mbështetje "if your chest lifts, the weight is probably too heavy"; te makina "don't shrug your shoulders toward your ears."
- nasm_lat (The Biomechanics of the Lat Pulldown) [sot]: "tall posture, feet planted, and thighs secured beneath the pad."; "drive the elbows down and toward the ribs while bringing the bar toward the upper chest."; "Control the movement in both directions."; "Often the most shoulder-friendly variation."; "Comfortable for clients with mobility restrictions." Gabimet (tërheqje me krahë, shpatulla të ngritura, lëkundje) [R], `sts-back.md` pika 3.
- ace_lat [R]: prapambetje jo mbi 30°; "Avoid any additional backwards lean during the pull movement."; ndalo kur bërrylat shkojnë prapa (stres te shpatulla); "Slowly exhale and initiate the downward pull".
- ace_single [R]: "Exhale and slowly pull the dumbbell upwards"; "Inhale and gently lower the dumbbell to your starting position".
- andersen [R]: 6RM më e lartë me kapje të ngushtë dhe të mesme se me të gjerën; aktivizim i ngjashëm; në fazën ekscentrike e gjera më e lartë se e ngushta.
- wilk [R]: "a combination of slower eccentric movements, paired with faster concentric movements". korakakis [R]: tempo 2–8 s, gjatësi të mëdha muskulore.
- red [R]: ndalo për dhimbje të mprehtë; ndrysho ose referoje kur vazhdon; mpirje: vlerësim mjekësor.

## Gjykime dhe dallime nga varianti bazë
- Weighted Pull Ups: teknika e pull-up-it; ndryshimi (pesha) thuhet në tekst, mbështetur te ACE Pull-Ups dhe NASM.
- V-Bar dhe Close-Grip: hapat e pulldown-it (ACE, NASM) plus dallimet e kapjes sipas Stoppanit. One Arm: hapi 1 e thotë që lëvizja e bërrylit është si me dy duar (NASM); "Bëj të njëjtën punë me krahun tjetër" është përfundim nga "çdo lat veç". One Arm nuk ka burim të veçantë për pozicionin e trupit përveç "side saddle".
- "Kape shufrën nga sipër" te Close-Grip: emri "Front Lat Pulldown" dhe kapja standarde; Stoppani nuk e shkruan shprehimisht për të ngushtën (sipas përmbledhjes). Të verifikohet.
- Mospërputhje: Stoppani këshillon tërheqje deri te kraharori me kapje të ngushtë; ACE thotë të ndalosh kur bërrylat nisin të shkojnë prapa. Të dyja janë në udhëzues (hapi 3 dhe siguria).
- Incline Row: pjerrësia vjen nga përshkrimi i Stoppanit me shtangë ("Supported Bent-Over Row"), me versionin me dumbbell në të njëjtin seksion.
- Tempo 2/1: parazgjedhja e brief-it.

## Ndreqjet pas kontrollit të burimeve (27.12.2026)
- nasm_chin: etiketa pa emër dhe pa titull autori; byline u rihap (WebFetch): "NBC-HWC, IC-FHS, CPT, NTP, Content Strategist".
- andersen: ndryshimi në fazën ekscentrike vlen vetëm e gjera kundrejt së ngushtës; këshilla tani e thotë. Fjalia [R] te `sts-back.md`: "there was greater activation using wide vs. narrow grip". Sot PubMed dha faqe bosh; pubmed.gov dha vetëm përmbledhje, pa këtë hollësi.
- korakakis (rihapur): "employ a ROM that emphasizes training at long muscle lengths": shqipja thotë "amplitudë", jo "lëvizje".
- nasm_pull (rihapur): "Jerky or uncontrolled descent, which compromises form and increases injury risk".
- Gjuha: "anim prapa" në vend të "prapambetje" dhe "prapaviesje"; "derisa"; siguria e Chin-Up pa kalk.
