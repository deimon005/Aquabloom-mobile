# AQU-334 · Degradación y recuperación del mapa sin perder el lago

**Fecha de verificación:** 2026-12-04  
**Repositorio y rama:** `deimon005/Aquabloom-mobile`, rama `demian/sprint-4`  
**Commit base (sincronizado tras merge de PR #24):** `2c8de24fab9bb9199cba0d4789ebc778ee30fdfc`  
**Criterio Linear (AQU-334 / `[M3-22]`):** «Se muestra el fallo y se puede reintentar sin perder el lago»

> Alcance estricto: no se ejecutaron pruebas Playwright/web y no se escribió ni modificó la API/BD de Kubero. Los cambios no relacionados en el árbol local (`AQU-347`, borradores `AQU-359`/`AQU-360` y evidencias de regresión) fueron preservados en `git stash`.

## 1. Revisión frente a la rama existente y `2464ffa`

- Se inspeccionó sin cambiar de rama el commit `2464ffa` (`test(map): verify captured location framing and map recovery flows (AQU-333, AQU-334)`) de `deimon005/jose/aqu-333-336-mapa-captura` y se contrastó con el estado actual de `demian/sprint-4` (`d1cc4c6` + `dfabc4d`).
- `demian/sprint-4` ya contaba en [`LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx) con el manejo nativo de fallo/reintento (`onDidFailLoadingMap`, aviso en `testID="lake-map-status"`, `<AsyncState kind={status} ... />`, remonte `<Map key={attempt} ... />` conservando `feature`, `bounds`, `stations`, `estimates`, `observationLocation` y `viewport`, y re-encuadre por `cameraRef.current?.fitBounds` / `easeTo` al volver a `ready`). Se preservó esa implementación íntegra sin sobrescribir `LakeMap.tsx`, `geometry.ts`, `capturedLocationMap.integration.test.tsx` ni `qa/README.md`.

## 2. Adaptaciones y pruebas móviles diseñadas

### 2.1 Ajuste en pantalla de mapa

- [`src/features/map/presentation/MapScreen.tsx`](../../src/features/map/presentation/MapScreen.tsx): se conectó `retrying={...isFetching}` en los cuatro `<AsyncState kind="error" ... />` de la pantalla (`lakes`, `detail`, `stations` y `estimates`) para deshabilitar toques repetidos mientras un reintento está en curso y anunciar `Reintentando…` en accesibilidad sin alterar `selectedId` ni `selection`.

### 2.2 Pruebas unitarias y de integración añadidas

1. [`src/features/map/__tests__/LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx):
   - Se incorporó y adaptó el caso `preserves the selected lake polygon, bounds, stations, and capture across degradation and repeated retries (AQU-334)` sobre la versión actual de `LakeMap.tsx` (layout medido + `cameraRef.fitBounds`).
   - Verifica fallo inicial (`onDidFailLoadingMap`), preservación de `bounds`, polígono `selected-lake`, estaciones y punto capturado, doble reintento fallido y recuperación final con `onDidFinishLoadingMap` y `mockFitBounds`, además de degradación posterior tras una carga ya completada.
2. [`src/features/map/__tests__/MapScreen.test.tsx`](../../src/features/map/__tests__/MapScreen.test.tsx):
   - Caso `shows polygon, station, estimate, and lake-list errors with retry while preserving the selected lake (AQU-334)`.
   - Verifica fallo simultáneo de `useLakeDetail`, `useStations` y `useEstimates`, disparo de los tres `refetch()`, estado bloqueado `Reintentando…` mientras `detail.isFetching` es verdadero, recuperación automática del polígono y `MapInfoSheet` sin re-seleccionar el lago, y preservación del lago seleccionado si falla posteriormente `useLakes`.
3. [`src/features/map/__tests__/mapRecovery.integration.test.tsx`](../../src/features/map/__tests__/mapRecovery.integration.test.tsx):
   - Integración de componentes reales (`MapScreen` -> `LakeMap` -> `MapInfoSheet` y `ObservationScreen` -> `ObservationForm` -> `LakeMap`, con doble únicamente de `@maplibre/maplibre-react-native` y puertos/hooks externos) cubriendo:
     - Degradación y reintentos repetidos de `LakeMap` dentro de `MapScreen` conservando el polígono, estaciones, `MapInfoSheet` y re-encuadre `fitBounds`.
     - Fallo de `useLakeDetail` en `MapScreen` con `Reintentar` sin limpiar `selectedId` y recuperación posterior del polígono, ficha y `fitBounds`.
     - Fallo de `LakeMap` embebido en `ObservationScreen` conservando `Nota de terreno`, coordenadas capturadas, lago seleccionado y re-encuadre `fitBounds` al recuperarse.

## 3. Resultados ejecutados tras sincronizar con `2c8de24`

| Verificación                | Comando ejecutado                                        | Salida | Resultado observado                                                           |
| --------------------------- | -------------------------------------------------------- | ------ | ----------------------------------------------------------------------------- |
| Formato completo            | `npm.cmd run format:check`                               | `0`    | `All matched files use Prettier code style!`                                  |
| ESLint sólo móvil           | `.\node_modules\.bin\eslint.cmd src scripts qa`          | `0`    | 0 errores, 0 advertencias                                                     |
| TypeScript sólo móvil       | `.\node_modules\.bin\tsc.cmd --noEmit`                   | `0`    | 0 errores                                                                     |
| Suite Jest completa         | `npm.cmd test` (`jest --runInBand`)                      | `0`    | **60 suites aprobadas (60/60), 480 pruebas aprobadas (480/480)** (`26.912 s`) |
| Persistencia SQLite         | `npm.cmd run test:offline`                               | `0`    | **29 pruebas aprobadas (29/29)** (`400.9719 ms`)                              |
| Permisos nativos de captura | `npm.cmd run test:capture-config`                        | `0`    | **2 comprobaciones aprobadas (2/2)** (`641.9293 ms`)                          |
| Contratos OpenAPI           | `npm.cmd run test:contracts`                             | `0`    | Esquemas y tipos sincronizados                                                |
| Smoke móvil                 | `npm.cmd run test:smoke`                                 | `0`    | **3 pruebas aprobadas (3/3)** (`597.8219 ms`)                                 |
| Exportación bundle Android  | `npx.cmd expo export --platform android --max-workers 2` | `0`    | Bundle Hermes exportado sin errores                                           |

> Nota previa registrada en [`aqu-357-lint-ts-pruebas-2026-12-04.md`](./aqu-357-lint-ts-pruebas-2026-12-04.md): los scripts globales `npm.cmd run lint` y `npm.cmd run typecheck` fallan en el entorno local únicamente sobre `e2e/accessibility.spec.ts` por la ausencia local de `@axe-core/playwright`; por restricción explícita de esta tarea no se ejecutó web ni Playwright.

## 4. Verificación nativa en Android (`APK e66207c7`, commit `50784e2`)

| Dato                                                            | Valor verificado                                                                                                                                                                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build EAS                                                       | `e66207c7-301b-46c3-9a55-d7808510d20e` (perfil `preview`, `com.aquabloom.mobile`)                                                                                                                                |
| Commit compilado en el APK                                      | [`50784e23032c42d22671d260266a43cbbd9620b5`](https://github.com/deimon005/Aquabloom-mobile/commit/50784e23032c42d22671d260266a43cbbd9620b5)                                                                      |
| SHA-256 del APK (archivo local y `base.apk` en `emulator-5554`) | `FC58EBB50934A1BCB11607C6FB0CEAA7F5AD8485B13C01F6469C560D5564BE55` (`151.088.720` bytes)                                                                                                                         |
| Emulador y preservación de sesión                               | `emulator-5554` (`sdk_gphone64_x86_64`, API `37`, `1080x2400`). Instalado con `adb install -r` conservando sesión y datos locales (`firstInstallTime=2026-12-04 06:44:38`, `lastUpdateTime=2026-12-04 07:48:37`) |
| Restauración de conectividad                                    | Verificado al cierre: `airplane_mode_on = 0`, red activa `103` (`MOBILE[NR] CONNECTED`, `VALIDATED`)                                                                                                             |

### Escenarios ejecutados en `emulator-5554` (solo lectura `GET`, sin escrituras a API/BD Kubero)

1. **Fallo de listado de lagos conservando lago ya seleccionado:** con `Demo APK - Laguna Norte` seleccionado y visible (polígono, 2 estaciones, MapLibre y ficha `MapInfoSheet`), se deshabilitó conectividad (`svc data disable`, `svc wifi disable`) y se solicitó `Siguiente` (página 2 sin caché). Se mostró el aviso `Sin conexión`, el error `No hay datos guardados vigentes para esta consulta...` y el botón `Reintentar`, conservando intactos `Demo APK - Laguna Norte`, sus estaciones, el mapa y su ficha. Al restaurar conectividad (`svc data enable`) y pulsar `Reintentar`, cargó `Página 2` manteniendo `Demo APK - Laguna Norte` seleccionado.
2. **Fallo y recuperación de polígono, estaciones y estimaciones sin re-seleccionar el lago:** sin conexión (`svc data disable`, `svc wifi disable`) se seleccionó `EVAL - Laguna Sintética 13` (no cacheado). La pantalla mostró los errores de polígono, estaciones y estimaciones con sus botones `Reintentar` sin perder la selección ([`01-lago-seleccionado-sin-conexion.png`](./aqu-334-android-e66207c7-2026-12-04/01-lago-seleccionado-sin-conexion.png), [`02-error-poligono-estaciones-reintentar.png`](./aqu-334-android-e66207c7-2026-12-04/02-error-poligono-estaciones-reintentar.png)). Al restaurar conectividad (`5G`) y pulsar `Reintentar`, se recuperaron automáticamente el polígono, `3 estaciones con ubicación disponible`, el encuadre MapLibre y la ficha `MapInfoSheet` de `EVAL - Laguna Sintética 13` sin volver a seleccionar el lago ([`03-lago-recuperado-sin-perder-seleccion.png`](./aqu-334-android-e66207c7-2026-12-04/03-lago-recuperado-sin-perder-seleccion.png)).

|                                              Selección offline con fallo                                               |                                                 Botones `Reintentar` (polígono y estaciones)                                                 |                                       Recuperación tras reintento sin re-seleccionar                                       |
| :--------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------: |
| ![Fallo al seleccionar lago sin conexión](./aqu-334-android-e66207c7-2026-12-04/01-lago-seleccionado-sin-conexion.png) | ![Botones Reintentar en errores de polígono y estaciones](./aqu-334-android-e66207c7-2026-12-04/02-error-poligono-estaciones-reintentar.png) | ![Lago recuperado sin perder selección](./aqu-334-android-e66207c7-2026-12-04/03-lago-recuperado-sin-perder-seleccion.png) |

> Todas las capturas fueron inspeccionadas visualmente y en sus chunks PNG (`1080x2400`, únicamente `IHDR`, `sBIT`, `sRGB`, `IDAT`, `IEND`), sin metadatos EXIF/tEXt, correos, tokens ni secretos.

## 5. Limitaciones honestas

- **Evento nativo `onDidFailLoadingMap` de MapLibre:** en `emulator-5554`, al reiniciar la app sin conexión (`am force-stop`, sin `pm clear` para preservar sesión/datos), MapLibre Android sirvió el estilo `demotiles.maplibre.org/style.json` desde su caché local previa, por lo que no se disparó `onDidFailLoadingMap` (`No se pudo cargar el mapa. Comprueba tu conexión.`) en el emulador; esa ruta de fallo/remonte (`key={attempt}` y `fitBounds`) queda cubierta por las pruebas automatizadas en Jest ([`LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx) y [`mapRecovery.integration.test.tsx`](../../src/features/map/__tests__/mapRecovery.integration.test.tsx)).
- **Sin dispositivo físico en terreno ni iOS:** la ejecución nativa se realizó en emulador Android `sdk_gphone64_x86_64` (API `37`).
- **Sin Playwright/web ni escrituras a API/BD Kubero:** excluidos por alcance de la tarea.
