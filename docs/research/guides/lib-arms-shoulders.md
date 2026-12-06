# Provat e grupit lib-arms-shoulders (Vala 3b, 06.12.2026)

Skedari i të dhënave: `src/program/guides/lib-arms-shoulders.json`. Për kontrolluesin; nuk hyn në app. Prova: `GUIDE_FILE=lib-arms-shoulders.json npx vitest run src/program/exercise-guides.test.ts` kalon (9/9).

Shënim: WebFetch kthen përmbledhje, jo tekst fjalë për fjalë. Fjalitë më poshtë janë [D] = e lexuar te faqja e hapur me WebFetch më 06.12.2026 (thonjëza vetëm kur WebFetch i dha si të tilla; përndryshe përmbledhje) dhe [S] = gjykim i agjentit (përkthim). Kontrolluesi duhet t'i hapë lidhjet.

Ushtrime të lëna jashtë: `Cable_Seated_Lateral_Raise` (asnjë burim i pranuar nuk e përshkruan; Stoppani përshkruan vetëm ngritjen anash me kabllo në këmbë me një krah, dhe thotë vetë se ulur është e makinës).

## Burimet dhe kredencialet
- ACE (organizatë): faqet e bibliotekës së ushtrimeve (exercise-library/44, 10, 55, 45, 71, 34, 12). Pa autor të emërtuar; pranohet si organizatë.
- NASM (organizatë): Face Pull (https://www.nasm.org/resource-center/exercise-library/face-pull); faqja nuk emërton autor. "Corrective Exercise Red Flags", autore Heather Cherry (strategjiste përmbajtjeje e NASM; burimi është organizata).
- Jim Stoppani, PhD: "Shoulder Press" dhe "Best Workouts for Bigger Shoulders" te jimstoppani.com, të dyja "Written By Jim Stoppani, PhD" ([D]); titulli vërtetohet nga Human Kinetics, si te `docs/research/guides/sts-legs.md`.
- Wilk, Zając, Tufano, 2021, Sports Medicine, 51(8):1629–1650 (DOI 10.1007/s40279-021-01465-2); Androulakis Korakakis dhe kolegët, 2023, J Funct Morphol Kinesiol (PMC10801605). Nuk kërkohet titull ekspertësh.

## Tempo (të gjitha)
- 2 s / 1 s: parazgjedhja e brief-it. Wilk (https://pmc.ncbi.nlm.nih.gov/articles/PMC8310485), "Key Points", [D] thonjëza: "it seems that the most favorable is a combination of slower eccentric movements, paired with faster concentric movements." (abstrakti nuk e thotë).
- 2–8 s: Korakakis (https://pmc.ncbi.nlm.nih.gov/articles/PMC10801605/), abstrakt [D]: "...employ a ROM that emphasizes training at long muscle lengths while also employing a repetition tempo between 2 and 8 s".
- Kujdes: Europe PMC (ebi.ac.uk, europepmc.org) dha gabim/kufizim shpejtësie; u përdor pmc.ncbi.nlm.nih.gov. Shënim: te Tricep Dumbbell Kickback, Face Pull dhe Reverse Flyes fazat janë përshtatur me drejtimin (faza ekscentrike = kthimi/ulja); burimet ACE/NASM nuk japin sekonda.

## 1. Dumbbell_Bicep_Curl (ace_curl)
Burimi: ACE Seated Biceps Curl (exercise-library/44). Është varianti ulur; udhëzuesi e përshkruan vetëm ulur.
- Setup [D]: "Sit with your back against the bench's backrest and keep your feet flat on the floor"; dumbbell me "closed, supinated grip"; "Let your arms hang beside your body, and push your shoulder blades down and back."
- Steps [D] (përmbledhje): "Exhale and bend both elbows together, bringing the dumbbells toward your chest. Don't arch your back or move your elbows forward."; "Inhale and slowly lower the dumbbells to the starting position."
- Gabimet/sinjalet [D]: avoid shrugging; "avoid arching your lower back"; wrists aligned straight with the forearm.
- Këshilla (variacioni) [D] (përmbledhje): nis me pëllëmbët anash, rrotulloji përpara para se parakrahët të arrijnë horizontalen, kthejini brenda gjatë uljes.

## 2. Hammer_Curls (ace_hammer)
ACE Hammer Curl (exercise-library/10), [D]:
- "Stand holding a dumbbell in each hand with a closed, neutral grip"; dumbbell pranë kofshëve, bërryla të drejtuar; split stance, core, shoulder blades down and back.
- "Exhale and slowly bend one or both elbows"; "Keep your torso upright, don't let your elbows drift forward, and don't shrug."; "Inhale and slowly lower the dumbbells until your elbows are fully extended."
- Siguria: "Don't arch your low back", mos ngri shpatullat, kyçet drejt; "The dumbbell position selected should be one that is most comfortable for you." (përmbledhje).

## 3. Tricep_Dumbbell_Kickback (ace_kick)
ACE Triceps Kickback (exercise-library/55), [D]:
- Split stance, weight even through both heels; dora tjetër te kofsha/gjuri; "Depress and retract" shpatullën dhe mbaje gjatë gjithë ushtrimit; koka në vijë me shtyllën.
- Krahu i sipërm paralel e pranë trupit, bërryli ~90°; "Exhale and slowly straighten the elbow"; krahu i sipërm "does not lift"; "Inhale and slowly return".
- Siguria: "Stiffen your torso by contracting your abdominal and core muscles"; mos harko/var belin, mos rrotullo trupin. Pohimi "limiton ngarkesën e panevojshme mbi shtyllën" është përmbledhje e WebFetch.

## 4. Seated_Dumbbell_Press (ace_seated, st_press)
- ACE Seated Overhead Press (exercise-library/45) [D]: head, shoulders, butt in contact with the bench; "pronated grip, slightly wider than shoulder-width"; "Stiffen your torso by contracting your core"; "press the dumbbells overhead in unison until your elbows are fully extended"; "Avoid arching your low back"; "Consciously try to contract your lats and pull the dumbbells down towards you"; "Spotting is important to ensure safety in this exercise."; spotter "behind you ... hands near your wrists without touching".
- Stoppani Shoulder Press [D]: bench at 90 degrees; "Stop just shy of full elbow lockout at the top"; butt sliding forward turns it into an incline press (front delts); "The seat offers no shock absorption" (lower back issues: standing safer) (përmbledhje); "Locking out the elbows at the top is not only unsafe for your joints"; pull shoulder blades together, contract lats.
- KONTRADIKTË e vogël: ACE "elbows fully extended" kundrejt Stoppani "stop just shy of full lockout". Udhëzuesi i thotë të dyja te setup/steps (ACE) dhe te këshilla/gabimet (Stoppani: mos blloko); mos u zgjidh nga agjenti, shih raportin.

## 5. Standing_Military_Press (ace_stand, st_press)
- ACE Standing Shoulder Press (exercise-library/71) [D]: "Place a barbell in a rack at about shoulder-height"; grip a little wider than shoulder-width; "Dip under the bar to lift it off the rack", mbi pjesën e sipërme të shpatullave, bërryla përpara; "keeping your back straight and tall"; press "directly overhead"; Advanced, "qualified fitness professional" (përmbledhje). KONTRADIKTË: faqja thotë "palms facing up" (kapje nën shufër); udhëzuesi NUK e merr këtë dhe nuk e përmend kapjen nga poshtë; Stoppani thotë open grip afërsisht sa shpatullat.
- Stoppani, Shoulder Press (Standing Barbell/Overhead Press) [D]: "slight bend in your knees"; shufra te klavikulat; "Keep your elbows slightly in front of your body"; "If they come too far back, you'll be compromising your shoulder joint health."; mos blloko bërrylat; standing "engage your core more and are better for your lower back than seated versions" (përmbledhje). Faqja nuk përdor "military".
- KONTRADIKTË kapjeje: ACE "wider than shoulder-width", Stoppani "roughly shoulder-width"; udhëzuesi shkruan "pak më gjerë" sipas ACE.

## 6. Face_Pull (nasm_face, st_delts)
- NASM Face Pull [D]: "Attach a rope handle to a cable machine at approximately eye height."; feet hip-width, knees slightly bent; step back to load, brace core, shoulders "back and down"; "Pull the rope toward your face by retracting your shoulder blades and driving your elbows backward."; extend arms under control; mistakes: shrugging suggests weak rear delt engagement, pull with rear delts not arms, no weight that compromises form or range, no momentum; FAQ 3 sets of 12–15 reps; pa seksion sigurie, pa autor të emërtuar.
- Stoppani, Best Workouts for Bigger Shoulders [D]: "a multi-joint exercise that you can do with some real weight to pack on some serious mass on your rear delts"; rope on lat pulldown station, usually near the end.

## 7. Reverse_Flyes (ace_rev, ace_row)
Burimi më i afërt: ACE Incline Reverse Fly (exercise-library/34), me trup të mbështetur në stol të pjerrët, jo i përkulur. Kjo është DIFERENCË e vërtetë: faza e nisjes (hinge) vjen nga ACE Bent-over Row (exercise-library/12) [D]: "Bend forward at the hips with a slight bend in the knees, keeping the back straight"; "Keep the back flat". Kombinimi është gjykim i agjentit [S]; kontrolluesi duhet të vendosë nëse mbetet.
- ACE Incline Reverse Fly [D]: elbows slightly bent, palms facing each other; "Exhale and raise the dumbbells out to the sides"; arms near shoulder height; "Squeeze your shoulder blades together at the top"; "Keep the dumbbells in line with your ears. Raising them behind your head shifts the work away from the shoulders and onto the lats."; "Inhale and slowly lower"; move with control; "Avoid arching your back".
- Stoppani, Best Workouts [D]: "Dumbbell Rear Delt Raise" ne tri-set (3–4 sete x 12) dhe "prone dumbbell rear delt raises" te rear-delt exercises; pa teknikë.
- Sigurinë e shpinës të sheshtë e mbështet ACE Bent-over Row ("flat back"); te JSON siguria përdor ace_rev (mos harko shpinën, bark i forcuar) dhe NASM red flags; pohimi "mbron shtyllën" është përfundim i agjentit [S].

## Siguria e përbashkët
NASM, Corrective Exercise Red Flags (Heather Cherry) [D]: "Sharp or sudden pain is a signal to stop exercising and decide whether continued training is right."

## Pyetje të hapura
- Dumbbell Bicep Curl: ACE ka vetëm variantin ulur; udhëzuesi e përshkruan vetëm ulur (varianti në këmbë nuk ka burim).
- Standing Military Press: ACE ka kapje nga poshtë, që nuk u mor.
- Reverse Flyes: bazuar në variantin e pjerrët të ACE; të kontrollohet.

## Ndreqjet pas kontrollit (06.12.2026)

Kontrolluesi `vrull-reviewer` hapi lidhjet e këshillave dhe të sigurisë dhe një pjesë të të tjerave. Ndreqjet:

- Reverse Flyes: rishkruar sipas ACE Incline Reverse Fly (stol 45–60°, kraharori mbi stol), që është edhe varianti i bibliotekës (free-exercise-db: "lie down on an incline bench with the chest and stomach pressing against the incline"); ACE Bent-over Row hiqet. Video e NASM-it ishte e përkulur në këmbë, ndaj ushtrimi kaloi te `LIBRARY_WITHOUT_VIDEO`.
- Standing Military Press: kapja "afërsisht sa gjerësia e shpatullave"; hiqen "profesionist" (nuk është te ACE), "raft me mbajtëse sigurie" dhe shpjegimet e shtuara te gjunjët e beli; këshilla e bërrylave sipas fjalisë së Stoppanit.
- Seated Dumbbell Press: thuhet hapur se ACE i shtrin bërrylat plotësisht dhe Stoppani ndalon pak para bllokimit; gabimi bëhet "përplasja e bërrylave".
- Dumbbell Bicep Curl, Hammer Curls, Face Pull: hiqen shpjegimet dhe rreshti i vrullit pa burim.
