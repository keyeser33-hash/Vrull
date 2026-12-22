# Instalimi në telefon

Vrull (projekti Training Hub; emri i app-it nga 0.20.0) nuk është në Play Store. APK-ja ndërtohet nga GitHub Actions dhe publikohet te [Releases](https://github.com/keyeser33-hash/Vrull/releases) e repo-s.

## 1. Një herë: çelësi i nënshkrimit

Çdo APK nënshkruhet me të njëjtin çelës. Android e instalon një version të ri mbi të vjetrin vetëm kur çelësi është i njëjti. Prandaj çelësi ruhet në dy vende.

**Në GitHub** (pa këtë, ndërtimi i APK-së ndalet me mesazhin "Mungon çelësi i nënshkrimit"):

1. Hap repo-n në GitHub, pastaj **Settings → Secrets and variables → Actions**.
2. **New repository secret**, emri `TH_KEYSTORE_BASE64`, vlera: i gjithë teksti i skedarit `traininghub-release.jks.base64.txt`.
3. **New repository secret**, emri `TH_KEYSTORE_PASSWORD`, vlera: teksti i skedarit `traininghub-release-password.txt`.

**Kopje rezervë:** ruaj `traininghub-release.jks` dhe fjalëkalimin në një vend privat (menaxher fjalëkalimesh ose Google Drive). Secret-et e GitHub-it nuk lexohen dot më pas. Nëse çelësi humbet, një version i ri nuk instalohet mbi të vjetrin: duhet çinstaluar app-i, dhe humbin të dhënat që nuk janë sinkronizuar ende me Supabase.

Workflow-i kontrollon gjurmën e certifikatës. Nëse dikush vendos një çelës tjetër te secret-et, ndërtimi ndalet para se të dalë një APK që nuk instalohet dot si përditësim.

## 2. Instalimi i parë

1. Në telefon, hap në shfletues [versionin e fundit](https://github.com/keyeser33-hash/Vrull/releases/latest). Repo-ja është publike, nuk duhet hyrje në GitHub.
2. Shkarko `TrainingHub-X.Y.Z.apk`.
3. Hape skedarin. Herën e parë Android kërkon leje për të instaluar app-e nga ky burim: **Cilësimet → Lejo nga ky burim** (Allow from this source). Kjo bëhet vetëm një herë për shfletuesin ose për app-in e skedarëve.
4. **Instalo**. Nëse Play Protect thotë që app-i është i panjohur, zgjidh **Më shumë detaje → Instalo gjithsesi**.
5. Hap Vrull nga ekrani kryesor dhe hyr me emailin dhe fjalëkalimin e llogarisë që krijove te Supabase. Hyrja kërkon internet vetëm herën e parë; pastaj zgjedh gjuhën dhe vendos peshën, ditët dhe orën e stërvitjes, zgjimin dhe gjumin, dhe programi nis nga Java 0.

## 3. Përditësimet

Nga versioni 0.15.0, përditësimet vijnë brenda app-it. Nga 0.54.0 app-i i merr nga Release-i publik në GitHub, edhe kur Supabase-i nuk përgjigjet dhe edhe nga faqja e hyrjes.

**Një herë, për të kaluar te 0.54.0** (versionet 0.50–0.53 nuk e shohin dot, sepse lexojnë vetëm Supabase-in): shkarko `TrainingHub-0.54.0.apk` nga [Releases](https://github.com/keyeser33-hash/Vrull/releases/latest), hape dhe zgjidh **Përditëso** (Update). Mos e çinstalo app-in më parë dhe mos shtyp "Dil": të dhënat janë në telefon.

Pas kësaj:

1. Kur ka version të ri, te **Sot** del rreshti "Versioni X.Y.Z është gati" (edhe te **Cilësimet → Versioni**). Kontrolli bëhet kur hapet app-i me internet, të shumtën një herë në 6 orë; **Kontrollo tani** nuk pret.
2. Prek rreshtin: fleta tregon çfarë ka të re dhe madhësinë. Prek **Përditëso**.
3. Herën e parë Android-i kërkon lejen **Instalo app të panjohura** për Vrull: **Lejo instalimin → Lejo nga ky burim**, kthehu te app-i dhe prek përsëri **Përditëso**.
4. App-i e shkarkon, kontrollon që skedari është ai i versionit (SHA-256) dhe e instalon. Në Android 12 e lart, pas lejes së parë, pa dritare konfirmimi. Vrull mbyllet për pak dhe njoftimi "Vrull u përditësua" (në gjuhën e app-it) e hap përsëri.

Me dorë mbetet gjithmonë e mundur: shkarko APK-në e versionit të ri nga Releases, hape dhe zgjidh **Përditëso** (Update).

Mos e çinstalo app-in para përditësimit. Përditësimi mban të gjitha të dhënat e telefonit, sepse çelësi është i njëjti dhe numri i versionit rritet. Android-i nuk instalon kurrë një APK me çelës tjetër mbi Vrull. Skedari i APK-së mbetet `TrainingHub-X.Y.Z.apk` dhe `appId` mbetet `al.traininghub.app`, që versionet e vjetra ta njohin përditësimin.

### Një herë: çelësi që publikon versionet te app-i

GitHub Actions i vendos APK-në dhe `latest.json` te bucket-i privat `app-releases` i Supabase-it. Për këtë i duhet një çelës sekret i Supabase-it, që e vendos vetë, pa kaluar nga askush tjetër:

1. Te Supabase: **Project Settings → API Keys → Publishable and secret API keys**. Te **Secret keys**, **Add new secret key**, me emrin `github-releases`. Kopjo vlerën (`sb_secret_…`).
2. Te GitHub, repo-ja `Vrull`: **Settings → Secrets and variables → Actions → New repository secret**. Emri: `SUPABASE_SECRET_KEY`, vlera: çelësi i kopjuar. **Add secret**.

Pa këtë secret, ose kur projekti i Supabase-it është i ndalur, Release-i në GitHub del njësoj dhe app-i nga 0.54.0 e sheh; vetëm versionet deri te 0.53.2 nuk e shohin. Nëse çelësi rrjedh, fshihet te Supabase dhe krijohet një i ri; app-i nuk ndikohet.

## 4. Lejet

- **Njoftimet:** app-i i kërkon në stërvitjen e parë, për timer-in e pushimit. Lejoji.
- **Alarmet e sakta:** në Android 13 e lart jepen vetë. Në Android 12, nëse app-i të dërgon te cilësimet, aktivizo **Alarmet dhe rikujtuesit**.
- **Bateria:** nëse timer-i vonon me ekran të kyçur, te Vrull hap **Cilësimet → Timer-i i pushimit → Hiq kufizimin e baterisë** dhe lejoje. Ose te cilësimet e telefonit: **App-et → Vrull → Bateria → Pa kufizime**.

## 5. Verifikimi i zhvilluesve nga Google

Nga viti 2027, Google do të kërkojë që app-et e instaluara jashtë Play Store në telefonat Android të certifikuar të jenë të regjistruara nga një zhvillues i verifikuar. Për një app personal mjafton llogaria falas **limited distribution** te Android Developer Console: kërkon vetëm email dhe lejon instalimin në deri në 50 pajisje (lexuar më 22.12.2026). Aty regjistrohen `al.traininghub.app` dhe çelësi i nënshkrimit i pikës 1.

Kur rregulli të hyjë në fuqi në Shqipëri, regjistrimi bëhet një herë dhe instalimi vazhdon si më sipër. Pa regjistrim, instalimi mbetet i mundur me "advanced flow" të Android-it ose me ADB nga kompjuteri.

## 6. Si del një version i ri

Release-i del vetë, pa hap me dorë. Ndërtimi i Android-it kërkon tani Kotlin (versioni te `ext.kotlin_version` i `android/build.gradle`) dhe Health Connect (`androidx.health.connect:connect-client` te `android/app/build.gradle`); i ndërton CI-ja, pa asgjë shtesë për t'u instaluar:

1. Rritet `version` te `package.json` (p.sh. `0.3.0` → `0.4.0`) dhe bëhet commit në `main`. "Çfarë ka të re" te përditësimi brenda app-it vjen nga `docs/whats-new/<versioni>.txt` (një rresht për gjë të re, deri në 12). Skedari shkruhet për çdo version, dhe `npm test` bie pa të: përditësimi nga GitHub-i e lexon listën vetëm prej tij.
2. Workflow-i "APK për Android" e sheh që versioni nuk ka ende Release. Nis fillimisht provën në emulator ("Prova e Android-it": v1 → ky version, seanca, njoftimi, kamera, muzika, instalimi i ri; rreth 12 minuta); kur dështon, Release-i nuk krijohet dhe raporti me pamjet e ekranit del si artifact. Pastaj kalon lint-in, testet dhe build-in, ndërton APK-në, verifikon nënshkrimin, krijon tag-un `v0.4.0` dhe publikon Release-in me APK-në (rreth 6 minuta).
   Release-i bashkëngjit edhe `TrainingHub-wear-<versioni>.apk` (app-i i orës, Wear OS; me `.sha256` si APK-ja e telefonit), të nënshkruar me të njëjtin çelës; ndërtohet nga i njëjti `assembleRelease`.
3. Hapi i fundit vendos APK-në dhe `latest.json` te Supabase, për versionet deri te 0.53.2; kur projekti është i ndalur ky hap bie dhe nisja del e kuqe, por Release-i ekziston dhe app-i nga 0.54.0 e njofton te Sot nga GitHub-i (pika 3).
4. Në telefon: lista 10-minutëshe te `docs/PROVA-NE-TELEFON.md` (kamera, muzika dhe ekrani i kyçur i vërtetë).

Një push te `main` pa version të ri nuk ndërton asgjë. Tag-u mund të krijohet edhe me dorë (te GitHub: **Releases → Draft a new release**, ose `git tag v0.4.0 && git push origin v0.4.0`); rezultati është i njëjtë.

Numri i versionit për Android llogaritet vetë: `major × 10000 + minor × 100 + patch` (0.2.0 → 200), prandaj `minor` dhe `patch` shkojnë deri në 99. Tag-u duhet të jetë i njëjtë me versionin te `package.json`, ndryshe ndërtimi ndalet.

Për një provë pa Release: te **Actions → APK për Android → Run workflow**. APK-ja del si artifact i run-it.

## 7. Ora (Galaxy Watch, nga 0.44.0)

App-i i orës (Wear OS 3 e më të reja, Galaxy Watch4 e më të reja) pasqyron seancën që ke hapur te telefoni dhe mat zemrën gjatë saj (V129–V131). Nuk është në Play Store: APK-ja `TrainingHub-wear-<versioni>.apk` del te Release-i, pranë APK-së së telefonit, dhe instalohet nga kompjuteri me ADB pa tel. Të njëjtat hapa janë edhe te **Cilësimet → Ora** në app. Telefoni dhe ora duhet të kenë të njëjtin nënshkrim (çelësi i pikës 1), përndryshe nuk lidhen.

**Instalimi, një herë:**

1. Në orë: **Cilësimet → Rreth orës → Informacioni i softuerit**, prek pesë herë **Versioni i softuerit**. Te **Opsionet e zhvilluesit** aktivizo **Korrigjimi me ADB** dhe **Korrigjimi pa tel**.
2. Orën dhe kompjuterin lidhi në të njëjtin Wi-Fi. Te **Korrigjimi pa tel** prek **Çifto pajisjen e re**; ora tregon një kod dhe adresën `IP:porta` të çiftimit.
3. Në kompjuter (me `adb` nga Android platform-tools): `adb pair <IP>:<porta e çiftimit>`, pastaj shkruaj kodin.
4. Shkarko `TrainingHub-wear-<versioni>.apk` nga [Release-t](https://github.com/keyeser33-hash/Vrull/releases). Te **Korrigjimi pa tel** merr adresën kryesore `IP:porta` dhe: `adb connect <IP>:<porta>`, pastaj `adb install TrainingHub-wear-<versioni>.apk`.
5. Hap Vrull në orë dhe jep lejen e sensorëve. Në telefon, te **Cilësimet → Ora**, shtyp **Provo në orë**: ora dridhet një herë.

**Përditësimi:** përditësimi brenda app-it (pika 3) nuk e arrin orën. Kur telefoni thotë "Ora ka X, telefoni Y: instalo versionin e ri në orë", shkarko APK-në e re të orës dhe përsërit vetëm `adb connect` (porta ndryshon me çdo ndezje të Korrigjimit pa tel) dhe `adb install -r`.
