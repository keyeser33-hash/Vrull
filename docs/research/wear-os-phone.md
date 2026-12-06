# Ura telefon ↔ orë: varësia dhe API-t e pjesës së telefonit (7a)

Pjesa 7a e Valës 7 (V129–V132; SPEC §0.3o). Data: 06.12.2026. Këtu nuk ka Android SDK: Kotlin-i nuk kompilohet, kodi u shkrua nga dokumentacioni dhe build-i i parë është ai i CI-së. Shenjat: **Fakt** e thotë burimi; **Zgjedhje** është vendimi ynë; **Pa verifikuar** është mbështetur te njohuria e API-së dhe kërkon sy te build-i.

## 1. Varësia

| Varësia | Versioni | Burimi dhe licenca | Pse |
|---|---|---|---|
| `com.google.android.gms:play-services-wearable` | 20.0.1 | Google Play Services, i pranuar nën Kushtet e Shërbimit të Android SDK / Play Services (jo Apache; si ML Kit që e përdorim tashmë) [B1] | **Fakt:** tabela e lëshimeve të Google-it e liston 20.0.1 (28.04.2026) si të fundit të qëndrueshëm [B1]. Pa alternativë të hapur: Wearable Data Layer është vetëm këtu. |

- **Zgjedhje:** pa `kotlinx-coroutines-play-services`. `Task` përdoret me `addOnSuccessListener`/`addOnFailureListener`, ndaj nuk hyn asnjë varësi tjetër (coroutines-android është tashmë atje nga Health Connect).
- **Fakt:** Wearable Data Layer lidh app-in e telefonit me atë të orës vetëm kur kanë të njëjtin `applicationId` dhe të njëjtin nënshkrim [B2, V129].
- **Zgjedhje:** `compileSdk`/`minSdk` mbeten. Çdo thirrje te Play Services ruhet pas `GoogleApiAvailability.isGooglePlayServicesAvailable`; pa të, `status` kthen "unsupported".

## 2. API-t që përdor kodi

| Çfarë | API | Burimi |
|---|---|---|
| DataItem `/vrull/session` | `PutDataMapRequest.create("/vrull/session")`, `dataMap.putString("json", …)`, `asPutDataRequest().setUrgent()`, `Wearable.getDataClient(ctx).putDataItem(request)` | **Fakt** [B2]: shtegu fillon me `/`; pa `setUrgent()` sistemi mund ta vonojë deri në 30 min, ndaj seanca e dërgon urgjent. |
| Fshirja kur seanca mbyllet | `Wearable.getDataClient(ctx).deleteDataItems(uri)`, `uri` = `wear://` + shtegu | **Pa verifikuar** (faqja [B2] shfaq vetëm `TYPE_DELETED` te dëgjuesi): `DataClient.deleteDataItems(Uri)` kthen `Task<Integer>`; një URI pa host fshin për të gjitha nyjet. |
| Aftësia e orës | `Wearable.getCapabilityClient(ctx).getCapability("vrull_watch", CapabilityClient.FILTER_REACHABLE)` → `CapabilityInfo.nodes` | **Fakt** [B3]: aftësitë e orës deklarohen te `android_wear_capabilities` (`res/values/wear.xml`). |
| Aftësia e telefonit | `res/values/wear.xml`: `<string-array name="android_wear_capabilities"><item>vrull_phone</item></string-array>` | **Fakt** [B3]. |
| Ora e lidhur pa app | `Wearable.getNodeClient(ctx).connectedNodes` | **Fakt** [B3]: `no_app` = nyje të lidhura por asnjë me `vrull_watch`; `no_watch` = asnjë nyje. |
| "Provo në orë" | `Wearable.getMessageClient(ctx).sendMessage(nodeId, "/vrull/ping", ByteArray(0))` | **Fakt** [B4]. |
| Mesazhet nga ora | `WearableListenerService.onMessageReceived(MessageEvent)` (`event.path`, `event.data`) | **Fakt** [B4]. |
| Shërbimi te manifesti | `<intent-filter><action android:name="com.google.android.gms.wearable.MESSAGE_RECEIVED"/><data android:scheme="wear" android:host="*" android:pathPrefix="/vrull"/></intent-filter>` | **Fakt** [B4]: pa filtër me shteg, shërbimi zgjohet për çdo mesazh të çdo app-i. |
| Pushimi që s'kalon në orë | `NotificationCompat.WearableExtender().setBridgeTag("rest")` te "Pushimi mbaroi" (4201) | **Fakt** [B5]: ora e ndal me `BridgingManager` për etiketën `rest` (7b). |

## 3. Zgjedhje të tjera

- **Capacitor refleksioni:** Capacitor lexon me refleksion edhe metodat private të klasës së plugin-it (MESIMET). `WatchPlugin` nuk ka tipe të Play Services në nënshkrime; ato jetojnë te `WatchBridge`, që thirret vetëm pas kontrollit të Play Services.
- **Pa bllokim të thread-it kryesor:** çdo thirrje te Play Services është `Task` asinkron; `PluginCall` zgjidhet ose refuzohet nga callback-u.
- **Mostrat e zemrës:** SharedPreferences `vrull_hr`, një çelës për seancë (JSON `[[ms, bpm], …]`), kufi 3 000 mostra (të vjetrat hidhen); çelësat e seancave të tjera pastrohen kur nis një seancë e re. Versioni i orës: SharedPreferences `vrull_watch`.
- **Rreziku:** `deleteDataItems` pa host dhe forma e DataItem-it kur seanca fshihet (ora duhet ta trajtojë si "pa seancë") nuk u provuan në pajisje; prova me orën e vërtetë është te lista e Andit.

## Burimet

- [B1] https://developers.google.com/android/guides/releases (tabela e versioneve të Play Services; leximi 06.12.2026)
- [B2] https://developer.android.com/training/wearables/data/data-items
- [B3] https://developer.android.com/training/wearables/data/messages (aftësitë dhe nyjet) dhe https://developer.android.com/training/wearables/apps/standalone-apps
- [B4] https://developer.android.com/training/wearables/data/messages
- [B5] https://developer.android.com/reference/androidx/core/app/NotificationCompat.WearableExtender#setBridgeTag(java.lang.String)
