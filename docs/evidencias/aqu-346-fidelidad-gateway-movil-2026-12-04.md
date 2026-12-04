# AQU-346 · Auditoría móvil, correcciones de fidelidad (UUID, coordenadas, valor y unidad) y pruebas

**Fecha de preparación:** 2026-12-04  
**Repositorio y rama:** `C:\Users\deimo\Documents\ChatGPT\aquabloom\Aquabloom-mobile`, rama `demian/sprint-4` (sincronizada por _fast-forward_ con `deimon005/main` en [`9ca7a84`](https://github.com/deimon005/Aquabloom-mobile/commit/9ca7a8417e8c5c462a0cdff23d10562b34fc28b5) tras la fusión de PR #32, preservando `stash@{0}`, `stash@{1}` y el borrador de `AQU-360`).

> **Estado respecto al criterio real:** **NO SE DECLARA CUMPLIDO EL CRITERIO REAL EN VIVO.**  
> En esta preparación no se consultó ni modificó la API/BD Kubero, ni se ejecutaron pruebas web/Playwright ni emulador Android. Todas las pruebas ejecutadas aquí usan fixtures locales y dobles HTTP (`createHttpClient` + `fetcher` simulado). La verificación final con resultado real del Gateway en marcador y ficha requiere un build que incluya estas correcciones y contraste directo en vivo.

---

## 1. Inspección de PR #32 y estado Git previo

- **Estado previo y sincronización por fast-forward:** `demian/sprint-4` partió alineada con [`572f7a0`](https://github.com/deimon005/Aquabloom-mobile/commit/572f7a0461f54a78fef380c9dcdad076b1632604) (`test(observations): add AQU-336 restart recovery integration test and evidence`). Tras verificar mediante GitHub API que [PR #32](https://github.com/deimon005/Aquabloom-mobile/pull/32) fue fusionado en `deimon005/main` ([`9ca7a84`](https://github.com/deimon005/Aquabloom-mobile/commit/9ca7a8417e8c5c462a0cdff23d10562b34fc28b5), incluyendo también [PR #31](https://github.com/deimon005/Aquabloom-mobile/pull/31)) y sin PRs abiertos en `demian/sprint-4`, se actualizó la rama por `git merge --ff-only deimon005/main` hasta `9ca7a84`.
- **Preservación de trabajo concurrente:**
  - `stash@{0}` (`preserve-unrelated-aqu-347-359-360-regresion-2026-12-04`) intacto.
  - `stash@{1}` (`backup-demian-sprint-2-cierre-before-aqu-322-20261204`) intacto.
  - [`docs/evidencias/aqu-360-cierre-sprint4-demian-borrador-2026-12-04.md`](./aqu-360-cierre-sprint4-demian-borrador-2026-12-04.md) intacto sin seguimiento ni modificaciones.

---

## 2. Auditoría de implementación móvil (`AQU-346`) y hallazgos corregidos

Criterio auditado: **UUID, coordenadas, valor y unidad coinciden con resultado real del Gateway, marcador y ficha.**

### 2.1 Brechas detectadas en el código base (`572f7a0`)

1. **`EstimateInfoSheet` (ficha del marcador en mapa) omitía las coordenadas:**
   - [`EstimateInfoSheet.tsx`](../../src/features/map/presentation/EstimateInfoSheet.tsx) mostraba `Identificador: {estimate.id}` y `Resultado: {estimate.value} {estimate.unit} · {estimate.variable}`, pero **no mostraba `Coordenadas`** al abrir la ficha desde un marcador del mapa.
2. **Validación divergente de coordenadas entre marcador y ficha:**
   - `hasEstimateCoordinates` en [`scientificPresentation.ts`](../../src/features/scientific/presentation/scientificPresentation.ts) solo comprobaba `!= null`, mientras `estimateFeatures` en [`geometry.ts`](../../src/features/map/domain/geometry.ts) exige coordenadas numéricas finitas dentro del rango WGS-84 (`[-90, 90]` y `[-180, 180]`). Un registro con `NaN`, `Infinity` o fuera de rango podía considerarse con coordenadas en la UI aunque fuera omitido del mapa.
3. **Comparación sensible a mayúsculas/minúsculas de UUID en mapa:**
   - `parseLakeEstimates`, `estimateFeatures` y `EstimateScreen` normalizan/comparan UUID con `.toLowerCase()`, pero [`MapScreen.tsx`](../../src/features/map/presentation/MapScreen.tsx) comparaba `selection.id === estimate.id`, `estimate.lake_id === selectedId`, `station.id === selection.id` y `station.lake_id === selectedId` con `===` estricto, y [`LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx) comparaba `item.properties.id === id` con `===` estricto en `onPress`. Si un UUID llegaba con distinto casing entre capa GeoJSON, evento nativo o estado seleccionado, el marcador no abría la ficha.
4. **Visibilidad de UUID y coordenadas en la lista (`EstimatesScreen`):**
   - [`EstimatesScreen.tsx`](../../src/features/scientific/presentation/EstimatesScreen.tsx) mostraba `Valor` y `Unidad`, pero omitía `Identificador` (UUID del resultado) y `Coordenadas` cuando sí existían coordenadas válidas.

### 2.2 Correcciones implementadas

- [`src/features/scientific/presentation/scientificPresentation.ts`](../../src/features/scientific/presentation/scientificPresentation.ts): `hasEstimateCoordinates` valida números finitos en rango WGS-84 (`[-90, 90]`, `[-180, 180]`, seguro para `0, 0`); se agrega el helper compartido `formatEstimateCoordinates`.
- [`src/features/map/presentation/EstimateInfoSheet.tsx`](../../src/features/map/presentation/EstimateInfoSheet.tsx): agrega `Coordenadas: {formatEstimateCoordinates(estimate)}` manteniendo `Identificador: {estimate.id}`, `Resultado: {estimate.value} {estimate.unit} · {estimate.variable}` y el enlace al detalle trazable.
- [`src/features/scientific/presentation/EstimateDetail.tsx`](../../src/features/scientific/presentation/EstimateDetail.tsx): reutiliza `formatEstimateCoordinates(estimate)` sin duplicar formato.
- [`src/features/scientific/presentation/EstimatesScreen.tsx`](../../src/features/scientific/presentation/EstimatesScreen.tsx): muestra `Identificador: {estimate.id}` y `Coordenadas: {formatEstimateCoordinates(estimate)}` cuando hay coordenadas válidas (conservando `Sin coordenadas para mostrar en el mapa.` cuando faltan).
- [`src/features/map/presentation/MapScreen.tsx`](../../src/features/map/presentation/MapScreen.tsx) y [`src/features/map/presentation/LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx): unifican comparaciones UUID con `.toLowerCase()` entre marcador, evento `onPress` y selección de ficha.

---

## 3. Contraste con evidencia local existente (APK `e3404c4a` / `dfabc4d`)

En las evidencias locales ya existentes de `e3404c4a` ([`regresion-android-e3404c4a-2026-12-04.md`](./regresion-android-e3404c4a-2026-12-04.md) y [`aqu-359-verificacion-real-2026-12-04.md`](./aqu-359-verificacion-real-2026-12-04.md)):

- **Catálogo / lista ([`10-estimaciones-laguna-norte.png`](./regresion-android-e3404c4a-2026-12-04/10-estimaciones-laguna-norte.png)):** `Lago: 083fa46b-b996-5dbc-9a31-57cbabe64835`, punto `DEMO-N-02`, `Valor: 11.8 ug/L`.
- **Ficha trazable ([`11-detalle-estimacion.png`](./regresion-android-e3404c4a-2026-12-04/11-detalle-estimacion.png)):** `Resultado: 0a4bd6d3-425b-581f-9c3e-6217f9b26032`, `Lago: 083fa46b-b996-5dbc-9a31-57cbabe64835`, `Coordenadas: -38.695, -72.59`, `Variable: chl_a`, `Valor: 11.8`, `Unidad: ug/L`.
- **Mapa ([`09-mapa-principal.png`](./regresion-android-e3404c4a-2026-12-04/09-mapa-principal.png)):** muestra los dos marcadores morados de estimación sobre `Demo APK - Laguna Norte`, **pero** con la ficha del lago (`MapInfoSheet`) abierta, sin captura de `EstimateInfoSheet` abierta al tocar un marcador y sobre el build `e3404c4a` previo a la adición de `Coordenadas` en `EstimateInfoSheet`.

Por ello, la evidencia local previa confirma parcialmente la coincidencia en lista y detalle trazable para `DEMO-N-02` en `e3404c4a`, pero **no** acredita el criterio completo con `EstimateInfoSheet` corregida ni sustituye la comparación directa frente al resultado real del Gateway en un build posterior.

---

## 4. Pruebas móviles añadidas y verificaciones ejecutadas

### 4.1 Pruebas añadidas o ampliadas

- [`src/features/scientific/__tests__/estimateFidelity.integration.test.tsx`](../../src/features/scientific/__tests__/estimateFidelity.integration.test.tsx): prueba de integración end-to-end con `createHttpClient`, `createAppQueryClient`, `AuthProvider`, `catalogCache`, `MapScreen`, `LakeMap`, `EstimateInfoSheet`, `EstimatesScreen` y `EstimateScreen`/`EstimateDetail` (incluyendo modo offline y casos borde: UUID con casing mixto, `0, 0` / valor `0`, coordenadas negativas y ausencia de coordenadas sin inventar `(0, 0)`).
- [`src/features/map/__tests__/MapScreen.test.tsx`](../../src/features/map/__tests__/MapScreen.test.tsx): verifica `Coordenadas` en `EstimateInfoSheet` y selección insensible a mayúsculas de UUID.
- [`src/features/map/__tests__/LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx): verifica `onPress` sobre marcador de estimación con UUID en mayúsculas/minúsculas.
- [`src/features/scientific/__tests__/scientificScreens.test.tsx`](../../src/features/scientific/__tests__/scientificScreens.test.tsx): verifica `Identificador`, `Coordenadas: 0, 0` y `Valor: 0 ug/L` en `EstimatesScreen`.
- [`src/features/scientific/__tests__/scientificSource.test.ts`](../../src/features/scientific/__tests__/scientificSource.test.ts): verifica `hasEstimateCoordinates` y `formatEstimateCoordinates` en casos válidos (`-38.695, -72.59`, `0, 0`) e inválidos (`null`, `undefined`, `NaN`, `Infinity`, `91`, `-181`).

### 4.2 Resultados de comandos ejecutados tras la sincronización sobre `9ca7a84`

| Verificación                        | Comando                                                                                                                      | Salida | Resultado observado                                                                                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato Prettier (archivos AQU-346) | `.\node_modules\.bin\prettier.cmd --check ...`                                                                               | `0`    | `All matched files use Prettier code style!`                                                                                                                                |
| ESLint móvil                        | `.\node_modules\.bin\eslint.cmd --max-warnings=0 src scripts qa app.config.js eslint.config.js jest.config.js jest.setup.js` | `0`    | `0` errores, `0` advertencias (`e2e/` excluido por alcance sin Playwright)                                                                                                  |
| TypeScript móvil                    | `.\node_modules\.bin\tsc.cmd --noEmit`                                                                                       | `0`    | `0` errores                                                                                                                                                                 |
| Contratos OpenAPI                   | `npm.cmd run test:contracts`                                                                                                 | `0`    | `contracts/openapi.json` y `contracts/scientific.proposal.openapi.json` sincronizados                                                                                       |
| Persistencia offline SQLite         | `npm.cmd run test:offline`                                                                                                   | `0`    | **35 pruebas aprobadas (35/35)**                                                                                                                                            |
| Configuración de captura            | `npm.cmd run test:capture-config`                                                                                            | `0`    | **2 pruebas aprobadas (2/2)**                                                                                                                                               |
| Smoke HTTP local                    | `npm.cmd run test:smoke`                                                                                                     | `0`    | **3 pruebas aprobadas (3/3)** contra servidor local de pruebas (sin Kubero)                                                                                                 |
| Suite completa Jest móvil           | `npm.cmd test`                                                                                                               | `0`    | **65 suites aprobadas (65/65), 517 pruebas aprobadas (517/517)** (primera corrida en frío excedió 5000 ms en `ObservationScreen.test.tsx`; en re-ejecución aprobaron todas) |

---

## 5. Pendientes para cerrar AQU-346

1. **Contraste real con payload del Gateway Kubero y verificación nativa de marcador/ficha:** el payload real del Gateway no está disponible en estas pruebas basadas en fixtures ni se verificó nativamente el marcador ni la ficha (`EstimateInfoSheet` / `EstimateDetail`) sobre un APK compilado con estos cambios. Falta validar en vivo sobre `https://api-aquabloom-sur.inf.uct.cl/api/v1` (y en build Android) que UUID, coordenadas, valor y unidad de un resultado real del Gateway coinciden exactamente con el marcador en `LakeMap`, la ficha `EstimateInfoSheet` al tocar dicho marcador, la tarjeta en `EstimatesScreen` y `EstimateDetail`.

---

## 6. Seguimiento post-PR #34: accesibilidad de marcadores de estimación y endurecimiento de `onPress`

**Base sincronizada:** `demian/sprint-4` sincronizada por _fast-forward_ con `deimon005/main` en [`22a4ed2`](https://github.com/deimon005/Aquabloom-mobile/commit/22a4ed2bacd3cf0a2e5478971c49bd2365eb2922) (merge de [PR #34](https://github.com/deimon005/Aquabloom-mobile/pull/34)).

### 6.1 Cambios de seguimiento incluidos

- [`src/features/map/presentation/MapScreen.tsx`](../../src/features/map/presentation/MapScreen.tsx):
  - Expone controles accesibles (`AppButton` con `accessibilityLabel="Seleccionar estimación ${pointId}"` y etiqueta visible `Estimación: ${pointId}`) en la barra horizontal del mapa solo para estimaciones del lago seleccionado con coordenadas WGS-84 válidas, sesión autenticada, fuente científica habilitada y consulta sin error ni carga pendiente (`!estimates.isPending`), preservando los botones de estaciones.
  - Mantiene ocultos los marcadores y limpia `selectedEstimate` ante pérdida de sesión, error científico o fuente `disabled`.
- [`src/features/map/presentation/LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx):
  - Extrae `matchPressedFeatureId` para manejar de forma defensiva eventos `onPress` parciales o malformados de `GeoJSONSource` (`stopPropagation` opcional, `nativeEvent.features` opcional/no arreglo, elementos sin `properties.id`, respaldo en `feature.id` y normalización `trim().toLowerCase()`), devolviendo el UUID canónico de `stations` o `estimates`.
- Pruebas actualizadas:
  - [`src/features/map/__tests__/LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx): prueba defensiva de `onPress` parcial/malformado para lago, estaciones y estimaciones (+1 prueba).
  - [`src/features/map/__tests__/MapScreen.test.tsx`](../../src/features/map/__tests__/MapScreen.test.tsx): verificación de controles accesibles solo para estimaciones válidas con coordenadas y limpieza/ocultamiento al perder sesión, fallar la consulta o deshabilitar fuente científica (+2 pruebas).
  - [`src/features/scientific/__tests__/estimateFidelity.integration.test.tsx`](../../src/features/scientific/__tests__/estimateFidelity.integration.test.tsx): selección accesible desde `MapScreen` para `DEMO-ZERO-01` `(0, 0)` / `0 mg/m³` y exclusión de botón para `DEMO-SIN-COORD`.

### 6.2 Verificaciones ejecutadas sobre `22a4ed2` + cambios locales

| Verificación                         | Comando                                                                                                                      | Salida | Resultado observado                                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato Prettier (archivos editados) | `.\node_modules\.bin\prettier.cmd --check ...`                                                                               | `0`    | `All matched files use Prettier code style!`                                                                                                                      |
| ESLint móvil                         | `.\node_modules\.bin\eslint.cmd --max-warnings=0 src scripts qa app.config.js eslint.config.js jest.config.js jest.setup.js` | `0`    | `0` errores, `0` advertencias (`e2e/` excluido por alcance sin Playwright)                                                                                        |
| TypeScript móvil                     | `.\node_modules\.bin\tsc.cmd --noEmit`                                                                                       | `0`    | `0` errores                                                                                                                                                       |
| Contratos OpenAPI                    | `npm.cmd run test:contracts`                                                                                                 | `0`    | `contracts/openapi.json` y `contracts/scientific.proposal.openapi.json` sincronizados                                                                             |
| Persistencia offline SQLite          | `npm.cmd run test:offline`                                                                                                   | `0`    | **35 pruebas aprobadas (35/35)**                                                                                                                                  |
| Configuración de captura             | `npm.cmd run test:capture-config`                                                                                            | `0`    | **2 pruebas aprobadas (2/2)**                                                                                                                                     |
| Smoke HTTP local                     | `npm.cmd run test:smoke`                                                                                                     | `0`    | **3 pruebas aprobadas (3/3)** contra servidor local de pruebas                                                                                                    |
| Suite completa Jest móvil            | `npm.cmd test`                                                                                                               | `0`    | **65 suites aprobadas (65/65), 520 pruebas aprobadas (520/520)** (en corrida aislada tras timeout en frío inicial de `MapScreen.test.tsx` durante carga paralela) |

### 6.3 Limitaciones explícitas pendientes (Android real y entorno en vivo)

- **Sin prueba en Android real ni emulador sobre estos cambios:** las pruebas anteriores validan componentes y dobles de MapLibre/HTTP en Jest; no se compiló un nuevo APK ni se probó TalkBack, accesibilidad táctil o toque nativo de capas MapLibre en dispositivo Android físico ni emulador sobre el código posterior a `22a4ed2` (tampoco se intervino el build APK en curso).
- **Sin consulta ni mutación en Kubero/BD ni Playwright/web:** las respuestas científicas probadas corresponden a fixtures y dobles locales; continúa pendiente el contraste en vivo frente al Gateway Kubero y sobre el APK final de `main`.
