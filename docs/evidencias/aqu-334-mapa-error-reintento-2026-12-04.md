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

## 4. Limitaciones honestas

- **Verificación nativa en Android:** pendiente de ejecución sobre un APK compilado que incluya este commit (en curso de evaluación/compilación); los eventos nativos de MapLibre (`onDidFailLoadingMap`, `onDidFinishLoadingMap` y `Camera.fitBounds`) están verificados en Jest con doble de `@maplibre/maplibre-react-native` y temporizadores simulados para `requestAnimationFrame`.
- **Sin Playwright/web ni API/BD Kubero:** excluidos por alcance de la tarea.
