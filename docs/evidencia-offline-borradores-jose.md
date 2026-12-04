# Evidencia de borradores locales y captura offline · José Jimenez (AQU-315–352)

Este documento consolida la auditoría sobre `origin/main` y la rama
`jose/aqu-315-352-borradores-offline` (`eb93c67`), las correcciones aplicadas,
la verificación **nativa Android con APK real y ADB** en emulador Android 17
(API 37, `x86_64`), la matriz de aceptación separando ejecución nativa vs
Playwright/web y los pasos reproducibles del bloque de borradores locales,
fotografías, SQLite, modo avión, reconexión y cierre de evidencia offline
(**AQU-315**, **AQU-316**, **AQU-325**, **AQU-326**, **AQU-327**, **AQU-328**,
**AQU-337**, **AQU-349**, **AQU-350**, **AQU-351** y **AQU-352**), con
referencia explícita a [AQU-288](https://linear.app/aquabloom/issue/AQU-288).

Quedan fuera de este alcance las tareas de sesión (`AQU-313`, `AQU-314`), el
bloque científico (`AQU-338–340`) y las tareas asignadas a otros integrantes
(`AQU-322`, `AQU-323`).

> **Alcance de los datos:** Todas las cuentas (`franco@example.test`,
> `session-expiry-qa@example.test`, `qa-account-a`, `qa-account-b`,
> `jose-offline-qa@example.test`, `cuenta-a-qa@example.test`,
> `cuenta-b-qa@example.test`), coordenadas (`-39.64, -72.33`), fotografías de
> cámara virtual y respuestas de catálogo (`Panguipulli (prueba QA)`) usadas en
> estas comprobaciones son **datos sintéticos de prueba**. No representan
> mediciones ambientales reales ni certifican cámara/GPS en hardware físico ni
> autenticación contra producción.

## Distinción entre ejecución nativa Android y pruebas Playwright/web

| Capa de verificación           | Motor / persistencia real ejercida                                                                                                                                                                                                                                           | Qué certifica                                                                                                                                                                                                                | Qué NO certifica                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Android nativo (APK + ADB)** | APK `com.aquabloom.mobile.qa` compilado desde `eb93c67`, `expo-sqlite` en disco, `expo-file-system`, `expo-image-picker`, `expo-location`, `expo-secure-store`, `@react-native-community/netinfo`, modo avión real (`airplane_mode_on=1`), `am force-stop`, `adb install -r` | Instalación, arranque en frío, guardado offline, reinicio, recuperación, edición, eliminación selectiva en SQLite y disco, reconexión, cambio de cuenta, actualización `v1 -> v2` y foto faltante/reemplazo conservando UUID | Cámara/GPS físicos, red celular real, backend/Supabase desplegado, ejecución iOS |
| **SQLite real en Node**        | `node:sqlite` + archivos temporales en disco (`scripts/observation-store.test.mjs`, `scripts/offline.test.mjs`)                                                                                                                                                              | Migración transaccional `v1 -> v2`, rollback, aislamiento multi-cuenta/API/lago, limpieza de directorios                                                                                                                     | Integración con módulos nativos Android ni UI React Native                       |
| **Jest (RNTL / unitarias)**    | Componentes React Native y servicios con dobles (`src/features/observations/__tests__/`)                                                                                                                                                                                     | Lógica de formulario, validación, copia asíncrona de fotos, bloqueo de rutas cross-scope/traversal y reconexión en UI                                                                                                        | Binario APK, permisos del SO ni almacenamiento nativo real                       |
| **Playwright E2E (Chromium)**  | Navegador web con `observationStore.web.ts` (almacenamiento en memoria por sesión) y Gateway simulado (`e2e/observations.spec.ts`)                                                                                                                                           | Flujos de interfaz web, estados de edición/reconexión/aislamiento en sesión y accesibilidad web                                                                                                                              | Persistencia SQLite en disco, reinicio de proceso Android ni cámara/GPS nativos  |

## Matriz por tarea (Android nativo vs automatizado web/Node)

| Tarea                                                 | Criterio de aceptación                                                                    | Ejecución nativa Android (`eb93c67`, API 37 `x86_64`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Pruebas automatizadas (Jest / `node:sqlite` / Playwright web)                                                                                                                                      | Evidencia histórica relacionada                                                                                                                                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [AQU-315](https://linear.app/aquabloom/issue/AQU-315) | Guardar dos veces actualiza un borrador y conserva el UUID                                | **Aprobado** en APK release `v1` (`5d2e5150…`): guardado offline (`QA315-V1-INICIAL`) + segundo guardado (`QA315-V1-ACTUALIZADO`) → 1 solo borrador listado; UUID único `d6e5ced9-e837-498f-bf09-6bcb47c91bc0` verificado en SQLite (`01`, `02`)                                                                                                                                                                                                                                                                                                                                                                                                                                   | `draftStore.ts` (`ON CONFLICT`), `ObservationScreen.test.tsx`, `scripts/observation-store.test.mjs`, `e2e/observations.spec.ts` (web)                                                              | PR #5 (`native-seed.json`, 6/6)                                                                                                                                                                                                                                          |
| [AQU-316](https://linear.app/aquabloom/issue/AQU-316) | Al reabrir se recuperan los borradores de la cuenta y lago correctos                      | **Aprobado** en APK release `v1`: tras `am force-stop` y reapertura en modo avión, recupera cuenta `franco@example.test`, lago `Panguipulli (prueba QA)` y borrador `QA315-V1-ACTUALIZADO` (`03`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `scripts/observation-store.test.mjs`, `ObservationScreen.test.tsx`, `e2e/observations.spec.ts` (web)                                                                                               | PR #5 (`native-restart-offline.json`, 8/8; `native-apk-upgrade.json`, 8/8)                                                                                                                                                                                               |
| [AQU-325](https://linear.app/aquabloom/issue/AQU-325) | Tras reiniciar en modo avión se recuperan campos, foto, ubicación y estado pendiente      | **Aprobado** en APK release `v1`: modo avión activo (`airplane_mode_on=1`), GPS `-39.64, -72.33` y cámara virtual guardados; tras `am force-stop`, reaparecen nota, foto, coordenadas y `Guardado local · Pendiente de envío` (`01`, `03`)                                                                                                                                                                                                                                                                                                                                                                                                                                         | `nativePhotoStorage.ts` (`await source.copy`), `nativePhotoStorage.test.ts`, `scripts/observation-store.test.mjs`                                                                                  | PR #5 (`native-seed.json`, `native-restart-offline.json`) y [AQU-288](https://linear.app/aquabloom/issue/AQU-288)                                                                                                                                                        |
| [AQU-326](https://linear.app/aquabloom/issue/AQU-326) | Conservar campos y permitir reemplazar la foto sin cambiar el UUID                        | **Aprobado** en APK `v3-inspect` (`90a5e337…` sobre datos preservados `v1 -> v2`): foto administrada borrada vía `run-as`, alerta roja visible, `Finalizar observación` deshabilitado, campos/GPS conservados; tras reemplazo con cámara virtual y guardado, SQLite conserva exactamente UUID `d6e5ced9-e837-498f-bf09-6bcb47c91bc0` y nueva foto (`28 011 B`, SHA-256 `a13259b0…`) (`10`, `11`)                                                                                                                                                                                                                                                                                   | `ObservationScreen.test.tsx`, `scripts/observation-store.test.mjs`                                                                                                                                 | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`)                                                                                                                                                                                                         |
| [AQU-327](https://linear.app/aquabloom/issue/AQU-327) | La segunda cuenta no accede a los archivos de la primera y la primera recupera pendientes | **Aprobado** en APK release `v1`: al cambiar de `franco@example.test` (`33333333…`) a `session-expiry-qa@example.test` (`44444444…`) se muestran `0` borradores; cuenta B guarda su propio borrador (`QA327-CUENTA-B`, UUID `b75524d2-c17b-4864-b59d-a17411448e45`); al volver, cuenta A recupera solo su borrador (`06`, `07`)                                                                                                                                                                                                                                                                                                                                                    | `nativePhotoStorage.ts`, `nativePhotoStorage.test.ts`, `ObservationScreen.test.tsx`, `e2e/observations.spec.ts` (web)                                                                              | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`)                                                                                                                                                                                                         |
| [AQU-328](https://linear.app/aquabloom/issue/AQU-328) | Editar conserva el UUID y eliminar retira solo el borrador elegido y su foto              | **Aprobado** en APK release `v1` + auditoría de disco: segundo borrador (`QA328-DESCARTABLE`) editado a `QA328-EDITADO` con reemplazo de foto; `Conservar borrador` cancela sin perderlo; `Confirmar eliminación` retira solo `QA328-EDITADO` y deja `0` archivos huérfanos en `observation-photos-v1/` (`04`)                                                                                                                                                                                                                                                                                                                                                                     | `scripts/observation-store.test.mjs`, `ObservationScreen.test.tsx`, `e2e/observations.spec.ts` (web)                                                                                               | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`) y [AQU-288](https://linear.app/aquabloom/issue/AQU-288)                                                                                                                                                 |
| [AQU-337](https://linear.app/aquabloom/issue/AQU-337) | La reconexión durante la edición conserva campos, fotos, UUID y estado local              | **Aprobado** en APK release `v1`: edición sin guardar (`QA337-EDICION-RECONEXION`) en modo avión → desactivar modo avión (`airplane_mode_on=0`) → refresco de catálogo sin perder nota/foto/GPS → guardado posterior deja 1 solo borrador (`05`)                                                                                                                                                                                                                                                                                                                                                                                                                                   | `ObservationScreen.test.tsx`, `e2e/observations.spec.ts` (web)                                                                                                                                     | PR #5 (`docs/cierre-jose-sprint3.md`: verificación previa en componente RN)                                                                                                                                                                                              |
| [AQU-349](https://linear.app/aquabloom/issue/AQU-349) | Pasan guardado, recuperación, edición, eliminación y foto faltante en el candidato        | **Aprobado** sobre los APK de `eb93c67` (`v1`, `v2`, `v3-inspect`): `0` fatal atribuidos al proceso de la app; 7 del `UiAutomationService` del arnés, clasificados por PID y traza en `adb-logcat-filtered.log`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Suite completa Jest, `scripts/observation-store.test.mjs` y `e2e/observations.spec.ts` (web)                                                                                                       | PR #5 (`native-apk-upgrade.json` 8/8, `native-restart-offline.json` 8/8)                                                                                                                                                                                                 |
| [AQU-350](https://linear.app/aquabloom/issue/AQU-350) | Al actualizar el APK se conservan campos, fotos y propiedad por cuenta                    | **Aprobado** mediante `adb install -r` de APK release `v1` (`versionCode=1`, `5d2e5150…`) → APK release `v2` (`versionCode=2`, `bd629b53…`) en modo avión: SQLite `user_version=2`, 2 filas multi-cuenta, campos, GPS y fotos intactas (`08`)                                                                                                                                                                                                                                                                                                                                                                                                                                      | `scripts/observation-store.test.mjs` (migración transaccional `v1 -> v2` y reapertura multi-cuenta)                                                                                                | PR #5 (`jose-qa-v1.apk -> jose-qa-v2.apk`, 8/8)                                                                                                                                                                                                                          |
| [AQU-351](https://linear.app/aquabloom/issue/AQU-351) | Repetir protección al cambiar de cuenta y recuperación al volver                          | **Aprobado** en APK release `v2` tras actualización: cambio `franco@example.test -> session-expiry-qa@example.test` recupera solo `QA327-CUENTA-B` (1 borrador) y regreso recupera solo `QA337-EDICION-RECONEXION` (1 borrador) (`09`)                                                                                                                                                                                                                                                                                                                                                                                                                                             | `nativePhotoStorage.test.ts`, `scripts/observation-store.test.mjs`, `ObservationScreen.test.tsx`, `e2e/observations.spec.ts` (web)                                                                 | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`)                                                                                                                                                                                                         |
| [AQU-352](https://linear.app/aquabloom/issue/AQU-352) | Registrar pasos, capturas, resultados y defectos con enlace al APK y AQU-288              | **Parcial**: la matriz, capturas e informe están versionados y el candidato Android del commit [`c92f575`](https://github.com/deimon005/Aquabloom-mobile/commit/c92f5756aca71b4ab17cc9ce6c1f1f04d97c8a9b) está disponible en el [run de Actions 47361751164](https://github.com/deimon005/Aquabloom-mobile/actions/runs/47361751164), artefacto `android-qa-apk-c92f5756aca71b4ab17cc9ce6c1f1f04d97c8a9b`. Se instaló en el emulador y se comprobó el SHA-256. **Pendiente reproducir y validar en Android la recuperación de foto con la misma URI**; la evidencia nativa funcional existente corresponde a `eb93c67`. El APK de PR #5 es evidencia histórica, no este candidato. | Este documento, [`qa/README.md`](../qa/README.md), [`qa/android-offline-drafts.ps1`](../qa/android-offline-drafts.ps1) y [`qa/inspect-android-drafts-db.mjs`](../qa/inspect-android-drafts-db.mjs) | [PR #5](https://github.com/deimon005/Aquabloom-mobile/pull/5), [entrega histórica; no contiene los APK de esta corrida](https://github.com/deimon005/Aquabloom-mobile/releases/tag/untagged-b744ce236176ac18ddca), [AQU-288](https://linear.app/aquabloom/issue/AQU-288) |

### APK candidato con el fix de recuperación de foto

- **Build verificable:** [GitHub Actions run 47361751164](https://github.com/deimon005/Aquabloom-mobile/actions/runs/47361751164), para el commit `c92f5756aca71b4ab17cc9ce6c1f1f04d97c8a9b` de esta PR.
- **Artefacto descargable:** `android-qa-apk-c92f5756aca71b4ab17cc9ce6c1f1f04d97c8a9b` (ZIP, 31 395 371 bytes; SHA-256 `4a9e24ceed0fa3361d9a895ffb848d1b01c1709c3daa156e3475710a042b6ee1`). Ese hash identifica el ZIP del artefacto, no el APK. El manifiesto dentro del ZIP registra el SHA-256 del APK.
- **APK del artefacto:** `aquabloom-qa-candidate.apk`, 58 178 945 bytes, SHA-256 `8566f8fee3750e9994e549195e535d89f92f8a478990fa1bffb0d6fb36b72fa7`. Instalado y verificado por extracción desde el emulador `emulator-5554` (Android 17 / API 37, x86_64); el hash instalado coincide.
- **Smoke del candidato:** la app abrió desde el launcher, el proceso quedó activo y no se observó `FATAL EXCEPTION` en el logcat filtrado.
- **Origen:** [commit fuente del candidato](https://github.com/deimon005/Aquabloom-mobile/commit/c92f5756aca71b4ab17cc9ce6c1f1f04d97c8a9b). El artefacto vence el 3 de enero de 2027.
- **Validación Android de la recuperación de la misma URI:** pendiente. El candidato es un APK release no depurable; `run-as` rechaza acceso a sus archivos privados. Por eso no se pudo reproducir en el emulador el fallo transitorio de imagen necesario para comprobar `error` seguido de `load` con la misma URI. La corrida Android documentada arriba usó APKs de `eb93c67`; sus resultados no se atribuyen al candidato `c92f575`.

## Ejecución nativa Android verificada sobre `eb93c67` (4 de diciembre de 2026)

- **Rama y commit base evaluados:** `jose/aqu-315-352-borradores-offline`
  (`eb93c67f86e563748ef6562e51a38e09d47cd209`, sin cambios en `src/`).
- **Dispositivo emulado:** `emulator-5554` (`sdk_gphone64_x86_64`, Android 17 /
  API 37, ABI `x86_64`, `user/release-keys`, huella
  `google/sdk_gphone64_x86_64/emu64xa:17/CE2A.260420.051.A2/16418371:user/release-keys`).
- **APKs compilados desde `eb93c67` (fuera de Git, identificados por SHA-256 en
  [`manifest.json`](../qa/evidence/aqu-315-352-android-2026-12-04/manifest.json)):**
  - `aquabloom-qa-v1-eb93c67.apk` (`com.aquabloom.mobile.qa`, `versionCode=1`,
    `versionName=1.0.0`, `debuggable=false`, `58 178 404` bytes, SHA-256
    `5d2e51507337bf5a5b664ca83a0842fbb0f210a40e7f2ff47f7de5f2c1d2315b`).
  - `aquabloom-qa-v2-eb93c67.apk` (`com.aquabloom.mobile.qa`, `versionCode=2`,
    `versionName=1.0.1-qa.2`, `debuggable=false`, `58 178 416` bytes, SHA-256
    `bd629b5394a2dc600d45d895aa5b55bf59194a87ccb961314950555698639518`).
  - `aquabloom-qa-v3-inspect-eb93c67.apk` (`com.aquabloom.mobile.qa`,
    `versionCode=3`, `versionName=1.0.1-qa.3-inspect`, `debuggable=true`,
    `64 111 954` bytes, SHA-256
    `90a5e3376cccf44875b132c32cd2d5b7ccad477db722da7e29719893f7c82743`),
    instalado sobre `v2` con `adb install -r` únicamente para habilitar
    `run-as com.aquabloom.mobile.qa` en un emulador `user/release-keys`,
    inspeccionar el archivo SQLite real y borrar la foto administrada en disco
    para `AQU-326`.
- **Evidencia reproducible en este repositorio:**
  - Informe JSON estructurado:
    [`native-android-qa-report.json`](../qa/evidence/aqu-315-352-android-2026-12-04/native-android-qa-report.json)
  - Manifiesto de integridad (SHA-256 y tamaños de APKs, JSON, log ADB y 11
    capturas):
    [`manifest.json`](../qa/evidence/aqu-315-352-android-2026-12-04/manifest.json)
  - Log ADB filtrado y saneado (508 líneas): 7 eventos `FATAL EXCEPTION` fueron
    correlacionados con sus PID y la traza `UiAutomationService` del arnés;
    ninguno correspondió al proceso `com.aquabloom.mobile.qa`. Sin tokens ni
    contraseñas:
    [`adb-logcat-filtered.log`](../qa/evidence/aqu-315-352-android-2026-12-04/adb-logcat-filtered.log)
  - Capturas Android reales (`1080×2400`):
    - [`01-aqu315-325-guardado-offline-1.png`](../qa/evidence/aqu-315-352-android-2026-12-04/01-aqu315-325-guardado-offline-1.png)
    - [`02-aqu315-doble-guardado-sin-duplicar.png`](../qa/evidence/aqu-315-352-android-2026-12-04/02-aqu315-doble-guardado-sin-duplicar.png)
    - [`03-aqu316-325-recuperado-tras-reinicio-avion.png`](../qa/evidence/aqu-315-352-android-2026-12-04/03-aqu316-325-recuperado-tras-reinicio-avion.png)
    - [`04-aqu328-eliminacion-selectiva.png`](../qa/evidence/aqu-315-352-android-2026-12-04/04-aqu328-eliminacion-selectiva.png)
    - [`05-aqu337-reconexion-conservada.png`](../qa/evidence/aqu-315-352-android-2026-12-04/05-aqu337-reconexion-conservada.png)
    - [`06-aqu327-cuenta-b-aislada.png`](../qa/evidence/aqu-315-352-android-2026-12-04/06-aqu327-cuenta-b-aislada.png)
    - [`07-aqu327-cuenta-a-recuperada.png`](../qa/evidence/aqu-315-352-android-2026-12-04/07-aqu327-cuenta-a-recuperada.png)
    - [`08-aqu350-upgrade-v2-recuperado-avion.png`](../qa/evidence/aqu-315-352-android-2026-12-04/08-aqu350-upgrade-v2-recuperado-avion.png)
    - [`09-aqu351-post-upgrade-aislamiento.png`](../qa/evidence/aqu-315-352-android-2026-12-04/09-aqu351-post-upgrade-aislamiento.png)
    - [`10-aqu326-foto-faltante-campos-conservados.png`](../qa/evidence/aqu-315-352-android-2026-12-04/10-aqu326-foto-faltante-campos-conservados.png)
    - [`11-aqu326-foto-reemplazada-guardada.png`](../qa/evidence/aqu-315-352-android-2026-12-04/11-aqu326-foto-reemplazada-guardada.png)

## Procedencia del arnés y APKs

Los APK QA de la corrida se compilaron desde el commit de producto
[`eb93c67f86e563748ef6562e51a38e09d47cd209`](https://github.com/deimon005/Aquabloom-mobile/commit/eb93c67f86e563748ef6562e51a38e09d47cd209).
El arnés que ejecutó y registró la corrida corresponde al commit
[`3e5d5e4`](https://github.com/deimon005/Aquabloom-mobile/commit/3e5d5e4), separado del
código usado para compilar los APK. Los valores completos se conservan en el
informe y el manifiesto; nunca se infiere el commit de compilación desde el
checkout del arnés.

Los APK no están alojados en el repositorio. Para regenerarlos desde el commit
de producto, sigue los pasos de compilación nativa de abajo y compara los
metadatos y SHA-256 obtenidos con los registrados en
[`manifest.json`](../qa/evidence/aqu-315-352-android-2026-12-04/manifest.json).
El comando Gradle usado fue
`./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon`;
los tres APK se generaron con `EXPO_PUBLIC_AQUABLOOM_QA=1` en un checkout
temporal de ese commit. El `versionCode` fue 1, 2 y 3 respectivamente.

## Defectos detectados y correcciones

1. **Copia asíncrona de fotografía en Expo SDK 57 (AQU-288 / AQU-325 — ya corregido en `origin/main`, cobertura completada en `eb93c67` y verificada en Android 17):**
   - `File.copy` en Expo SDK 57 devuelve un `Promise<void>`. `origin/main` ya incluía `await source.copy(target)` en `src/features/observations/data/nativePhotoStorage.ts` (commit `7fb2cc2`).
   - En `eb93c67` se agregaron regresiones de copia diferida y rechazada en `src/features/observations/__tests__/nativePhotoStorage.test.ts` y en esta verificación nativa se confirmó copia durable en disco con archivos no vacíos (`27 330 B`, `27 822 B` y `28 011 B`).
2. **Aislamiento de rutas administradas al preparar fotografías (AQU-327 / AQU-351 — corregido en `eb93c67`):**
   - `nativePhotoStorage.ts` rechaza segmentos `.` / `..` (incluidos los codificados en porcentaje) y cualquier URI bajo `observation-photos-v1/` fuera del `scope` actual (`Archivo fuera del ámbito de la observación.`).
   - En Android 17 se verificó separación física de directorios por cuenta/borrador (`33333333…` vs `44444444…`) tanto en `v1` como tras actualizar a `v2`.
3. **Limpieza de estado de vista previa y confirmación (AQU-326 / AQU-328 — mejoras defensivas en `eb93c67`):**
   - `PhotoPreview.tsx` limpia `failedUri` en `onLoad` al cargar la foto de reemplazo; en Android 17 (`AQU-326`) la alerta roja desapareció al reemplazar la foto borrada del disco y el borrador se guardó conservando exactamente el mismo UUID.
   - `ObservationScreen.tsx` cierra la confirmación de eliminación (`confirmDelete`) al guardar cambios o listar borradores.
4. **Hallazgos operativos de compilación/QA en Windows (sin defectos nuevos en `src/`):**
   - Compilar los APK nativos en Windows bajo una ruta larga o con espacios (`C:\Users\Jose Jimenez\...`) provoca `MAX_PATH` en CMake (`react-native-screens` / `react-native-worklets`), fallos en `hermesc` y reducción del SDK NDK a nombre corto 8.3 (`CLANG_~1`) que rompe el enlazado C++. Se reprodujo y resolvió usando una copia temporal corta (`D:\a`), `--config.node-linker=hoisted` y mapeo del Android SDK sin espacios (`subst S: ...`).

## Pasos reproducibles

### 1. Batería automatizada sin emulador (Jest, `node:sqlite`, Playwright web y exportación Android)

Con Node 24.3.0 y pnpm 11.5.0 desde la raíz de `aquabloom-mobile`:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm run test
corepack pnpm run test:offline
corepack pnpm run test:capture-config
corepack pnpm run test:e2e e2e/observations.spec.ts
corepack pnpm run export:android
```

### 2. Ejecución nativa Android en emulador con ADB (`AQU-315–352`)

Con Android SDK, Java 21 y un emulador `x86_64` activo (`emulator-5554`):

1. Compilar el APK QA (`EXPO_PUBLIC_AQUABLOOM_QA=1`, `:app:assembleRelease -PreactNativeArchitectures=x86_64`) desde una ruta corta sin espacios (en Windows, usar `subst` si `ANDROID_HOME` contiene espacios y `--config.node-linker=hoisted` si CMake excede `CMAKE_OBJECT_PATH_MAX`). Para `AQU-350`, generar un segundo APK con `versionCode 2`; para `AQU-326` y auditoría directa de SQLite en emuladores `user/release-keys`, generar un APK QA de inspección (`versionCode 3`, `debuggable true`).
2. Ejecutar el arnés reproducible:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File qa/android-offline-drafts.ps1 `
  -Adb "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" `
  -Serial emulator-5554 `
  -ApkV1 C:\ruta\aquabloom-qa-v1-eb93c67.apk `
  -ApkV2 C:\ruta\aquabloom-qa-v2-eb93c67.apk `
  -ApkV3Inspect C:\ruta\aquabloom-qa-v3-inspect-eb93c67.apk `
  -ApkSourceCommitV1 eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -ApkSourceCommitV2 eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -ApkSourceCommitV3Inspect eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -ApkSourceUrlV1 https://github.com/deimon005/Aquabloom-mobile/commit/eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -ApkSourceUrlV2 https://github.com/deimon005/Aquabloom-mobile/commit/eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -ApkSourceUrlV3Inspect https://github.com/deimon005/Aquabloom-mobile/commit/eb93c67f86e563748ef6562e51a38e09d47cd209 `
  -EvidenceDir test-results/android-offline-drafts `
  -CleanInstall
```

## Resultados verificados en esta rama

### A. Ejecución nativa Android (`eb93c67`, 4 de diciembre de 2026)

| Comprobación nativa Android                                     | APK / Build                             | Resultado                                                                                                    |
| --------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Instalación limpia + SHA-256 + doble guardado offline (AQU-315) | `v1` release (`debuggable=false`)       | Aprobado (`airplane_mode_on=1`, 1 borrador, UUID único `d6e5ced9-e837-498f-bf09-6bcb47c91bc0`)               |
| Reinicio en frío en modo avión y recuperación (AQU-316 / 325)   | `v1` release (`debuggable=false`)       | Aprobado (`am force-stop`, nota, foto virtual, GPS `-39.64/-72.33` y estado pendiente recuperados)           |
| Edición + reemplazo de foto + eliminación selectiva (AQU-328)   | `v1` release + auditoría disco `v3`     | Aprobado (`Conservar borrador` preserva; `Confirmar eliminación` borra solo elegido, `0` huérfanos)          |
| Edición offline sin guardar → reconexión → guardado (AQU-337)   | `v1` release (`debuggable=false`)       | Aprobado (`airplane_mode_on=1 -> 0`, campos/foto/GPS preservados sin duplicar borrador)                      |
| Aislamiento multi-cuenta A → B → A (AQU-327)                    | `v1` release (`debuggable=false`)       | Aprobado (`session-expiry-qa@example.test` ve 0 ajenos y guarda propio; `franco@example.test` recupera)      |
| Actualización in-place `adb install -r` `v1 -> v2` (AQU-350)    | `v1 -> v2` release (`versionCode 1->2`) | Aprobado en modo avión: SQLite `user_version=2`, 2 filas multi-cuenta y fotos preservadas                    |
| Repetición de aislamiento tras actualizar (AQU-351)             | `v2` release (`debuggable=false`)       | Aprobado (cuenta B ve solo su borrador; cuenta A recupera solo su borrador)                                  |
| Foto faltante en disco → reemplazo sin cambiar UUID (AQU-326)   | `v3-inspect` (`debuggable=true`)        | Aprobado (alerta roja, `Finalizar observación` deshabilitado, reemplazo conserva UUID exacto)                |
| Estabilidad de proceso (logcat ADB filtrado)                    | `v1`, `v2`, `v3-inspect`                | Aprobado (`0` fatal de la app; 7 fatal del servicio UiAutomationService del arnés, atribuidos por PID/traza) |

### B. Verificaciones automatizadas no nativas (Node / Jest / Playwright web)

| Comprobación                 | Comando                                                         | Resultado                                                                               |
| ---------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Formato                      | `corepack pnpm run format:check`                                | Aprobado (`prettier --check .`)                                                         |
| ESLint                       | `corepack pnpm run lint`                                        | Aprobado (0 errores)                                                                    |
| TypeScript (`app` + `e2e`)   | `corepack pnpm run typecheck`                                   | Aprobado (`tsconfig.json` y `tsconfig.e2e.json`)                                        |
| Suite Jest observaciones     | `corepack pnpm run test -- src/features/observations/__tests__` | Aprobado: 10 suites / 95 pruebas (y 57 suites / 417 pruebas en `eb93c67`)               |
| SQLite real (`node:sqlite`)  | `corepack pnpm run test:offline`                                | Aprobado: 32 pruebas (17 en `observation-store.test.mjs` y 15 en `offline.test.mjs`)    |
| Configuración de permisos    | `corepack pnpm run test:capture-config`                         | Aprobado: 2 pruebas                                                                     |
| Contratos OpenAPI y sonda    | `corepack pnpm run test:contracts` y `test:smoke`               | Aprobado: 2 contratos en sync y 3 pruebas de sonda                                      |
| E2E observaciones (Chromium) | `corepack pnpm run test:e2e e2e/observations.spec.ts`           | Aprobado en `eb93c67`: 3 recorridos web (`observationStore.web.ts`, memoria por sesión) |

## Enlaces a APK históricos y evidencia relacionada

- **PR #5 y matriz histórica de José (`fix/jose-sprint3-evidence`):**
  [PR #5](https://github.com/deimon005/Aquabloom-mobile/pull/5) y
  [docs/cierre-jose-sprint3.md](https://github.com/deimon005/Aquabloom-mobile/blob/fix/jose-sprint3-evidence/docs/cierre-jose-sprint3.md).
- **Entrega de artefactos en borrador de GitHub (PR #5):**
  [untagged-b744ce236176ac18ddca](https://github.com/deimon005/Aquabloom-mobile/releases/tag/untagged-b744ce236176ac18ddca)
  (APK normal corregido `8eed15b`, SHA-256
  `9af2051e05c08bf9b80066c8aef46a67044340ddf5e34bf077eb0aa0d6885739`).
- **Evidencia Android de AQU-288 en `origin/main`:**
  [sprint3-franco-matriz.md](./sprint3-franco-matriz.md),
  [sprint3-evidencia-android-franco.md](./sprint3-evidencia-android-franco.md) y
  capturas `docs/evidencia-android-franco/aqu-288-*.png`.

## Limitaciones explícitas

- **Entorno emulado con fixtures sintéticos:** la ejecución nativa se realizó en
  un emulador Android 17 (`sdk_gphone64_x86_64`, API 37) con el perfil
  `com.aquabloom.mobile.qa` (`androidQaFetch.ts`), cuentas sintéticas
  (`franco@example.test`, `session-expiry-qa@example.test`), escena de cámara
  virtual y proveedor de ubicación de prueba (`cmd location providers`). No
  sustituye pruebas en hardware físico (cámara/GPS reales) ni contra el backend
  o Supabase de producción.
- **Uso de APK `v3-inspect` (`debuggable=true`) para `AQU-326` y auditoría
  SQLite:** el emulador corre una imagen `user/release-keys` (`ro.debuggable=0`),
  donde Android bloquea `adb shell run-as` sobre APKs `release`
  (`debuggable=false`). Por ello, `AQU-315`, `AQU-316`, `AQU-325`, `AQU-327`,
  `AQU-328`, `AQU-337`, `AQU-350` y `AQU-351` se ejecutaron sobre los APKs
  `release` sin modificar (`v1` y `v2`), y posteriormente se instaló
  `v3-inspect` vía `adb install -r` sobre `v2` (preservando exactamente los
  datos creados por `v1 -> v2`) solo para inspeccionar `aquabloom-observation-form-v1.db`
  y borrar el archivo de foto administrada en disco para `AQU-326`.
- **Alcance de la actualización `AQU-350`:** el ensayo nativo verificó
  actualización in-place `versionCode 1 -> 2` compilada desde `eb93c67` (ambos
  en esquema SQLite `user_version = 2`). La migración de esquema `v1 -> v2`
  sigue respaldada por `scripts/observation-store.test.mjs` (`node:sqlite` real)
  y por la evidencia histórica de PR #5.
- **Binarios fuera de Git y cierre humano:** los `.apk` generados quedan fuera
  del historial Git (`.gitignore`), trazados mediante su commit base (`eb93c67`)
  y hashes SHA-256 en [`manifest.json`](../qa/evidence/aqu-315-352-android-2026-12-04/manifest.json).
  La aprobación de PR y el cierre final de tarjetas en Linear quedan pendientes
  de revisión humana independiente.
