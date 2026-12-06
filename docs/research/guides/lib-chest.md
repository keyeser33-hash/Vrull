# Provat e grupit lib-chest (vala 3b, 06.12.2026)

Skedari i të dhënave: `src/program/guides/lib-chest.json`. Për kontrolluesin; nuk hyn në app. Të gjitha burimet u hapën më 06.12.2026 me WebFetch. WebFetch kthen përmbledhje, jo tekst fjalë për fjalë: fjalitë më poshtë janë [D] (citat i dhënë nga WebFetch ose përmbledhje e shënuar). Asnjë fjali [V] (Europe PMC) nuk u mor, përveç metadatave të Wilk (nuk përdoret). Kontrolluesi duhet t'i hapë lidhjet.

Ushtrimet e lëna jashtë: `Smith_Machine_Incline_Bench_Press` (faqja e Stoppani "Ultimate Smith Machine Exercise Guide" e përmend dhe e dërgon te një video, pa hapa të shkruar; NASM/ACE kanë vetëm incline me shufër/hantelje, jo Smith) dhe `Dumbbell_Floor_Press` (asnjë burim i pranuar nuk e përshkruan; NFPT, Bodybuilding.com, Dick's, Garage Gym Reviews nuk pranohen).

## Kredencialet
- **Jim Stoppani, PhD**: titulli vërtetohet te Human Kinetics (podcast "An Encyclopedia of Knowledge: Dr. Jim Stoppani"), siç u verifikua te `sts-legs.md`; nuk u rihap sot (kufiri i WebFetch). Faqet e tij: "Jim Tip: Dipping Differences" (përditësuar 28.09.2023), "Chest Workouts" (titulli i faqes: "Expert Techniques & Tips by Dr. Jim Stoppani").
- **Lauren R. Tapp dhe Joshua Wludyga**: autorët e "Exercises for Resistance Training" (Human Kinetics), sipas faqes së HK; titujt e tyre nuk u verifikuan; burimi përdoret si libër i Human Kinetics, jo si ekspert me titull.
- Studimet: Androulakis Korakakis, Wolf, Coleman, Burke, Piñero, Nippard, Schoenfeld, 2023 (JFMK 9(1):9); Marcolin, Petrone, Moro, Battaglia, Bianco, Paoli, 2015 (J Athl Train 50(11):1126-1132).

## 1. Dumbbell_Bench_Press
Burimet: ACE Chest Press (faqja është me hantelje), HK Tapp dhe Wludyga, Korakakis, NASM Red Flags, Stoppani Chest Workouts.
- ACE [D]: "Grasp two dumbbells and lie supine (on your back) on a flat bench with your feet firmly placed on the floor"; "Depress and retract your scapulae (pull shoulders down and back) to make firm contact with the bench."; "a closed, pronated grip (palms facing forward, thumbs wrapped around the handle)."
- ACE [D]: "Inhale and slowly lower the dumbbells in unison and in a controlled movement towards your mid-chest"; "Exhale and gently press upwards to full elbow extension"; "Gently touch the dumbbells to your chest without bouncing"; "avoid any arching in the low back"; "Maintain a neutral wrist position"; "Safety is very important in this exercise."; "A spotter should adopt a split-stance position or half-kneeling position"; "signal your spotter to assist you in taking the dumbbells".
- HK [D]: "Lean back into a supine position on the bench while positioning your hands and dumbbells over your shoulders."; "While exhaling, press the dumbbells straight up by extending your arms."; "While inhaling, lower the dumbbells until they are aligned with your chest."; "Bring your hands slightly closer together at the top of the movement." Përmbledhje: ulja e kontrolluar, jo lëshimi.
- Korakakis [D]: "A repetition tempo of 2–8 s seems to be sufficient to maximize hypertrophy"; "the muscle controls the descent of the weight rather than relying solely on gravitational forces"; "Employ a ROM that allows for muscles to be fully stretched".
- Stoppani Chest Workouts [D]: "some feel that the dumbbell bench press is a much better option for stimulating muscle growth" (ai preferon shufrën); "trained bodybuilders were able to barbell bench press an average of at least 15% more" (studim i Weider Research Group, sipas tij). Fjalia "mbeten mirë kur do lëvizje më të lirë për secilin krah" te këshilla është [S], përfundim im: kontrolluesi të vendosë ta heqë.
- NASM Red Flags [D]: "Sharp or sudden pain is a signal to stop exercising and decide whether continued training is right."; "Refer when signs persist, escalate, or fall outside of professional scope."
- Mistake 4 (ulja pa kontroll) mbështetet nga HK vetëm si përmbledhje; mistake 2 nga ACE.
- Tempo 2/1: parazgjedhja e brief-it; nuk i vihet burim te `tempo`; fjalia për 2–8 s është nga Korakakis.

## 2. Pushups
Burimet: ACE Push-up, Marcolin 2015, Korakakis, NASM Red Flags.
- ACE [D]: "Slowly lower your body towards the floor while maintaining a rigid torso and head aligned with your spine."; "Press upwards through your arms while maintaining a rigid torso and head aligned with your spine."; "Do not allow your low back to sag or your hips to hike upwards during this downward phase." Përmbledhje: pëllëmbët rreth gjerësisë së shpatullave; shpatullat mbi duar; barku, vithet, kofshët të forcuara; vazhdo deri sa gjoksi ose mjekra prek dyshemenë; shtyje deri sa bërrylat të shtrihen; avoid bending at hips or knees; ushtrim i nivelit të mesëm; variant: duart përpara, bërrylat afër = më shumë triceps dhe më pak stres në shpatull.
- PROBLEM i hapur: faqja ACE (`/41/push-up/`) fillon me "Kneel on an exercise mat or floor", pra është forma mbi gjunjë ose e përzier; pjesën e gjunjëve e përdora vetëm te siguria ("nëse nuk e mban formën e drejtë, bëje në gjunjë"). Kontrolluesi të hapë faqen; ndoshta ACE ka faqe tjetër për push-up me gishta (`/220/push-up/` u gjet te kërkimi dhe nuk u hap).
- Marcolin 2015 [D, përmbledhje e faqes së PubMed]: shtatë variante: narrow-base dha aktivitetin më të lartë te triceps dhe pectoralis; variantet forward/backward aktivitetin më të lartë te barku e shpina; autorët këshillojnë kujdes me dhimbjen e belit për to; faza e uljes pati aktivitetin më të ulët. Te këshilla përdora emrat "forward"/"backward" si te burimi.
- Korakakis dhe NASM si te nr. 1.

## 3. Push-Ups_With_Feet_Elevated
Burimet: ACE Push-up (forma e përgjithshme, jo variant me këmbë të ngritura), Stoppani Chest Workouts, Korakakis, NASM Red Flags.
- Stoppani Chest Workouts [D]: standard push-up "they used 65% of their body weight" (studim i University of Wisconsin-Parkside); këmbët mbi kutinë një këmbë: "it increased the percent of their body weight being used to 70%"; kutia dy këmbë: 75%; "feel free to do the push-ups with your feet elevated on the bench" për gjoksin e sipërm.
- Forma (hapat, gabimet) është nga faqja ACE e push-up-it të zakonshëm; ACE nuk e përshkruan variantin me këmbë të ngritura; Stoppani e thotë ndryshimin (ngarkesa 70-75%, theksi te gjoksi i sipërm). Rreshti im në këshillë "nga 65% në 70%" është përmbledhje e dy numrave të tij.
- Hapja e duarve: e njëjta si te ACE (nr. 2).

## 4. Dips_-_Chest_Version
Burimet: Stoppani "Jim Tip: Dipping Differences", Korakakis, NASM Red Flags.
- Stoppani [D]: "push your legs back as far as possible."; "This turns your torso more horizontal and places greater emphasis on the chest."; "use a set of bars that place your hands outside of shoulder-width."; elbows flare outward; lower "only until your upper arms are parallel to the floor"; triceps version: "keep your body as vertical as possible", "keeping your legs straight down below you", grip "no wider than shoulder-width", elbows tucked in.
- Hapi 2 ("shtyj trupin lart në fillim") është përshkrim i zakonshëm, pa fjali burimi. Rreshti për ulje mbi paralele te gabimet është Stoppani (kufiri i tij), jo pohim për rrezik.
- Gabimi 2 (duart brenda shpatullave dhe bërrylat e mbledhur) është versioni i tricepsit te Stoppani.
- Korakakis: vetëm fjalia për tempon 2–8 s. Pa burim tjetër mbi frymën; seksioni "breathing" ka vetëm rreshtin e tempos.

## Burimet që nuk u hapën ose dështuan
- NASM `two-arm-dumbbell-chest-press` dhe `dumbbell-bench-press` (WebFetch ktheu faqen kryesore ose dështoi).
- Wilk, Zając dhe Tufano 2021 (Europe PMC, teksti i plotë dështoi dy herë; REST dha vetëm përmbledhjen e abstraktit pa rekomandimin e tempos): nuk u përdor.
- Human Kinetics "Master standard and sport-specific auxiliary lifts" (dips): kufiri i WebFetch.

## Ndreqjet pas kontrollit (06.12.2026)

Kontrolluesi `vrull-reviewer` hapi lidhjet e këshillave dhe të sigurisë dhe një pjesë të të tjerave. Ndreqjet:

- Dumbbell Bench Press: këshilla e Stoppanit thotë "kërkimi që ai përmend", jo "ai preferon shufrën"; roja pa "me pesha të rënda" dhe pa pozicionin e rojës (kopja e ruajtur nuk u vërtetua).
- Pushups dhe Push-Ups With Feet Elevated: hiqet "bëje në gjunjë" me ACE si burim; mbetet vetëm niveli mesatar i ACE.
- Pushups: Marcolin 2015 me lidhjen PMC4732391 dhe "studim pilot me pesë variante"; "mjafton" → "duket se mjafton" te tempo (Korakakis).
- Dips: ulja përtej paraleles thuhet si këshillë e Stoppanit ("këshillon të ndalesh"), jo si gabim që e quan ai.
