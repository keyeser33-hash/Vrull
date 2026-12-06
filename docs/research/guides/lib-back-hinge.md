# Provat e grupit lib-back-hinge (agjenti i kërkimit, Vala 3b, 06.12.2026)

Skedari i të dhënave: `src/program/guides/lib-back-hinge.json` (7 ushtrime). Ky skedar është për kontrolluesin; nuk hyn në app. Prova: `GUIDE_FILE=lib-back-hinge.json npx vitest run src/program/exercise-guides.test.ts` kalon (9/9).

Shënim ndershmërie. WebFetch kthen përmbledhje, jo tekst fjalë për fjalë; fjalitë poshtë janë citatet që dha WebFetch (në thonjëza) ose përmbledhje (pa thonjëza), në anglisht. Dy burime (Wilk 2021, Korakakis 2023) WebFetch i ktheu nga kopja e ruajtur (shih "Çfarë nuk u hap sot"). Asnjë pohim nuk është nga kujtesa.

## Kredencialet
- **Jim Stoppani, PhD.** Artikujt te jimstoppani.com: "Written By Jim Stoppani, PhD", Deadlift Tips "Updated September 28, 2023" (hapur sot). Titulli vërtetohet te Human Kinetics (shih `docs/research/guides/sts-legs.md`, kredencialet; nuk u rihap sot).
- ACE, NASM, NSCA: organizata; faqet e bibliotekës së ushtrimeve nuk kanë autor të emërtuar.
- Cholewa, Atalag, Zinchenko, Johnson, Henselmans, 2019, J Sports Sci Med 18(3):448–453: studim i rishikuar nga kolegët.

## Tempo (të gjitha ushtrimet): 2 s ekscentrike, 1 s koncentrike
- Wilk, Zając dhe Tufano, 2021, Sports Medicine 51(8) (https://pmc.ncbi.nlm.nih.gov/articles/PMC8310485): "it seems that the most favorable is a combination of slower eccentric movements, paired with faster concentric movements."
- Androulakis Korakakis dhe kolegët, 2023 (https://pmc.ncbi.nlm.nih.gov/articles/PMC10801605/): "employ a ROM that emphasizes training at long muscle lengths while also employing a repetition tempo between 2 and 8 s."
- Asnjë faqe e hapur e këtyre ushtrimeve nuk jep tempo të vetën: 2/1 është parazgjedhja e brief-it. Te pull-up-et ulja (2 s) është kthimi në varje; te deadlift-et ekscentrike është ulja e shufrës ose dumbbell-eve.

## 1. Pullups
- ACE, Pull-Ups (https://www.acefitness.org/resources/everyone/exercise-library/191/pull-ups/): "Stand under the chin-up bar and reach your arms overhead with your palms facing away from you."; full grip, thumbs wrapped; cross one leg over the other, brace abs, wrists neutral; shoulder blades back and down; "Exhale slowly and bend your elbows"; "Attempt to keep your body aligned vertically to the floor and avoid swinging."; chin level with bar; lower slowly to full extension; tip: weight belt; narrow palms-forward grip shifts work from lats to upper back; "should be performed without compromise to the shoulder" (përmbledhje).
- NASM, Pull-Up (https://www.nasm.org/resource-center/exercise-library/pull-up): grip "slightly wider than shoulder-width apart"; set shoulder blades down; elbows down until chin clears bar or chest nears it; "Lower your body with control to the starting hanging position."; errors: swinging or kipping reduces engagement, pulling with arms not back, partial reps, jerky lowering "compromises form and increases injury risk", unstable core (përmbledhje).
- Stoppani, Back-Building Workout Breakdown (https://www.jimstoppani.com/training/back-building-workout-breakdown): "Not only are pull-ups one of the best exercises for developing overall size and strength in the back"; grupon pull-up-et dhe pulldown-et si dy lëvizjet kryesore të përbëra (përmbledhje; artikulli i kopjes së ruajtur, 15.09.2026).
- NASM, Corrective Exercise Red Flags (https://www.nasm.org/resource-center/blog/corrective-exercise-red-flags): sharp or sudden pain "tends to come out of nowhere"; stop the exercise; localized burning during hard sets and mild soreness that eases with warm-up typical; persistent or worsening symptoms: modify or refer; numbness/radiating: stop and recommend medical evaluation; dizziness or unusual breathlessness: stop (përmbledhje).

## 2. Band_Assisted_Pull-Up
- NASM, Band Assisted Pull-Up (https://www.nasm.org/resource-center/exercise-library/band-assisted-pull-up): "Hang from a pull-up bar with hands positioned slightly wider than shoulder-width apart."; loop band around bar, feet or knees in it; shoulder blades down; draw them back, elbows down; "Lower your body with control to the starting hanging position."; mistakes: band too thick, swinging, partial range, dropping quickly, "Failing to progressively reduce band assistance as strength improves" (përmbledhje).
- Tempo, Korakakis, NASM red flags: si më sipër. Frymëmarrja për këtë ushtrim nuk ka burim: u la vetëm tempo.

## 3. Bent_Over_Barbell_Row
- ACE, Bent-Over Row (https://www.acefitness.org/resources/everyone/exercise-library/12/bent-over-row/): pajisja shufër, vështirësia "Advanced"; "wrists, elbows, and shoulders are in a straight line"; merr shufrën nga rafti dhe përkulu nga ijët; shufra poshtë deri sa krahët të shtrihen; "Keeping your back flat, pull the bar up toward your navel area"; ule ngadalë; "keep the back straight with a slight bend in the knees." Faqja nuk liston gabime; tre gabimet e udhëzuesit janë të kthyera nga ky tekst (shpina e sheshtë, gjunjët me përkulje, vija kyç-bërryl-shpatull), jo nga një listë e burimit.
- Stoppani, Back-Building Workout Breakdown: "The barbell bent-over row is a great exercise for building thickness and width in the back."; "research shows that rows may be a better exercise for targeting the lats than pulldowns." (përmbledhje).
- NASM nuk e hap faqen e rreshtit me shufër (client_error). Nuk u hap Fenwick 2009 (ngarkesa lumbare te rreshti): buxheti i WebFetch mbaroi.

## 4. One-Arm_Dumbbell_Row
- ACE, Single Arm Row (https://www.acefitness.org/resources/everyone/exercise-library/126/single-arm-row/): gjuri dhe dora e njëjtë në stol, dora nën shpatull, gjuri nën ijë; "Your back should be flat and head aligned with your spine."; shpatullat poshtë e pas pa harkuar belin; nxirre frymën dhe tërhiq dumbbell-in drejt ijës, krahu afër trupit; ngjitu deri sa s'mund pa rrotulluar trungun; thith frymën dhe ule ngadalë; "Avoid rotating your body or changing the position of your spine throughout the lift."; mos lër belin të harkohet, as shpatullën të bjerë; përdor pasqyrë (përmbledhje).
- Stoppani, Back-Building: artikulli nuk flet për këtë ushtrim (vetëm rreshtin me kabllo me një krah); nuk u përdor për të.

## 5. Barbell_Deadlift (konvencional)
- NASM, Barbell Deadlift (https://www.nasm.org/resource-center/exercise-library/barbell-deadlift): këmbët në gjerësinë e ijëve, shufra mbi mesin e këmbës, kapja pak më e gjerë se shpatullat; shpatullat mbi shufër, tibiat vertikale, hiq lirshmërinë; shtyj nëpër gjithë këmbën, ijët dhe gjunjët bashkë, "Maintain a neutral spine"; ule duke u përkulur te ijët dhe gjunjët; gabimet (citate): "Excessive spinal flexion during the pull, which compromises spinal stability and increases injury risk"; "Allowing the bar to drift away from your body, which increases lower back stress"; "Poor positioning with shoulders behind the bar, which makes the lift mechanically difficult"; "Jerky movements or excessive momentum, which reduces force production and safety"; "Using excessive weight that compromises spinal position or technique". Faqja nuk jep tempo as frymëmarrje.
- ACE, Deadlift (https://www.acefitness.org/resources/everyone/exercise-library/6/deadlift): shufër, "Advanced"; këmbët "about shoulder-width apart", gishtat pak jashtë; kapje "over-under"; shpina e sheshtë, ijët përpara, shpatullat pas; "the glutes and the back of the thighs should feel the work, NOT the back." **Mospërputhje e vogël:** këmbët në gjerësinë e ijëve (NASM) kundrejt shpatullave (ACE); udhëzuesi i thotë të dyja.
- Stoppani, Deadlift Tips (https://www.jimstoppani.com/training/deadlift-tips), "Written By Jim Stoppani, PhD", "Updated September 28, 2023": kapje e alternuar plus magnez; rripa kur kapja kufizon; këpucë të sheshta me shollë të hollë; lockout nga rafti, shufra rreth 3 inç nën gju, rreth 3 sete me 3–6 përsëritje, me shpërthim. **Mospërputhje:** Stoppani: nisja duke shtyrë thembrat dhe shtrirë gjunjët i pari ("Start the dead by pushing through your heels to lift the bar by first extending at the knees"), NASM: ijët dhe gjunjët bashkë; udhëzuesi ndjek NASM te hapat.
- Shënim: ACE sugjeron kapje të përzier; Stoppani kapje të alternuar: e njëjta gjë.

## 6. Sumo_Deadlift
- Stoppani, Deadlift Tips: këmbët "about twice as wide as conventional, turned out slightly", rregullo sipas gjatësisë së këmbëve; "The sumo style dead allows you to keep your back a bit more upright than the standard dead."; qëndrimi i gjerë e shkurton rrugën e shufrës; kërkim EMG i Duke University: sumo më shumë kuadriceps dhe pjesa e brendshme e pasme e kofshës, konvencional më shumë vithe dhe pjesa e jashtme; rekomandon të dyja (përmbledhje WebFetch).
- Cholewa dhe kolegët, 2019 (https://jssm.org/jssm-18-448.xml-Fulltext): "No significant differences between CDL 1RM and SDL 1RM were found."; "the sumo deadlift may be slightly mechanically advantageous for deadlift naïve individuals with longer torsos" (R² = 0,154).
- **Kujdes:** NASM dhe ACE nuk kanë faqe sumo që WebFetch të hapte (NASM client_error). Gabimet dhe siguria e sumo-s janë marrë nga faqja NASM e deadlift-it me shufër dhe te teksti janë shënuar "(NASM, deadlift me shufër)". Kontrolluesi të vendosë nëse mjafton.

## 7. Stiff-Legged_Dumbbell_Deadlift
- NASM, Dumbbell Romanian Deadlift (https://www.nasm.org/resource-center/exercise-library/dumbbell-romanian-deadlift): "Stand with feet hip-width apart holding a dumbbell in each hand"; kapje neutrale, barku i forcuar, shpatullat pas e poshtë; shtyllë neutrale, gjunjë pak të përkulur; ijët pas, deri te shtrirja e mirë, rreth mesit të tibias ose pak më lart; "Drive your hips forward to stand upright."; ndalo para lockout-it; gabimet (citate): "Excessive spinal flexion or rounding the lower back, which removes stability."; "Bending the knees too much, which converts movement into a squat variation."; vrulli, dumbbell-e shumë të rënda, shtytje e dobët e ijëve.
- ACE, Romanian Deadlift (https://www.acefitness.org/resources/everyone/exercise-library/317/romanian-deadlift/), me shufër, "Intermediate": përkulje e lehtë e gjunjëve, shpinë e drejtë; ndalo kur ndjen tension te pjesa e pasme e këmbëve; mbaje shufrën shumë afër trupit. Faqja nuk përmend dumbbell-e; udhëzuesi e thotë këtë.
- **Pyetje e hapur:** emri është "stiff-legged", burimet e hapura përshkruajnë Romanian deadlift me gjunjë pak të përkulur. Asnjë burim i hapur nuk e dallon të parin (gjunjë më të drejtë). Videoja e Stoppani-t "Romanian Dedlift vs Stiff-Legged Deadlift" (te `exercise-videos.ts`) nuk u lexua; orkestruesi të shohë përshkrimin e saj.

## Çfarë nuk u hap sot
- Europe PMC (Wilk, Korakakis, Escamilla sumo 2000, Youdas pull-up, McAllister hamstring): kufiri i WebFetch; Wilk dhe Korakakis u lexuan nga pmc.ncbi.nlm.nih.gov, por WebFetch tha "stored copy" të datave 17.11.2026 dhe 16.09.2026, jo sot. Fenwick 2009 (pubmed) nuk u hap.
- NASM sumo deadlift, NASM barbell bent over row, ACE technique series deadlift (Pete McCall, 2015): client_error.
- NSCA Standards 3.2 u hap (spotting për pesha mbi trup); nuk përmend deadlift-in, ndaj nuk u përdor.
- Videot nuk u përdorën.

## Ndreqjet pas kontrollit (06.12.2026)

Kontrolluesi `vrull-reviewer` hapi lidhjet e këshillave dhe të sigurisë dhe një pjesë të të tjerave. Ndreqjet:

- Barbell Deadlift: "ngre kraharorin" → "shpina neutrale dhe e sheshtë".
- Sumo Deadlift: hiqen thembrat dhe "afër këmbëve" (Stoppani nuk i thotë për sumo-n) dhe dy gabimet e NASM-it për ngarkesën dhe vrullin; shtohet qëndrimi i gjerë sipas Stoppanit.
- Stiff-Legged Dumbbell Deadlift: rreshti i parë thotë hapur se udhëzuesi ndjek Romanian deadlift me dumbbell të NASM-it (si edhe përshkrimi i bibliotekës: gjunjë pak të përkulur, "bending at the waist").
- Bent Over Barbell Row: gabimet thonë "ACE e përshkruan me…", jo se ACE i rendit si gabime.
