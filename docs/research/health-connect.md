# Health Connect: varësitë, klasat dhe lejet e plugin-it

Pjesa 6a e Valës 6 (V125, V126; SPEC §0.3n). Data: 06.12.2026. Burimet u lexuan po atë ditë; lidhjet janë te "Burimet" në fund. Këtu nuk ka Android SDK: plugin-i (`HealthConnectPlugin.kt`, `HealthConnectAccess.kt`) u shkrua nga dokumentacioni dhe nga skedari i API-së së bibliotekës, dhe build-i i parë është ai i CI-së.

Shenjat: **Fakt** e thotë burimi i cituar; **Zgjedhje** është vendimi ynë nga faktet.

## 1. Varësitë

| Varësia | Versioni | Burimi dhe licenca | Pse ky version |
|---|---|---|---|
| `androidx.health.connect:connect-client` | 1.1.0 | Google (AndroidX), Apache 2.0 [B1, B3] | I fundit i qëndrueshëm (08.10.2025). 1.2.0 është ende alpha (1.2.0-alpha06, 26.08.2026) [B1]. |
| `org.jetbrains.kotlin:kotlin-gradle-plugin` (`org.jetbrains.kotlin.android`) | 2.4.21 | JetBrains, Apache 2.0 [B4] | Tabela zyrtare: 2.4.20–2.4.21 me Gradle 7.6.3–9.7.0 dhe AGP 8.5.2–9.3.1. Projekti ka Gradle 8.14.3 dhe AGP 8.13.0, mes kufijve. 2.5.0 (më i riu) kërkon Gradle 8.14 si minimum, pikërisht në kufi; 2.2.x (që përdorte plugin-i filesystem i Capacitor-it) e mbulon AGP-në vetëm deri te 8.11.1 [B4]. |
| `org.jetbrains.kotlinx:kotlinx-coroutines-android` | 1.11.0 | JetBrains, Apache 2.0 [B5] | Versioni i README-së zyrtare; i ndërtuar me Kotlin 2.2.20, që Kotlin 2.4 e lexon [B5]. connect-client e ka vetëm si `implementation`, ndaj plugin-i e deklaron vetë. |

- **Fakt.** connect-client 1.1.0 kërkon `compileSdk = 36` dhe AGP 8.9.1 ose më të ri [B2]. Projekti ka 36 dhe 8.13.0.
- **Fakt.** SDK-ja e Health Connect punon nga Android 8 (API 26); app-i Health Connect vetëm nga Android 9 (API 28) [B2]. `build.gradle` i bibliotekës te `androidx-main` ka `minSdk 26` [B3].
- **Zgjedhje.** `minSdk` i Vrullit mbetet 24: manifesti ka `<uses-sdk tools:overrideLibrary="androidx.health.connect.client" />` (paketa = `namespace` i bibliotekës [B3]). Nën API 26 plugin-i nuk e krijon kurrë `HealthConnectAccess` dhe kthen "unsupported".
- **Fakt.** Plugin-et `@capacitor/filesystem` dhe `@capacitor/local-notifications` e aplikojnë tashmë Kotlin-in me buildscript-in e tyre (2.2.20 dhe 2.0.21), por lexojnë `rootProject.ext.kotlin_version` kur ekziston (node_modules, `android/build.gradle` i secilit), dhe filesystem përdor `kotlin { jvmToolchain(21) }`.
- **Zgjedhje.** `android/build.gradle` vendos `ext.kotlin_version = '2.4.21'` dhe classpath-in e KGP-së, që app-i dhe të dy plugin-et të përdorin një version. App-i përdor `kotlin { jvmToolchain(21) }`, si filesystem, që Kotlin dhe Java (21 te `capacitor.build.gradle`) të kenë të njëjtin objektiv; KGP e ndal build-in kur ndryshojnë (Gradle 8+) [B6].
- **Zgjedhje (masë paraprake).** `packaging.resources.excludes` heq `META-INF/versions/9/OSGI-INF/MANIFEST.MF`, që jar-e multi-release mund ta kenë dyfish. Nuk u pa në build (pa SDK këtu).

## 2. API-ja që përdor plugin-i

Nënshkrimet u krahasuan me skedarin e API-së së lëshuar `api/1.1.0-beta01.txt` te `androidx-main` [B3]; 1.1.0 nuk ka ndryshime pas rc03 [B1].

- `HealthConnectClient.getSdkStatus(context)` → `SDK_UNAVAILABLE` (1), `SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED` (2), `SDK_AVAILABLE` (3). **Fakt nga kodi burim** [B3]: në Android 9–13, paketa që mungon jep 2 (jo 1); nën API 28 jep 1; në Android 14+ 1 vetëm në profil pune ose pa shërbimin. **Zgjedhje:** 2 me paketën `com.google.android.apps.healthdata` të instaluar = "update_required", pa të = "not_installed" (e dukshme me `<queries><package …/></queries>` [B2]).
- `HealthConnectClient.getOrCreate(context)`, `permissionController.getGrantedPermissions()`, `PermissionController.createRequestPermissionResultContract()` (`ActivityResultContract<Set<String>, Set<String>>`) [B3]. Kontrata regjistrohet te `load()` me `bridge.registerForActivityResult` (Capacitor 8, `Bridge.java`), para se aktiviteti të nisë.
- Lejet: `HealthPermission.getReadPermission(StepsRecord::class)`, `…(SleepSessionRecord::class)`, `…(RestingHeartRateRecord::class)`, `getWritePermission(ExerciseSessionRecord::class)`; në manifest `android.permission.health.READ_STEPS`, `READ_SLEEP`, `READ_RESTING_HEART_RATE`, `WRITE_EXERCISE` [B2].
- Hapat: `aggregate(AggregateRequest(metrics = setOf(StepsRecord.COUNT_TOTAL), timeRangeFilter = TimeRangeFilter.between(start, end)))[StepsRecord.COUNT_TOTAL]` (Long) [B3].
- Gjumi dhe zemra: `readRecords(ReadRecordsRequest(recordType, timeRangeFilter, pageToken = …))`, faqe pas faqeje deri sa `pageToken` mbetet bosh; `SleepSessionRecord.startTime/endTime`, `RestingHeartRateRecord.time/beatsPerMinute` [B3]. Kohët shkojnë te JS-i si `yyyy-MM-ddTHH:mm:ss.SSSZ` në UTC, si `toISOString()`, që krahasimet e teksteve të JS-it (pjesa 6b) të mos varen nga milisekondat.
- Stërvitjet: `ExerciseSessionRecord(startTime, startZoneOffset, endTime, endZoneOffset, metadata, exerciseType, title)` me `Metadata.manualEntry(clientRecordId, clientRecordVersion)` [B3]. **Fakt:** një `clientRecordId` ka një rresht të vetëm; një shkrim i ri me të njëjtën id e zëvendëson ose injorohet sipas `clientRecordVersion`, dhe versioni më i lartë fiton (kodi burim i `Metadata`) [B3]. **Zgjedhje:** id = id-ja e seancës ose e kardios, versioni = ora e shkrimit në ms, që një ndryshim i kardios ta përditësojë rreshtin.
- Llojet (`ExerciseSessionRecord.EXERCISE_TYPE_*`, 1.1.0): forca `STRENGTH_TRAINING`, ecja `WALKING`, vrapimi `RUNNING`, biçikleta `BIKING`, eliptiku `ELLIPTICAL`, kanotazhi `ROWING_MACHINE`, noti `SWIMMING_POOL`, shkallët `STAIR_CLIMBING`, ecja në mal `HIKING`, tjetër `OTHER_WORKOUT`. **Fakt:** 1.1.0 nuk ka lloj për litarin [B3]; **Zgjedhje:** litari shkon si `OTHER_WORKOUT` me titullin "Litar".
- Cilësimet: Android 14+ `android.health.connect.action.MANAGE_HEALTH_PERMISSIONS` me `Intent.EXTRA_PACKAGE_NAME` (lejet e Vrullit; vlera si tekst, pa varësi nga API 34), pastaj `HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS`, pastaj `getHealthConnectManageDataIntent(context)` [B3]. Vlera e veprimit të Android 14 nuk u lexua dot te faqja e referencës (shumë e gjatë për WebFetch): **pasiguri**, me dy rrugët e tjera si rezervë.
- Play: `market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding` me `setPackage("com.android.vending")`, `overlay` dhe `callerId`, si në udhëzuesit e vjetër të Google-it; pa Play, faqja web e Play-t. Kjo formë nuk u gjet te faqet e sotme (**pasiguri**), ndaj ka rrugën e dytë.

## 3. Arsyeja e lejeve (privatësia)

- **Fakt.** Manifesti duhet të ketë një aktivitet për `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` (deri në Android 13) dhe, nga Android 14, një `activity-alias` me `android.intent.action.VIEW_PERMISSION_USAGE`, kategorinë `android.intent.category.HEALTH_PERMISSIONS` dhe `android:permission="android.permission.START_VIEW_PERMISSION_USAGE"` [B2].
- **Zgjedhje (vendim i brief-it).** Të dy janë `activity-alias` te `MainActivity`; `HealthConnectPlugin.handleOnNewIntent` i jep JS-it ngjarjen "rationale" (`notifyListeners(..., retainUntilConsumed = true)`, që arrin edhe kur app-i niset prej saj), dhe `useHealthRationale` (`lib/health-rationale.ts`, te porta) hap `/cilesimet/privatesia`.
- **Rrezik.** `MainActivity` është `singleTask`. Kur lidhja e privatësisë hapet nga dialogu i lejeve që Vrull nisi në detyrën e vet, Android ka gjasa ta mbyllë dialogun (rezultati: asnjë leje e re) dhe të tregojë Privatësinë; përdoruesi shtyp sërish "Lidhe". Provohet në telefon (V128).

## 4. Klasat dhe Android 7

- **Fakt.** Capacitor i gjen metodat e plugin-it me `getMethods()` dhe `getDeclaredMethods()` (edhe ato private, për `@ActivityCallback`) te çdo Android (`PluginHandle.java`, `Plugin.java`).
- **Zgjedhje.** `HealthConnectPlugin` nuk ka asnjë metodë, as private, me tipe të Health Connect ose `java.time` (që mungon nën API 26); gjithë puna me bibliotekën është te `HealthConnectAccess`, që krijohet vetëm nga API 26.
- **Fakt.** Në build-in debug, Capacitor e shkruan çdo `call.reject` si `console.error` (`native-bridge.js`, `createLogFromNative`). **Zgjedhje:** `status`, `permissions` dhe `requestPermissions` nuk refuzojnë kurrë kur Health Connect mungon (kthejnë statusin ose lejet false), që prova e Android-it ("asnjë gabim JavaScript") të mos bjerë te emulatori; JS-i shkruan vetëm kur leja e shkrimit është dhënë.

## Burimet

- [B1] Health Connect, AndroidX releases: https://developer.android.com/jetpack/androidx/releases/health-connect
- [B2] Get started with Health Connect: https://developer.android.com/health-and-fitness/guides/health-connect/develop/get-started dhe https://developer.android.com/health-and-fitness/guides/health-connect/get-started
- [B3] AndroidX, `health/connect/connect-client` (`build.gradle`, `api/1.1.0-beta01.txt`, `HealthConnectClient.kt`, `records/metadata/Metadata.kt`): https://github.com/androidx/androidx/tree/androidx-main/health/connect/connect-client ; mostra zyrtare: https://github.com/android/health-samples
- [B4] Kotlin, Configure a Gradle project (tabela e përputhshmërisë): https://kotlinlang.org/docs/gradle-configure-project.html ; versionet te Maven Central (`kotlin-gradle-plugin`)
- [B5] kotlinx.coroutines README dhe `gradle.properties`: https://github.com/Kotlin/kotlinx.coroutines
- [B6] Kotlin, Compiler options in the Kotlin Gradle plugin: https://kotlinlang.org/docs/gradle-compiler-options.html
