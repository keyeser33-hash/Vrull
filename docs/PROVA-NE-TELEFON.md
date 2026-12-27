# Prova në telefon pas një versioni të ri

Rreth 10 minuta, një herë pas çdo versioni që ndryshon pjesën native (0.20.0 i pari). Prova në emulator (`android-smoke.yml`) i kalon të gjitha këto me kamerë virtuale dhe një app muzike prove; këtu provohen me telefonin, kamerën dhe muzikën e vërtetë. Kur një hap nuk shkon, shkruaj hapin dhe çfarë pe: kjo bëhet provë e re (docs/MESIMET.md).

## 1. Përditësimi (2 min)

- [ ] Te 0.16.0: përditësimi te Cilësimet (ose njoftimi i versionit të ri) → shkarkohet dhe instalohet.
- [ ] Njoftimi "Vrull u përditësua" del.
- [ ] App-i hapet te Sot pa hyrje të re; seanca e hapur, matjet, ushqimi dhe fotot e mëparshme janë aty.

## 2. Seanca dhe njoftimi (3 min)

- [ ] "Fillo stërvitjen", ruaj një set: pushimi nis.
- [ ] Kyçe telefonin: "Pushimi mbaroi" vjen në kohë, me ekran të fikur.
- [ ] Nga njoftimi me ekran të kyçur: "Ruaj setin" kalon te seti tjetër pa shkyçur telefonin.
- [ ] Hape app-in: seti i ruajtur nga njoftimi është aty, me orën e prekjes.

## 3. Videoja e formës (2 min)

- [ ] Ikona e kamerës te seanca: Android-i kërkon lejen e kamerës një herë.
- [ ] Regjistro 5 s, "Ruaj te seti": videoja luhet te ushtrimi.
- [ ] Gjatë regjistrimit shtyp Home, pastaj kthehu: regjistrimi është ndalur dhe mbajtur ("Regjistruar 0:0…"), kamera hapet sërish. Drita e kamerës nuk mbetet ndezur kur app-i është në sfond.
- [ ] "Ndërro kamerën" kalon te kamera e përparme.
- [ ] Me mënyrën e aeroplanit: videoja ruhet; kur kthehet rrjeti, ngarkohet.

## 4. Muzika (2 min)

- [ ] Te seanca: "Lidh muzikën tënde" → "Qasja te njoftimet" → ndize Vrullin → kthehu: karta ikën.
- [ ] Luaj diçka në Spotify ose YouTube Music: kënga dhe tempo (BPM) dalin te seanca.
- [ ] "Kënga tjetër" te seanca e ndërron këngën.
- [ ] Te njoftimi i seancës: pauzë, luaj, para dhe mbrapa punojnë, edhe me ekran të kyçur.

## 5. Pjesa tjetër (1 min)

- [ ] Trupi 3D vizatohet dhe rrotullohet (emulatori shpesh nuk ka WebGL).
- [ ] Trupi 3D, drita dhe kamera (V53): te Rikuperimi dhe te Volumi javor muskujt ndriçojnë, dhe kthimi me gisht është i rrjedhshëm (pa ngecje) edhe kur shumë muskuj kanë aureolë.
- [ ] Te trupi i plotë, rrëshqitja lart-poshtë mbi model e lëviz faqen; zvarritja anash e kthen trupin. Dy gishta afrojnë te vendi ku janë; pastaj një gisht e anon kamerën edhe lart-poshtë, dhe "Pamja e plotë" kthen te fillimi.
- [ ] Shina e këndeve (Para, 3/4, Anash, Mbrapa) e kthen trupin butë; prekja e një muskuli hap kartën me vijën te muskuli, dhe "×" kthen te trupi i plotë.
- [ ] Cilësimet › Gjuha › English: njoftimi i seancës kalon në anglisht.
- [ ] Butoni mbrapa i Android-it kthen te faqja e mëparshme; te Sot e çon app-in në sfond.

## 6. Ushqimi i ri, auditimi dhe PDF-ja (0.26.0, 4 min)

- [ ] Sot, në një telefon pa lejen e njoftimeve: "Fillo stërvitjen" hap fletën "Njoftimi i pushimit"; "Lejo njoftimet" kërkon lejen e Android-it, "Jo tani, fillo pa to" e nis seancën. Butoni tregon "Po fillon" dhe nuk zbehet.
- [ ] Ushqimi: "Si në plan" te vakti i radhës shton vaktin dhe njoftimi "Zhbëj" e heq; uji +250 dhe "Zhbëj" po ashtu, pa vonesë të dukshme.
- [ ] "Çfarë hëngre?" → shkruaj "pule" → rezultatet dalin pa internet; "+" e shton në shportë; "Shto te vakti" kthen te Ushqimi me njoftimin.
- [ ] Barkodi nga fusha hap kamerën; produkti i gjetur hap sasinë.
- [ ] "Plotëso makrot": në mes të ditës thotë "Plani i ditës e mbush proteinën" (ose çfarë mungon); në mbrëmje propozon deri në 3 kombinime.
- [ ] Kutia e AI-së bosh: kufiri i muajit është 40 € për pronarin.

- [ ] Ushqimi › Objektivat: zgjidh "Plani i Jimit"; Plani im tregon "Si te PDF-ja", 3 vezë te mëngjesi 2 dhe salmon 227 g te darka.
- [ ] Me stërvitje në 18:00, vakti pas stërvitjes del rreth 19:00, dhe darka 1 orë më pas.

## 7. Sot i ri, seanca e re dhe Mëso (0.27.0, 6 min)

Para instalimit: migrimi `20261116090000_learn_events.sql` te Supabase › SQL Editor (pa të, Cilësimet dhe "A e dije?" nuk sinkronizohen).

- [ ] Sot: tre matësit në krye; prekja e ujit e rrit numrin menjëherë dhe "Zhbëj" e kthen; shtypja e gjatë hap 250, 330, 500 ml.
- [ ] Vija e ditës: prekja e një pike hap vaktin; rrëshqitja e gishtit tregon flluskën pa lëvizur faqen; shtypja e gjatë mbi darkën e lëviz dhe thotë "për sot"; nesër darka është në orën e zakonshme.
- [ ] Rripi i javës: prekja e një date të kaluar hap fletën me seancën dhe ushqimin; e nesërmja tregon stërvitjen e planifikuar.
- [ ] "Si ndihesh?": 4 pyetje si story, pastaj gatishmëria; rrethi bëhet "Gati N%". Rikujtuesi i mëngjesit hap story-n.
- [ ] Seanca: tabela me setet, "Ruaj setin" → rreshti i ruajtur dhe "Zhbëj" menjëherë; "Zhbëj" ndal pushimin dhe njoftimin e tij; prekja e një seti të kaluar e ndryshon (edhe te ushtrimi i mëparshëm nga lista).
- [ ] Gjatë pushimit: tabela poshtë unazës; karta "A e dije?" nuk e mbulon "Ruaj setin".
- [ ] "Mbyll stërvitjen" kalon nga "Kontrollo setet".
- [ ] Faqja e Bench Press: lëvizja me dy foto, "Shiko videon" luan brenda app-it, udhëzuesi me "Burimi" poshtë çdo seksioni.
- [ ] Mëso: "A e dije?" te Sot hap story-n me burimin; të dielën pas 20:00 rrethi "Kuizi"; Progresi › Mëso tregon faktet e para.
- [ ] Cilësimet › Mëso: çelësi "A e dije?" i fik kartat.

## 8. Lista e Vrullit, shpjegimi dhe shufra (0.28.0, 4 min)

Para instalimit: `vrull-0.28-lista.sql` te Supabase › SQL Editor (pa të, ushqimet e listës dhe produktet me barkod nuk sinkronizohen).

- [ ] Ushqimi › Shto: "veze", "kos", "byrek" pa internet (modaliteti aeroplan) japin rezultate menjëherë, me emrin shqip dhe anglishten pranë.
- [ ] Një ushqim i listës i shtuar te dreka del edhe pas sinkronizimit, me të njëjtat vlera.
- [ ] Barkodi: një produkt i skanuar del te kërkimi i radhës.
- [ ] Faqja e Bench Press: "Shpjegoje më shumë" jep 3–6 paragrafë me "Shpjeguar nga AI"; hapja e dytë punon pa internet; pa internet dhe pa shpjegim të ruajtur butoni thotë pse.
- [ ] Tastiera e peshës te Bench Press: "Shufra" → 15 kg ndryshon disqet për anë; hape përsëri, mbetet 15 kg.
- [ ] Të dielën, kur java e re ka pesha të reja: rreshti "N pesha të reja" hap Peshat e javës; pas "Prano peshat" rreshti ikën.
- [ ] Cilësimet › Burimet dhe licencat: USDA, Ciqual, CoFID, Livsmedelsverket dhe Open Food Facts me licencat.

## 9. Pjatat shqiptare (0.29.0, 2 min)

- [ ] Ushqimi › Shto, pa internet: "byrek" jep byrekët e parët, "tave kosi" dhe "flija" pjatën; "pule" jep gjoksin e pulës para pjatës.
- [ ] Prekja e "Tavë kosi": receta me përbërësit, "vlerësim" dhe burimi me lidhje; çipi "4" i fikur.
- [ ] "+" te "Byrek me spinaq": te dita del "1 copë", 264 kcal.

## 10. Widget-i "Vrull sot" (0.53.0, 3 min)

Emulatori provon pamjen që app-i i jep telefonit, "+250 ml" në radhë dhe hapjen nga widget-i; vetë widget-in në ekranin kryesor e sheh vetëm telefoni.

- [ ] Mbaj gishtin mbi ekranin kryesor › Widget-et › Vrull: "Vrull sot" del me shembullin (stërvitja, proteina, uji, "Fillo", "+250 ml"). Shtoje: zë 4 × 2.
- [ ] Në ditë stërvitjeje: emri i ditës me orën, "Proteina: mbeten … g", "Uji … nga … L", butoni "Fillo" në prush. Në ditë pushimi "Ditë pushimi" dhe "Hap".
- [ ] Mbyll app-in (hiqe nga lista e app-eve të fundit), prek "+250 ml" dy herë: uji rritet menjëherë me 0,5 L. Hap app-in: te Sot uji ka dy gota me orën e prekjeve, jo katër.
- [ ] "Fillo" me app-in të mbyllur: hapet seanca e stërvitjes së sotme. Pas mbylljes së saj widget-i thotë "U krye për sot" (brenda pak sekondave pasi del nga app-i).
- [ ] Ngushtoje në 2 × 2: tekstet dhe dy butonat ("Fillo", "+250") mbeten të lexueshëm, pa u prerë butonat.
- [ ] Ndërro gjuhën te Cilësimet › Pamja në anglisht: widget-i thotë "Vrull today" dhe "Start" pasi del nga app-i.
- [ ] Të nesërmen në mëngjes, pa e hapur app-in: widget-i tregon ditën e re (stërvitja ose pushimi, proteina e plotë, uji 0,0).

## 11. Vrull pa Supabase (0.54.0, 3 min)

Emulatori provon nisjen me sesion të skaduar dhe server të ndalur; këtu shihet telefoni i vërtetë me të dhënat e tua.

- [ ] Instalo `TrainingHub-0.54.0.apk` mbi app-in ekzistues ("Përditëso", jo çinstalim): Vrull hapet te Sot me stërvitjet dhe ushqimin e tua, edhe nëse më parë kishte mbetur te hyrja.
- [ ] Cilësimet › Sinkronizimi thotë "Serveri nuk përgjigjet" ose "Hyr përsëri" sa kohë Supabase-i është i ndalur; Sot, Ushqimi dhe seanca punojnë njësoj.
- [ ] Pas "Mbyll stërvitjen" ose "Mbyll ditën": te app-i i skedarëve, Documents › Vrull ka `vrull-kopja-<data>-<ora>.json`; Cilësimet › Llogaria tregon "Kopja e fundit".
- [ ] Ushqimi › dje › një vakt › "Shto": faqja thotë ditën, dhe ushqimi del te dje, jo te sot.
- [ ] Cilësimet › Versioni › "Kontrollo tani" thotë "i fundit" pa pasur nevojë për Supabase.

## 12. Shkurtoret te ikona (0.60.0, 1 min)

- [ ] Mbaj shtypur ikonën e Vrullit: dalin Fillo stërvitjen, Shto ushqim, Shëno peshën dhe Foto progresi, me ikonat e tyre. Me një stërvitje të hapur, dil me Home dhe prek "Shëno peshën": hapet matja, dhe butoni mbrapa kthen te seanca, te i njëjti set.

## 13. Kamera e fotove me hijen (0.60.0, 3 min)

Emulatori ka vetëm kamerën e pasme dhe e merr foton pa kohëmatës; hija mbi trupin, pasqyra dhe dridhja shihen vetëm në telefon.

- [ ] Progresi › Fotot, prek foton "Para" të një dite më të hershme › "Bëj foto të re sot": kamera hapet brenda app-it, hija e asaj fotoje del mbi pamjen me datën e saj dhe një prekje te "Hija" e fik.
- [ ] Mbështete telefonin, zgjidh 10 s dhe shko te vendi: numri lexohet nga dy metra, ekrani nuk fiket, dhe telefoni dridhet kur fotoja merret.
- [ ] "Ruaje": fotoja te faqja e fotove ka pikërisht atë që tregonte korniza, dhe kamera kalon te "Anash". Pas të tria pozave kamera mbyllet.
- [ ] "Ndërro kamerën": e përparmja tregon si në pasqyrë, por fotoja e ruajtur nuk është e kthyer (një shkrim në mur lexohet drejt).
- [ ] Shtyp Home gjatë numërimit dhe kthehu: numërimi është anuluar, kamera hapet sërish, dhe drita e saj ishte e fikur sa kohë app-i ishte në sfond.
- [ ] Hiqe lejen e kamerës te cilësimet e telefonit dhe hape përsëri: ekrani e thotë, "Zgjidh nga galeria" është butoni kryesor, dhe dritarja e lejes nuk hapet pa pushim. Jepe lejen dhe kthehu: kamera hapet vetë.

## 14. I shpejtë dhe i saktë (0.61.0, 3 min)

- [ ] Hap Vrullin nga ikona: Sot mbushet pa pritje të dukshme. Kalo Progresi › Cilësimet › Sot: asgjë nuk lëviz nën gisht pasi hapet faqja.
- [ ] Progresi › Shto matjen: vlerat e vjetra janë të zbehta. Ndrysho vetëm peshën; rreshti thotë "Ruhen: pesha". Pas ruajtjes, historia e belit nuk ka vlerë të re.
- [ ] Shkruaj një peshë 5 kg më të madhe: faqja pyet "E saktë?" para se ta ruajë.
- [ ] Ushqimi › Suplementet › Shto suplement, "Pas stërvitjes": te "Dita" e një dite stërvitjeje del me orën e vet, dhe njoftimi vjen në atë orë.

## 15. Ushqimi që korrigjohet (0.62.0, 4 min)

- [ ] Ushqimi: prek një vakt të shënuar, pastaj një ushqim të tij: hapet "Sasia" me sasinë që ke shënuar. Ndryshoje, pastaj prek "Zhbëj" te njoftimi: kthehet si ishte.
- [ ] Te vakti i radhës prek "Ndrysho", rrite një sasi dhe regjistroje. Nesër plani ka sasinë e vjetër.
- [ ] Prek pllakën e ujit (jo "+250"): dalin gotat e ditës me orën. Hiq një; totali ulet, dhe "Zhbëj" e kthen.
- [ ] Pa internet, te "Çfarë hëngre?" shkruaj "një mollë e madhe dhe 2 vezë": kutia i lexon të dyja, dhe pas regjistrimit njoftimi ka "Zhbëj".
- [ ] Cilësimet › Rikujtuesit, me ushqimin që e shënon në mbrëmje: rreshti i ujit thotë si vepron, dhe asnjë njoftim vakti nuk vjen para orës së zgjimit.
- [ ] Hape Ushqimin pas mesnate: "Mbyll ditën" është ende lart, dhe Sot thotë se kaloritë janë të ditës që shkoi.

## 16. Stërvitja pa surpriza (0.63.0, 3 min)

- [ ] Te Sot prek "Kapërce", pastaj "Ktheje": stërvitja është prapë e radhës, dhe asnjë njoftim stërvitjeje nuk vjen sa ajo është e kapërcyer.
- [ ] Te Plank: "Nis", vendose telefonin në dysheme dhe mbaj. Telefoni dridhet te synimi, ekrani rri ndezur, dhe koha vazhdon edhe pasi e kyç dhe e hap.
- [ ] Një ushtrim që nuk e ke bërë kurrë: pesha e propozuar duket e lehtë, por jo qesharake. Shkruaj sa ishte e vërteta: kjo e rregullon tabelën.
- [ ] Prek dy herë shpejt "Ruaj setin" te seti i fundit: "Kontrollo setet" mbetet hapur.
- [ ] Prek shpejt "+" te pesha disa herë: çdo prekje numërohet.

## 17. Progresi që përgjigjet (0.64.0, 4 min)

- [ ] Hap Progresin: numri i madh i Forcës duket pa rrëshqitur, dhe rreshtat poshtë tij thonë të njëjtën gjë.
- [ ] Prek një ushtrim te fundi i faqes, pastaj butonin mbrapa të telefonit: faqja kthehet te rreshti ku ishe.
- [ ] Te Historiku hap një stërvitje, "Fshi setin", pastaj "Zhbëj": seti kthehet, dhe njoftimi nuk mbulon asnjë buton.
- [ ] Vendos shkronjat e telefonit te madhësia më e madhe dhe shiko Sot, Objektivat dhe "Sipas matjeve": asnjë numër nuk pritet.
- [ ] Ndalo njoftimet e Vrullit te cilësimet e telefonit: Cilësimet › Rikujtuesit e thotë, dhe prekja hap cilësimet e app-it.
- [ ] Pa internet, hap Miqtë: thuhet menjëherë, pa pritje.

## 18. Android-i nuk humb dhe nuk shpik asgjë (Vala 28, 8 min)

- [ ] Me seancë të hapur, ruaj një set nga njoftimi me app-in të mbyllur (hiqe nga lista e të fundit). Hape app-in vetëm pas më shumë se 12 orësh: seti është te historiku, dhe seanca mbaron në orën e atij seti.
- [ ] Prek "Fillo" te widget-i, mbylle stërvitjen, pastaj lëre app-in në sfond disa orë (ose ndiz "Mos i mbaj aktivitetet" te opsionet e zhvilluesit) dhe kthehu nga lista e të fundit: asnjë stërvitje nuk nis vetë. E njëjta gjë me prekjen e njoftimit të seancës: seanca nuk hapet sërish.
- [ ] Shëno të gjithë vaktet e mbetura nga njoftimet ("Hëngra si në plan") pa e hapur app-in: "Mbyll ditën" nuk vjen. Kur mbetet një vakt, vjen pa numër.
- [ ] Me ujin prapa ritmit, prek "+250 ml" te widget-i sa të mbulohet: rikujtuesi i ujit nuk vjen.
- [ ] Ndrysho zonën orare të telefonit pa e hapur app-in: rikujtuesi i radhës vjen në orën vendore, jo në orën e vjetër.
- [ ] Me njoftimet e Vrullit të ndaluara 3 ditë, lejoji përsëri: asnjë rikujtues nuk është heshtur vetë.
- [ ] Pas "Mbyll stërvitjen", "Pushimi mbaroi" nuk mbetet te paneli.
- [ ] Cilësimet › Stërvitja ime › "Ekrani i ndezur gjatë stërvitjes": te seanca ekrani nuk fiket; me Home ose te një faqe tjetër fiket si zakonisht.
- [ ] Shto pllakën "+250 ml ujë" te paneli i shpejtë. Prek me ekran të kyçur: nëntitulli (Android 10+) rritet dhe, pas hapjes së app-it, Sot ka gotën një herë.
- [ ] Ora: refuzo lejen e sensorit; del rreshti "Lejo sensorin" (i lexueshëm i tëri në orë të rrumbullakët, me prekje të lehtë) që hap cilësimet e app-it. Jepe lejen: rreshti ikën dhe ritmi matet. Nëse dialogu mbyllet pa përgjigje, ora pyet përsëri.
- [ ] Vetëm me Android 7: përditësimi brenda app-it nis instalimin dhe app-i nuk mbyllet pas tij.

## 19. Gjithçka që mbetej (0.65.0, 10 min)

- [ ] Cilësimet › "Pajisjet e palestrës": zgjidh disqet dhe hapin e dumbbell-ave të palestrës sate. Te seti me shufër disqet e vizatuara janë ato që vë vërtet.
- [ ] "Ritmi" te një set: dridhja dëgjohet në dorë edhe me telefonin në stol, dhe tingulli nuk e ndal muzikën.
- [ ] Ngrohja me hapa: fotot ndërrohen, numërimi vazhdon me ekran të ndezur, dhe "Kaloje" kalon menjëherë.
- [ ] Kardio › intervalet me muzikën ndezur: tingulli dëgjohet mbi të. Dil nga app-i për një minutë dhe kthehu: faza është e duhura.
- [ ] Trupi › rrëshqitësi i kohës: gishti e lëviz pa e rrotulluar faqen, dhe "Luaj" nuk ngec.
- [ ] Mbyllja e stërvitjes: muskujt ndizen një nga një; "Ndaj rekordin" hap ndarjen e telefonit me kartën; medalja te Arritjet rrotullohet me gisht.
- [ ] Programi › "Stërvitje e lirë": shto dy ushtrime, mbylle. Sot tregon ende të njëjtën stërvitje të radhës, dhe Historiku e ka të lirën me emrin e muskujve.
- [ ] Programi › "Bëj pauzë" me datë kthimi: asnjë njoftim stërvitjeje deri atë ditë; "Kthehu tani" i kthen.
- [ ] Ushqimi: krijo një gatim me barkod ose me kërkim, shënoje me gramë dhe shiko porcionet që mbeten.
- [ ] Me dy telefona, ndryshoje të njëjtin set në të dy, pastaj sinkronizoji: mbetet ndryshimi i fundit (kërkon Supabase të ndezur).

## 20. Widget-i i vogël dhe pushimi te shiriti i gjendjes (0.65.0, 5 min)

Emulatori kontrollon vetëm që widget-i i dytë njihet nga sistemi dhe që njoftimi i pushimit nuk prish gjë nën Android 16; vizatimi shihet këtu.

- [ ] Mbaj gishtin mbi ekranin kryesor › Widget-et › Vrull: dalin "Vrull sot" dhe "Uji dhe proteina". Shtoje të dytin: zë 2 × 1, me litrat, synimin dhe "+250" majtas, proteinën me synimin djathtas, pa numra të prerë. Zgjeroje në 3 × 1: mbetet i rregullt.
- [ ] Me app-in të mbyllur, prek ujin te widget-i i vogël: app-i nuk hapet, dhe uji rritet te të dy widget-et. Prek pllakën "+250 ml ujë" dhe "Piva një gotë" te rikujtuesi: rriten përsëri të dy. Hap app-in: Sot ka çdo gotë një herë.
- [ ] Prek proteinën: hapet Ushqimi i sotëm. Shëno një vakt dhe dil me Home: proteina ndryshon te widget-i.
- [ ] Ktheje ekranin kryesor shtrirë (ose zgjidh një rrjetë të dendur): dalin dy rreshta me pikën dhe pjatën, pa numra të prerë. Ujin e shënon vetëm butoni "+250"; çdo prekje majtas tij, edhe mbi ujin, hap Ushqimin dhe nuk shton gotë.
- [ ] Ndërro gjuhën në anglisht: "of 3.5 L", "Protein". Të nesërmen, pa e hapur app-in, uji dhe proteina nisin nga zero. Dil nga llogaria: widget-i thotë "Hape Vrullin për të nisur".
- [ ] Android 16 me përditësimin e parë (16 QPR1) ose më i ri: ruaj një set dhe dil te app-i i muzikës. Koha që mbetet numërohet te shiriti i gjendjes; te ekrani i kyçur njoftimi "Pushimi" ka kohën dhe "Kapërce pushimin", që e mbyll. +15 s te seanca e zgjat edhe kohën te shiriti; në fund ajo ikën vetë dhe vjen "Pushimi mbaroi".
- [ ] Po aty: hiqe njoftimin e pushimit me gisht dhe ndërro këngën. Pastaj mbylle app-in nga lista e të fundit, ruaj një set te ekrani i kyçur, hiqe përsëri njoftimin, hap app-in para se të mbarojë pushimi dhe shtyp +15 s. Njoftimi nuk kthehet deri te pushimi tjetër; në fund të kohës vjen "Pushimi mbaroi".
- [ ] Ndaloji "Live Updates" (Përditësimet e drejtpërdrejta) te njoftimet e Vrullit, ose provo një telefon nën Android 16: pushimi është njoftimi i zakonshëm "Pushimi mbaron për …", si deri tani.
