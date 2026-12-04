# AQU-336 · Evidencia de captura nativa, reinicio y recuperación (M3-13 / AQU-288)

**Fecha de consolidación:** 2026-12-04  
**Repositorio y rama:** `deimon005/Aquabloom-mobile`, rama `demian/sprint-4` (sincronizada con `deimon005/main` en commit `7d902d5` tras el merge de PR #28, PR #29 y PR #30)  
**Criterio Linear (`AQU-336` / `[M3-24]`):** «Repetir M3-13 con el APK y adjuntar a AQU-288 evidencia de reinicio y recuperación.»  
_(Fuente del criterio: registro de `deimon005/jose/aqu-333-336-mapa-captura` en commit `b455f3e`, `qa/aqu-333-334-336-mapa-captura-nativa.md`, e historial del coordinador `AQU-336: evidencia de captura nativa`; el tracker MCP de Linear no está disponible en este entorno delegado)._

> **Alcance honesto:** No se accedió ni modificó la API/BD de Kubero, no se ejecutaron pruebas web ni Playwright, y no se compilaron ni modificaron archivos de otras tareas concurrentes (`AQU-348`, `AQU-359`, `AQU-360`) ni los stashes locales.

---

## 1. Estado frente al criterio de AQU-336 y trazabilidad de APK

### 1.1 Evidencia nativa ya registrada en el repositorio (Sprint 3, APK `7fb2cc2`)

La ejecución nativa completa en Android de **M3-13 / AQU-288** ya consta en [`docs/verificacion-android-franco.md`](../verificacion-android-franco.md) y [`docs/sprint3-evidencia-android-franco.md`](../sprint3-evidencia-android-franco.md) sobre el APK `android-qa` (`com.aquabloom.mobile.qa`, commit `7fb2cc2`, [build EAS `30f847f7-66a2-4413-9338-d05d1f95c65e`](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/30f847f7-66a2-4413-9338-d05d1f95c65e)) en emulador Pixel 6 Android 16 (API 36), con Wi-Fi y datos móviles desactivados:

1. **Crear offline (`AQU-288 crear`):** foto sintética de cámara + posición `-39.64, -72.33` (precisión `5 m`) + nota `QA288VALIDADO`, guardado con confirmación `Guardado local · Pendiente de envío` ([`aqu-288-guardado-completo.png`](../evidencia-android-franco/aqu-288-guardado-completo.png)).
2. **Reinicio y recuperación (`AQU-288 recuperar`):** cierre forzado del proceso y reapertura offline recuperando fecha `2026-11-27 01:54`, nota, ubicación y fotografía sin duplicación ([`aqu-288-recuperado-campos.png`](../evidencia-android-franco/aqu-288-recuperado-campos.png), [`aqu-288-recuperado-foto.png`](../evidencia-android-franco/aqu-288-recuperado-foto.png)).
3. **Edición sin duplicar y cancelación de reemplazo (`AQU-288 editar`):** reemplazo de fotografía y nota `QA288EDITADO` manteniendo el mismo UUID tras reiniciar ([`aqu-288-edicion-sin-duplicado.png`](../evidencia-android-franco/aqu-288-edicion-sin-duplicado.png)), y cancelación de reemplazo preservando la fotografía original tras reinicio ([`aqu-288-reemplazo-cancelado.png`](../evidencia-android-franco/aqu-288-reemplazo-cancelado.png), [`aqu-288-foto-anterior-reabierta.png`](../evidencia-android-franco/aqu-288-foto-anterior-reabierta.png)).
4. **Eliminación selectiva (`AQU-288 eliminar`):** cancelación conservando el borrador y confirmación posterior eliminando solo el registro elegido y su carpeta de fotos ([`aqu-288-cuadro-eliminado.png`](../evidencia-android-franco/aqu-288-cuadro-eliminado.png), [`aqu-288-eliminacion-selectiva.png`](../evidencia-android-franco/aqu-288-eliminacion-selectiva.png)).

### 1.2 Estado actual en Sprint 4 (`demian/sprint-4` @ `7d902d5`)

- **Regresión Android `e3404c4a` (`dfabc4d`):** en [`regresion-android-e3404c4a-2026-12-04.md`](./regresion-android-e3404c4a-2026-12-04.md) se probó el formulario de observación y la captura de ubicación GPS simulada (`Lago Panguipulli`, `-39.710000, -72.230000`, precisión `50.0 m`), pero **no** se probó captura de fotografía, guardado offline `pending_send`, `am force-stop`, recuperación tras reinicio, edición ni eliminación selectiva.
- **Emulador local observado (`emulator-5554`, API 37, `sdk_gphone64_x86_64`, `Medium_Phone_API_37.0`):**
  - Únicamente tiene instalado `com.aquabloom.mobile` (`versionName=1.0.0`, `versionCode=1`, `firstInstallTime=2026-12-04 06:44:38`, `lastUpdateTime=2026-12-04 07:48:37`), con SHA-256 `fc58ebb50934a1bcb11607c6fb0ceaa7f5ad8485b13c01f6469c560d5564be55`, correspondiente al build `preview` `e66207c7` (`50784e2`, anterior a `PR #19`, `AQU-347` y `AQU-359`) conectado al Gateway Kubero.
  - **Comprobación directa offline sin acceso a Kubero (2026-12-04):** al arrancar `emulator-5554` sin desinstalar ni borrar datos y desactivar red (`svc wifi disable`, `svc data disable`), la app inicia con sesión restaurada en `Perfil`, pero al abrir `Observaciones de terreno` por deep link para `Lago Panguipulli` (`e8ed7889-d7f1-587a-84d0-ee1710418947`), `EVAL - Lago Panguipulli` (`1d321445-8b77-5a18-8cbc-876470cbd331`) y `Demo APK - Laguna Norte` (`083fa46b-b996-5dbc-9a31-57cbabe64835`) muestra `No hay datos guardados vigentes para esta consulta. Conéctate a internet e inténtalo nuevamente.` (sin catálogo vigente en caché tras la transición de identidad en [`catalogCache.ts`](../../src/features/offline/data/catalogCache.ts#L9-L15) ni borrador local previo en esos lagos). Al finalizar se detuvo el proceso y se restauró el estado de red (`wifi_on=0`, `mobile_data=1`).
  - `com.aquabloom.mobile.qa` (`android-qa`) **no** está instalado en `emulator-5554`, los `.apk` locales en `Downloads` (`3337106`, `d824e21`, `5a7d616d`, `5a973730`, `98ee5ec2`) corresponden a compilaciones previas (`preview`/Sprint 3) y no hay sesión EAS (`EXPO_TOKEN=False`) ni aislamiento para compilar/instalar un APK nuevo sin alterar el flujo de PRs en `Aquabloom-mobile`.

---

## 2. Cobertura e implementación local en `demian/sprint-4`

Para respaldar el ciclo completo de **AQU-336 / M3-13** sobre el código actual de `demian/sprint-4` sin interferir con otros archivos:

- **Integración de pantalla y persistencia (`src/features/observations/__tests__/aqu336RestartRecovery.integration.test.tsx`):** prueba el flujo real `ObservationScreen` → `ObservationForm` → `saveObservation` → `deleteObservation` con persistencia de estado en dispositivo simulado entre sesiones (`unmount` + nuevo `render` con `useLakeDetail` en error offline):
  1. Apertura del lago, transición a modo sin conexión, captura de fecha, nota (`QA336-VALIDADO`), ubicación (`-39.640000, -72.330000`, `5.0 m`) y fotografía, y guardado con `Finalizar observación` (`Guardado local · Pendiente de envío`, copia administrada `photo-1.jpg`).
  2. Reinicio frío simulado sin catálogo conectado: recuperación íntegra de lago (`Panguipulli`), fecha, nota, coordenadas, vista previa de fotografía y estado `pending_send`.
  3. Cancelación de reemplazo de fotografía preservando la copia original, posterior reemplazo y edición (`QA336-EDITADO`) conservando el mismo UUID (`1` registro, sin duplicación).
  4. Creación de un segundo borrador (`Nuevo borrador` → `QA336-CONTROL`), listado en `Ver borradores guardados` (`2` borradores), cancelación (`Conservar borrador`) y eliminación selectiva (`Confirmar eliminación`) borrando únicamente el registro elegido y sus fotos administradas.
- **Módulos existentes en producción (verificados sin regresiones):**
  - [`ObservationScreen.tsx`](../../src/features/observations/presentation/ObservationScreen.tsx) y [`ObservationForm.tsx`](../../src/features/observations/presentation/ObservationForm.tsx).
  - [`saveObservation.ts`](../../src/features/observations/application/saveObservation.ts), [`deleteObservation.ts`](../../src/features/observations/application/deleteObservation.ts), [`draftStore.ts`](../../src/features/observations/data/draftStore.ts) y [`nativePhotoStorage.ts`](../../src/features/observations/data/nativePhotoStorage.ts).
  - [`scripts/observation-store.test.mjs`](../../scripts/observation-store.test.mjs) (SQLite real `node:sqlite`, reapertura, migración v1→v2, copias de foto y borrado por ámbito) y [`scripts/capture-config.test.mjs`](../../scripts/capture-config.test.mjs) (introspección de permisos Android/iOS).

---

## 3. Verificaciones locales ejecutadas (sin Kubero, sin web/Playwright)

| Verificación                                         | Comando ejecutado                                                                                                                                                                       | Salida | Resultado observado                                                                                                                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato Prettier                                     | `.\node_modules\.bin\prettier.cmd --check src/features/observations/__tests__/aqu336RestartRecovery.integration.test.tsx docs/evidencias/aqu-336-captura-nativa-reinicio-2026-12-04.md` | `0`    | `All matched files use Prettier code style!`                                                                                                                                    |
| ESLint móvil (observaciones, scripts, QA y configs)  | `.\node_modules\.bin\eslint.cmd --max-warnings=0 src/features/observations scripts qa app.config.js eslint.config.js jest.config.js jest.setup.js`                                      | `0`    | `0` errores, `0` advertencias                                                                                                                                                   |
| TypeScript móvil                                     | `.\node_modules\.bin\tsc.cmd --noEmit`                                                                                                                                                  | `0`    | `0` errores                                                                                                                                                                     |
| Jest observaciones (incluye `aqu336RestartRecovery`) | `.\node_modules\.bin\jest.cmd --runInBand src/features/observations`                                                                                                                    | `0`    | **11 suites aprobadas (11/11), 99 pruebas aprobadas (99/99)** (nota: en frío `ObservationScreen.test.tsx` excedió 5000 ms; en la re-ejecución y suite completa aprobaron todas) |
| Suite completa Jest móvil                            | `npm.cmd test`                                                                                                                                                                          | `0`    | **63 suites aprobadas (63/63), 508 pruebas aprobadas (508/508)**                                                                                                                |
| Persistencia SQLite real (`test:offline`)            | `npm.cmd run test:offline`                                                                                                                                                              | `0`    | **32 pruebas aprobadas (32/32)** (`observation-store.test.mjs` + `offline.test.mjs`)                                                                                            |
| Permisos nativos (`test:capture-config`)             | `npm.cmd run test:capture-config`                                                                                                                                                       | `0`    | **2 comprobaciones aprobadas (2/2)** (Android e iOS)                                                                                                                            |
| Contratos OpenAPI (`test:contracts`)                 | `npm.cmd run test:contracts`                                                                                                                                                            | `0`    | `contracts/openapi.json` y `contracts/scientific.proposal.openapi.json` sincronizados                                                                                           |
| Sonda local (`test:smoke`)                           | `npm.cmd run test:smoke`                                                                                                                                                                | `0`    | **3 pruebas aprobadas (3/3)** contra servidor local de pruebas                                                                                                                  |

---

## 4. Pendientes explícitos para cerrar AQU-336 en Sprint 4

1. **Compilar e instalar APK `android-qa` (`com.aquabloom.mobile.qa`) o `preview` final desde el commit integrado definitivo en `main`:** actualmente no existe un APK de `7d902d5`+ instalado en `emulator-5554`.
2. **Repetir el recorrido M3-13 en Android sobre ese APK final (modo offline con `svc wifi disable` y `svc data disable`):**
   - Tomar fotografía sintética de cámara + capturar ubicación GPS + guardar borrador completo (`Finalizar observación` → `Guardado local · Pendiente de envío`).
   - Ejecutar `adb -s emulator-5554 shell am force-stop com.aquabloom.mobile.qa` (verificando cambio de PID al reabrir sin red) y confirmar recuperación exacta de fecha, nota, coordenadas, foto y ausencia de duplicados.
   - Editar nota/foto, cancelar un reemplazo de foto y eliminar selectivamente uno de dos borradores.
   - Registrar hash SHA-256 del APK instalado, commit exacto, PIDs antes/después del reinicio y capturas limpias (sin PII ni secretos), y **restaurar conectividad** al finalizar (`svc wifi enable`, `svc data enable`).
3. **Adjuntar la evidencia a `AQU-288` y actualizar estado en Linear (`AQU-336` / `AQU-288`):** no se pudo consultar ni comentar directamente en Linear desde este entorno delegado por ausencia de tracker MCP en el proyecto.
