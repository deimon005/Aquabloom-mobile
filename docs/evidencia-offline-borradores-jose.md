# Evidencia de borradores locales y captura offline · José Jimenez (AQU-315–352)

Este documento consolida la auditoría sobre `origin/main`, las correcciones
aplicadas, la matriz de aceptación y los pasos reproducibles del bloque de
borradores locales, fotografías, SQLite, modo avión, reconexión y cierre de
evidencia offline (**AQU-315**, **AQU-316**, **AQU-325**, **AQU-326**,
**AQU-327**, **AQU-328**, **AQU-337**, **AQU-349**, **AQU-350**, **AQU-351** y
**AQU-352**), con referencia explícita a
[AQU-288](https://linear.app/aquabloom/issue/AQU-288).

Quedan fuera de este alcance las tareas de sesión (`AQU-313`, `AQU-314`), el
bloque científico (`AQU-338–340`) y las tareas asignadas a otros integrantes
(`AQU-322`, `AQU-323`).

> **Alcance de los datos:** Todas las cuentas (`qa-account-a`, `qa-account-b`,
> `jose-offline-qa@example.test`, `cuenta-a-qa@example.test`,
> `cuenta-b-qa@example.test`), coordenadas, fotografías y respuestas de catálogo
> usadas en estas comprobaciones son **datos sintéticos de prueba**. No
> representan mediciones ambientales reales ni certifican cámara/GPS en hardware
> físico.

## Matriz por tarea

| Tarea                                                 | Criterio de aceptación                                                                    | Verificación automatizada en esta rama (`origin/main`)                                                                                                                                                                                | Evidencia Android histórica relacionada                                                                                                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [AQU-315](https://linear.app/aquabloom/issue/AQU-315) | Guardar dos veces actualiza un borrador y conserva el UUID                                | `draftStore.ts` (`ON CONFLICT(api_scope, owner_id, id)`), `ObservationScreen.test.tsx`, `scripts/observation-store.test.mjs`, `e2e/observations.spec.ts`                                                                              | PR #5 (`fix/jose-sprint3-evidence`): guardado nativo SQLite en Android 17/API 37 (`native-seed.json`, 6/6)                                                                                                                            |
| [AQU-316](https://linear.app/aquabloom/issue/AQU-316) | Al reabrir se recuperan los borradores de la cuenta y lago correctos                      | `scripts/observation-store.test.mjs` (reapertura SQLite con varios borradores, aislamiento por cuenta, API y lago), `ObservationScreen.test.tsx`, `e2e/observations.spec.ts`                                                          | PR #5 (`native-restart-offline.json`, 8/8; `native-apk-upgrade.json`, 8/8)                                                                                                                                                            |
| [AQU-325](https://linear.app/aquabloom/issue/AQU-325) | Tras reiniciar en modo avión se recuperan campos, foto, ubicación y estado pendiente      | `nativePhotoStorage.ts` (`await source.copy(target)`), `nativePhotoStorage.test.ts` (espera asíncrona y fallo de copia), `scripts/observation-store.test.mjs` (reapertura SQLite + disco)                                             | PR #5 (`native-seed.json` con modo avión = 1, `native-restart-offline.json`) y [AQU-288](https://linear.app/aquabloom/issue/AQU-288)                                                                                                  |
| [AQU-326](https://linear.app/aquabloom/issue/AQU-326) | Conservar campos y permitir reemplazar la foto sin cambiar el UUID                        | `ObservationScreen.test.tsx` (foto faltante → reemplazo → guardado con mismo UUID, campos y ubicación), `scripts/observation-store.test.mjs` (borrado en disco → recuperación → reemplazo)                                            | PR #5 (`native-apk-upgrade.json` y `native-restart-offline.json`, foto desechable borrada y reemplazada)                                                                                                                              |
| [AQU-327](https://linear.app/aquabloom/issue/AQU-327) | La segunda cuenta no accede a los archivos de la primera y la primera recupera pendientes | `nativePhotoStorage.ts` (bloqueo de rutas administradas de otro ámbito/cuenta/borrador y traversal `..`), `nativePhotoStorage.test.ts`, `ObservationScreen.test.tsx`, `e2e/observations.spec.ts`                                      | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`)                                                                                                                                                                      |
| [AQU-328](https://linear.app/aquabloom/issue/AQU-328) | Editar conserva el UUID y eliminar retira solo el borrador elegido y su foto              | `scripts/observation-store.test.mjs` (dos borradores del mismo propietario y lago, edición con reemplazo de foto y eliminación selectiva en SQLite + disco), `ObservationScreen.test.tsx`, `e2e/observations.spec.ts`                 | PR #5 (`native-apk-upgrade.json`, `native-restart-offline.json`) y [AQU-288](https://linear.app/aquabloom/issue/AQU-288)                                                                                                              |
| [AQU-337](https://linear.app/aquabloom/issue/AQU-337) | La reconexión durante la edición conserva campos, fotos, UUID y estado local              | `ObservationScreen.test.tsx` (edición sin guardar con foto + ubicación durante fallo de catálogo y refresco al reconectar), `e2e/observations.spec.ts` (modo offline → edición sin guardar → reconexión → guardado sin duplicar UUID) | PR #5 (`docs/cierre-jose-sprint3.md`: verificación en componente React Native; no es ensayo físico de conectividad)                                                                                                                   |
| [AQU-349](https://linear.app/aquabloom/issue/AQU-349) | Pasan guardado, recuperación, edición, eliminación y foto faltante en el candidato        | Regresión automatizada completa en `scripts/observation-store.test.mjs`, `src/features/observations/__tests__/` y `e2e/observations.spec.ts`                                                                                          | PR #5 (`native-apk-upgrade.json` 8/8 y `native-restart-offline.json` 8/8 en candidato Android QA v2)                                                                                                                                  |
| [AQU-350](https://linear.app/aquabloom/issue/AQU-350) | Al actualizar el APK se conservan campos, fotos y propiedad por cuenta                    | `scripts/observation-store.test.mjs` (migración transaccional v1→v2 y reapertura v2 multi-cuenta con bytes exactos de fotos)                                                                                                          | PR #5 (`adb install -r` de `jose-qa-v1.apk` → `jose-qa-v2.apk` en `com.aquabloom.mobile.joseqa`, 8/8; limitado a ese par de APK)                                                                                                      |
| [AQU-351](https://linear.app/aquabloom/issue/AQU-351) | Repetir protección al cambiar de cuenta y recuperación al volver                          | `nativePhotoStorage.test.ts` (rechazo cross-scope), `scripts/observation-store.test.mjs` (intento de borrado cruzado tras actualización/reinicio), `ObservationScreen.test.tsx`, `e2e/observations.spec.ts`                           | PR #5 (`native-apk-upgrade.json` y `native-restart-offline.json` tras actualizar y reabrir en modo avión)                                                                                                                             |
| [AQU-352](https://linear.app/aquabloom/issue/AQU-352) | Registrar pasos, capturas, resultados y defectos con enlace al APK y AQU-288              | Este documento y enlace en [qa/README.md](../qa/README.md)                                                                                                                                                                            | [PR #5](https://github.com/deimon005/Aquabloom-mobile/pull/5), [entrega en borrador](https://github.com/deimon005/Aquabloom-mobile/releases/tag/untagged-b744ce236176ac18ddca), [AQU-288](https://linear.app/aquabloom/issue/AQU-288) |

## Defectos detectados y correcciones

1. **Copia asíncrona de fotografía en Expo SDK 57 (AQU-288 / AQU-325 — ya corregido en `origin/main`, cobertura completada aquí):**
   - `File.copy` en Expo SDK 57 devuelve un `Promise<void>`. `origin/main` ya incluía `await source.copy(target)` en `src/features/observations/data/nativePhotoStorage.ts` (commit `7fb2cc2`).
   - En esta rama se agregaron las regresiones explícitas de copia diferida y copia rechazada en `src/features/observations/__tests__/nativePhotoStorage.test.ts` para impedir regresiones.
2. **Aislamiento de rutas administradas al preparar fotografías (AQU-327 / AQU-351 — corregido en esta rama):**
   - **Brecha:** `nativePhotoStorage.prepare(uri, scope)` aceptaba copiar cualquier URI bajo `observation-photos-v1/` que no perteneciera al propio `scope`, lo que permitía teóricamente duplicar un archivo administrado de otra cuenta/borrador o intentar traversal con `..`.
   - **Corrección:** `nativePhotoStorage.ts` ahora rechaza segmentos `.` / `..` (incluidos los codificados en porcentaje) y cualquier URI bajo `observation-photos-v1/` fuera del `scope` actual (`Archivo fuera del ámbito de la observación.`).
3. **Limpieza de estado de vista previa y confirmación (AQU-326 / AQU-328 — mejoras defensivas en esta rama):**
   - `PhotoPreview.tsx` limpia `failedUri` en `onLoad` si la imagen vuelve a cargarse correctamente.
   - `ObservationScreen.tsx` cierra la confirmación de eliminación (`confirmDelete`) al guardar cambios o listar borradores.

## Pasos reproducibles en esta rama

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

## Resultados verificados en esta rama

Ejecutado el 4 de diciembre de 2026 sobre `origin/main` (`5ba9dff`) con Node
24.3.0 y pnpm 11.5.0.

| Comprobación                  | Comando                                               | Resultado                                                                               |
| ----------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Formato                       | `corepack pnpm run format:check`                      | Aprobado (`prettier --check .`)                                                         |
| ESLint                        | `corepack pnpm run lint`                              | Aprobado (0 errores)                                                                    |
| TypeScript (`app` + `e2e`)    | `corepack pnpm run typecheck`                         | Aprobado (`tsconfig.json` y `tsconfig.e2e.json`)                                        |
| Suite Jest completa           | `corepack pnpm run test`                              | Aprobado: 57 suites / 417 pruebas (10 suites / 95 pruebas en `observations/__tests__/`) |
| SQLite real (`node:sqlite`)   | `corepack pnpm run test:offline`                      | Aprobado: 32 pruebas (17 en `observation-store.test.mjs` y 15 en `offline.test.mjs`)    |
| Configuración de permisos     | `corepack pnpm run test:capture-config`               | Aprobado: 2 pruebas                                                                     |
| Contratos OpenAPI y sonda     | `corepack pnpm run test:contracts` y `test:smoke`     | Aprobado: 2 contratos en sync y 3 pruebas de sonda                                      |
| E2E observaciones (Chromium)  | `corepack pnpm run test:e2e e2e/observations.spec.ts` | Aprobado: 3 recorridos (flujo completo, reconexión AQU-337 y aislamiento AQU-327/351)   |
| Exportación de bundle Android | `corepack pnpm run export:android`                    | Aprobado: `dist/` exportado (1679 módulos, bundle Hermes Android de 4,9 MB)             |

## Enlaces a APK, capturas y evidencia histórica

- **PR #5 y matriz histórica de José (`fix/jose-sprint3-evidence`):**
  [PR #5](https://github.com/deimon005/Aquabloom-mobile/pull/5) y
  [docs/cierre-jose-sprint3.md](https://github.com/deimon005/Aquabloom-mobile/blob/fix/jose-sprint3-evidence/docs/cierre-jose-sprint3.md)
  (incluye `native-initial-photo-failure.png`, `native-apk-upgrade.png`,
  `native-final-bottom.png` y reportes JSON `native-seed.json`,
  `native-apk-upgrade.json` y `native-restart-offline.json`).
- **Entrega de artefactos en borrador de GitHub (PR #5):**
  [untagged-b744ce236176ac18ddca](https://github.com/deimon005/Aquabloom-mobile/releases/tag/untagged-b744ce236176ac18ddca)
  (APK normal corregido `8eed15b`, SHA-256
  `9af2051e05c08bf9b80066c8aef46a67044340ddf5e34bf077eb0aa0d6885739`; APK QA v1/v2
  `com.aquabloom.mobile.joseqa` registrados en `manifest.json`).
- **Evidencia Android de AQU-288 en `origin/main`:**
  [sprint3-franco-matriz.md](./sprint3-franco-matriz.md),
  [sprint3-evidencia-android-franco.md](./sprint3-evidencia-android-franco.md) y
  capturas `docs/evidencia-android-franco/aqu-288-*.png` sobre el APK QA
  [`30f847f7-66a2-4413-9338-d05d1f95c65e`](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/30f847f7-66a2-4413-9338-d05d1f95c65e)
  (`7fb2cc2`) y [`18d884a7-4896-4691-bf69-61d24bb9bdb8`](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/18d884a7-4896-4691-bf69-61d24bb9bdb8)
  (`fd5988d`).

## Limitaciones explícitas

- En esta rama **no se compiló ni instaló un nuevo par de APK Android** sobre
  `origin/main` ni se ejecutaron pruebas en un teléfono físico (cámara/GPS
  reales). La evidencia de instalación y actualización `adb install -r`
  corresponde a los registros históricos citados arriba.
- Las pruebas Playwright en navegador ejercen `observationStore.web.ts`
  (almacenamiento en memoria por sesión, sin SQLite en disco); la persistencia
  en disco, migraciones v1→v2 y manejo de archivos reales se verifican mediante
  `node:sqlite` + sistema de archivos real en `scripts/observation-store.test.mjs`
  y pruebas unitarias de `nativePhotoStorage.ts`.
- El cierre final de tarjetas en Linear y la aprobación de PR quedan pendientes
  de revisión humana independiente.
