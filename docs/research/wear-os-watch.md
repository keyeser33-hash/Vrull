# App-i në orë (Wear OS): varësitë, API-t dhe zgjedhjet

Pjesa 7b e Valës 7 (V129–V131; SPEC §0.3o). Data: 06.12.2026. Burimet u lexuan po atë ditë (faqet e Google-it, kopje të ruajtura nga mjeti i leximit); lidhjet janë në fund. Këtu nuk ka Android SDK: moduli `android/wear` u shkrua nga dokumentacioni dhe nuk u kompilua. Vetëm `WatchState.kt` (logjika pa Android) u kompilua dhe u provua këtu me `kotlinc` 2.4.21 dhe JUnit; ndërtimi i parë i pjesës tjetër është ai i CI-së.

Shenjat: **Fakt** e thotë burimi; **Zgjedhje** është vendimi ynë; **Pasiguri** është ajo që nuk u verifikua.

## 1. Varësitë

| Varësia | Versioni | Burimi, licenca | Shënim |
|---|---|---|---|
| `com.google.android.gms:play-services-wearable` | 20.0.1 | [W1]; Android SDK License (Play services) | Fakt: 20.0.1 (28.04.2026) është i fundit në faqen e versioneve, me një ndreqje cenueshmërie për targetSdk 37+. |
| `androidx.wear:wear` | 1.4.0 | [W2]; Apache 2.0 | Fakt: stabli i fundit (25.02.2026). Jep `BoxInsetLayout`. |
| `androidx.wear:wear-ongoing` | 1.1.1 | [W2], [W3]; Apache 2.0 | Fakt: stabli; `OngoingActivity`, `Status`. |
| `androidx.wear:wear-phone-interactions` | 1.1.1 | [W2]; Apache 2.0 | Shtesë mbi listën e brief-it. **Pasiguri e vogël:** `BridgingManager` dhe `BridgingConfig` janë te paketa `androidx.wear.phone.interactions.notifications` [W4], që faqja e versioneve e lidh me këtë artifact (nuk e thotë shprehimisht). |
| `androidx.health:health-services-client` | 1.1.0 | [W5], [W6]; Apache 2.0 | Fakt: udhëzuesit zyrtarë e shkruajnë `1.1.0` te `dependencies`. **Pasiguri:** faqja e versioneve të health-services nuk u lexua dot (e shkurtuar), ndaj stabiliteti i 1.1.0 u mor nga udhëzuesit. |
| `androidx.core:core-ktx` | 1.17.0 (`androidxCoreVersion` te `variables.gradle`) | Apache 2.0 | Zgjedhje: versioni që ka tashmë app-i; jep `ServiceCompat`, `NotificationCompat`. |
| `androidx.concurrent:concurrent-futures-ktx` | 1.3.0 | [W7]; Apache 2.0 | Fakt: stabli i fundit (16.07.2025); 1.4.0 është beta. Jep `ListenableFuture.await()` për Health Services. |
| `kotlinx-coroutines-android`, `-play-services` | 1.11.0 | [W8], si te docs/research/health-connect.md; Apache 2.0 | `-play-services` jep `Task.await()` për Data Layer. Ekziston te Maven Central (kontrolluar me `curl`). |
| `junit:junit` | 4.13.2 (`junitVersion`) | EPL 1.0 | Vetëm prova. |
| `org.json:json` | 20260814 | Maven Central, JSON License | Vetëm prova: `org.json` i Android-it është cung te provat JVM. U verifikua që ekziston dhe që provat kalojnë me të (kopja lokale e provës). |

Kotlin, AGP, Gradle: si te health-connect.md (Kotlin 2.4.21 nga `rootProject.ext.kotlin_version`, `jvmToolchain(21)`).

## 2. API-t dhe zgjedhjet

**Data Layer** [W9]
- **Fakt.** `WearableListenerService` lidhet nga sistemi sipas nevojës, për punë në sfond; `DataClient.OnDataChangedListener` vetëm kur app-i është i hapur. Callback-et e shërbimit dhe `intent-filter` me `scheme="wear"`, `host="*"`, `path`/`pathPrefix` (faqja e thotë si njohuri e përgjithshme, jo nga teksti i saj: **pasiguri** e vogël).
- **Zgjedhje.** Shërbimi dëgjon `DATA_CHANGED` për `/vrull/session` dhe `MESSAGE_RECEIVED` për `/vrull/ping`. Mesazhet drejt telefonit shkojnë te nyjet e aftësisë `vrull_phone` (`CapabilityClient.getCapability(..., FILTER_REACHABLE)`), me `MessageClient.sendMessage`. Gjendja rilexohet me `DataClient.getDataItems(Uri)` kur hapet app-i, sepse e vërteta është DataItem-i, jo një kopje te ora.
- **Zgjedhje.** `res/values/wear.xml` deklaron `android_wear_capabilities` = `vrull_watch`.

**Aktiviteti i vazhdueshëm** [W3]
- **Fakt.** Njoftim `setOngoing(true)` me kategori (`CATEGORY_WORKOUT`), `OngoingActivity.Builder(context, id, builder)` me `setStaticIcon`, `setTouchIntent`, `setStatus(Status.Builder().addTemplate(..).addPart(..))`, pastaj `apply(context)` para `startForeground`; `update(context, status)` më vonë. Pa ikonë statike ose touch intent hidhet `IllegalArgumentException` (i vendosur te kodi).

**Health Services** [W5], [W6]
- **Fakt.** `ExerciseClient` kërkon shërbim në plan të parë; një stërvitje e hapur nga app tjetër raportohet si `ExerciseTrackedStatus.OTHER_APP_IN_PROGRESS` nga `getCurrentExerciseInfoAsync()`, dhe nisja do ta ndalte. Vetëm një `ExerciseUpdateCallback` në çdo kohë. `MeasureClient` është për "periudha të shkurtra, me ndërfaqe të hapur", jo për stërvitje.
- **Zgjedhje (V131).** Para nisjes: `OTHER_APP_IN_PROGRESS` → asgjë nuk niset, matja kalon te `MeasureClient` dhe vetëm kur aktiviteti është i dukshëm (regjistrohet te `onResume`, hiqet te `onPause`); `OWNED_EXERCISE_IN_PROGRESS` → rilidhet callback-u; përndryshe nis `STRENGTH_TRAINING` (ose `WORKOUT` kur pajisja s'e mbështet, sipas `getCapabilitiesAsync`) me `dataTypes = setOf(HEART_RATE_BPM)`, pa GPS.
- **Zgjedhje.** Koha e mostrës është ora e marrjes (`System.currentTimeMillis()`), jo ora e matjes nga `DataPoint`: dokumentacioni nuk tregon sigurt metodën e kohës së një mostre (`getTimeInstant` ose `getEndInstant`), dhe mostrat vijnë brenda sekondës.
- **Pasiguri.** Emrat e metodave të `ExerciseUpdateCallback` (`onRegistered`, `onRegistrationFailed`) dhe parametrat me vlera parazgjedhje të `ExerciseConfig` janë nga kujtesa e API-së së 1.0/1.1, jo nga faqet e lexuara.
- **Fakt.** Tipi `health` i shërbimit në plan të parë kërkon që leja e sensorëve të jetë dhënë para `startForeground` (Android 14+); `FOREGROUND_SERVICE_HEALTH` te manifesti. **Zgjedhje:** `SessionService.sync` nuk e nis shërbimin pa lejen; leja kërkohet te aktiviteti herën e parë (`BODY_SENSORS` deri në API 35, `android.permission.health.READ_HEART_RATE` nga API 36, sipas brief-it).

**Dridhja në fund të pushimit**
- **Zgjedhje.** `Handler.postDelayed` te shërbimi në plan të parë, me `PARTIAL_WAKE_LOCK` me afat (pushimi + 3 s), që procesori të mos flejë para kohe kur ekrani fiket. Nuk përdoret `AlarmManager`: alarmet e sakta kërkojnë `SCHEDULE_EXACT_ALARM`/`USE_EXACT_ALARM`, që nuk i japim një app stërvitjeje. Dridhja: `Vibrator.vibrate(VibrationEffect, AudioAttributes)` me `USAGE_NOTIFICATION`, që Android 13+ ta lejojë nga plani i parë (pasiguri: sjellja e saktë e Wear OS nuk u lexua; provohet me orën).
- **Pasiguri e madhe.** Nisja e shërbimit në plan të parë nga `WearableListenerService` kur app-i është në sfond mund të refuzohet nga kufizimet e Android 12+. Rruga e sigurt është kur hapet app-i; një seancë që nis nga telefoni me orën të fjetur mund të mos e nisë shërbimin deri sa përdoruesi ta hapë (ose ta prekë aktivitetin e vazhdueshëm). Kjo vendos nëse ora dridh në fund të pushimit pa e hapur; provohet me orën e vërtetë.

**Njoftimet e urës** [W4]
- **Fakt.** `BridgingManager.fromContext(context).setConfig(BridgingConfig.Builder(context, isBridgingEnabled).addExcludedTags(..).build())`; etiketat e jashtme janë përjashtime nga rregulli i përgjithshëm (në shembullin e Google-it: `false` + etiketa = vetëm ato kalojnë). Etiketa vihet te njoftimi me `WearableExtender().setBridgeTag("rest")`.
- **Zgjedhje.** `true` + përjashtim `rest`: gjithçka tjetër kalon, vetëm "Pushimi mbaroi" jo. **Vetëm kur ora ka lejen e sensorëve** (që shërbimi mund të niset); pa të, konfigurimi kthehet te "kalon gjithçka", që të mos humbasë çdo paralajmërim. Telefoni duhet t'i vërë njoftimit "Pushimi mbaroi" `setBridgeTag("rest")` (pjesa 7a).

**Kurora** [W10]
- **Fakt (nga Compose).** `-AXIS_SCROLL` jep vlerë pozitive për rrotullim në drejtim të akrepave (shembulli i Google-it ka `verticalScrollPixels = -event.getAxisValue(AXIS_SCROLL)` për shkarkim poshtë). **Zgjedhje:** `OnGenericMotionListener` me `ACTION_SCROLL` dhe `SOURCE_ROTARY_ENCODER`; një "kërcitje" = ±1 në `-AXIS_SCROLL` mbledhur; drejtimi i akrepave rrit numrin. **Pasiguri:** madhësia e vlerës për kërcitje; provohet me orën.

## 3. Çfarë mund të dështojë në ndërtimin e parë

Pa Android SDK këtu: emrat e klasave dhe parametrat e Health Services (më sipër), `BridgingConfig.Builder(context, true)`, `addExcludedTag`, `Status.TextPart`, atributet e `autoSizeTextType` te `TextView`, dhe lidhja e `R` te namespace-i `al.traininghub.app.wear`.

## Burimet

- [W1] Google Play services, versionet: https://developers.google.com/android/guides/releases
- [W2] AndroidX, Wear: https://developer.android.com/jetpack/androidx/releases/wear
- [W3] Ongoing Activity: https://developer.android.com/training/wearables/ongoing-activity
- [W4] Njoftimet e urës (bridging): https://developer.android.com/training/wearables/notifications/bridger
- [W5] Health Services, stërvitja (ExerciseClient): https://developer.android.com/health-and-fitness/guides/health-services/active-data
- [W6] Health Services, MeasureClient: https://developer.android.com/health-and-fitness/guides/health-services/active-data/measure-client
- [W7] AndroidX, Concurrent: https://developer.android.com/jetpack/androidx/releases/concurrent
- [W8] kotlinx.coroutines: https://github.com/Kotlin/kotlinx.coroutines
- [W9] Data Layer: https://developer.android.com/training/wearables/data/data-layer
- [W10] Hyrja rrotulluese: https://developer.android.com/training/wearables/user-input/rotary-input
