# AQU-323 · Encuadre del polígono de Lago Panguipulli en Mapa Android

**Fecha de verificación:** 4 de diciembre de 2026

**Resultado:** El polígono real de **Lago Panguipulli** (`8` anillos, `1364` vértices) coincide exactamente con la API desplegada y el mapa nativo Android lo encuadra completamente tanto con la ficha inferior abierta como con la ficha cerrada en `emulator-5554`.

[AQU-323 en Linear](https://linear.app/aquabloom/issue/AQU-323) · Criterio verificado: «El polígono coincide con la API y el mapa lo encuadra».

## 1. Causa raíz y cambio mínimo

Al seleccionar un lago en [MapScreen](../../src/features/map/presentation/MapScreen.tsx), la ficha inferior ([MapInfoSheet](../../src/features/map/presentation/MapInfoSheet.tsx) o [EstimateInfoSheet](../../src/features/map/presentation/EstimateInfoSheet.tsx), `maxHeight: '35%'`) reduce la altura útil de [LakeMap](../../src/features/map/presentation/LakeMap.tsx) (de ~`398 dp` a ~`126 dp` en un dispositivo `411x914 dp`). En `@maplibre/maplibre-react-native` (`MLRNCamera.kt` / `CameraStop.kt`), `<Camera bounds={bounds} />`:

1. Solo ejecuta `setStop` cuando cambia la prop declarativa `stop`, por lo que al abrir o cerrar la ficha sin cambiar `bounds` (o al montar la ficha en el mismo render en que llega el detalle), `getCameraForLatLngBounds` calculaba el zoom con la altura previa del mapa o no re-encuadraba tras el redimensionamiento.
2. Usaba `padding` fijo de `40 dp` en los cuatro lados (`80 dp` verticales), lo que dejaba solo ~`46 dp` útiles en un contenedor de `126 dp`.

### Cambio aplicado

- [`src/features/map/domain/geometry.ts`](../../src/features/map/domain/geometry.ts): se añadió el helper puro `mapBoundsPadding(viewport)` que escala el padding al tamaño del contenedor (`12 %` vertical, `10 %` horizontal, acotado entre `8 dp` y `40 dp`).
- [`src/features/map/presentation/LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx): `LakeMap` mide su contenedor mediante `onLayout`, aplica el padding adaptado y re-encuadra `bounds` con `cameraRef.current?.fitBounds(bounds, { padding, duration: 300, easing: 'ease' })` vía `requestAnimationFrame` cuando `status === 'ready'` y cambian `bounds`, `padding` o las dimensiones del mapa.
- Pruebas de regresión focalizadas en [`src/features/map/__tests__/geometry.test.ts`](../../src/features/map/__tests__/geometry.test.ts) y [`src/features/map/__tests__/LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx).

## 2. Metodología

1. **Sincronización previa de rama:** se comprobó que el PR #15 de AQU-322 ya estaba fusionado en `deimon005/main` (`a03bd8a`) y se sincronizó `demian/sprint-4` con `git merge --ff-only deimon005/main`.
2. **Contraste directo contra la API real:** se consultaron `GET /lakes/e8ed7889-d7f1-587a-84d0-ee1710418947` y `GET /lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/stations` en `https://api-aquabloom-sur.inf.uct.cl/api/v1` ejecutando `fetchLakeDetail`, `fetchStations`, `lakeFeature`, `lakeBounds`, `stationFeatures` y `mapBoundsPadding`.
3. **Verificación de código y bundle:** se ejecutaron `format:check`, `eslint src scripts qa`, `tsc --noEmit`, Jest completo, pruebas SQLite (`test:offline`), configuración de captura (`test:capture-config`), contratos OpenAPI (`test:contracts`), sonda (`test:smoke`) y `export:android`.
4. **Build y prueba nativa Android:** se compiló el commit del cambio (`2c03bc996bcd2a9acfb196126156f41be0430df9`) en EAS con perfil `preview`, se instaló sobre `emulator-5554` mediante `adb -s emulator-5554 install -r` sin borrar datos, se comprobó la huella SHA-256 en el dispositivo y se capturó el polígono con ficha abierta, ficha cerrada y reapertura desde estación.

## 3. Coordenadas, geometría y SHAs observados

### Geometría y límites de Lago Panguipulli (API real)

| Dato                                          | Valor observado                                                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Endpoint detalle                              | `https://api-aquabloom-sur.inf.uct.cl/api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947` |
| UUID                                          | `e8ed7889-d7f1-587a-84d0-ee1710418947`                                                   |
| Tipo GeoJSON                                  | `Polygon`                                                                                |
| Anillos / vértices (API y `lakeFeature`)      | `8` anillos, `1364` vértices (`exactGeomEqual: true`)                                    |
| Primer / último punto del anillo exterior     | `[-72.31227859167393, -39.69071383483288]`                                               |
| `lakeBounds` `[west, south, east, north]`     | `[-72.3507461589162, -39.84166943891911, -72.08338151150703, -39.61672472888423]`        |
| Padding aplicado (ficha abierta `411x126 dp`) | `{ top: 15, right: 40, bottom: 15, left: 40 }`                                           |
| Padding aplicado (ficha cerrada `411x398 dp`) | `{ top: 40, right: 40, bottom: 40, left: 40 }`                                           |

### Estaciones mostradas en el mapa (`4` válidas)

| Estación                              | ID                                     | Coordenadas `[lng, lat]`       |
| ------------------------------------- | -------------------------------------- | ------------------------------ |
| LAGO PANGUIPULLI EN CENTRO DEL LAGO   | `0ff85ef8-3679-5594-9932-0f43156b51dc` | `[-72.17777778, -39.74888889]` |
| LAGO PANGUIPULLI EN BAHIA PANGUIPULLI | `87a818dc-a28d-5837-afd3-001424163e56` | `[-72.31277778, -39.6525]`     |
| LAGO PANGUIPULLI EN BAHIA CHOSHUENCO  | `a1ad8ede-d575-576d-9b9c-79c83316f85a` | `[-72.10722222, -39.83222222]` |
| LAGO PANGUIPULLI CENTRO               | `ff90a805-1ba2-5f82-8d1e-353567cb872d` | `[-72.24166667, -39.67888889]` |

### Trazabilidad de commits, EAS y APK

| Dato                                            | Valor                                                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit base sincronizado desde `deimon005/main` | `a03bd8a` (merge PR #15)                                                                                                                                                               |
| Commit de código compilado en EAS               | `2c03bc996bcd2a9acfb196126156f41be0430df9`                                                                                                                                             |
| ID de build EAS (`preview`)                     | `5a973730-c5bb-4b6c-8688-6cc6630978b7`                                                                                                                                                 |
| Artefacto EAS                                   | `https://expo.dev/artifacts/eas/JPY8nRkPlZDS4VIiqq9mXl0Dc7P4bBPyoY5uLTdQhyg.apk`                                                                                                       |
| Archivo local descargado                        | `AquaBloom-Sprint4-preview-2c03bc9-5a973730.apk` (`151.082.068` bytes)                                                                                                                 |
| SHA-256 local y en `emulator-5554`              | `59AAC925561C511393BCB0C11A8EBB7FA4730F2D6F1D39AD043291FFF6AD397C`                                                                                                                     |
| Emulador y paquete                              | `emulator-5554` (`sdk_gphone64_x86_64`, `1080x2400`, `420 dpi`), `com.aquabloom.mobile` (`firstInstallTime=2026-12-04 00:25:02`, actualización `2026-12-04 01:38:15` sin borrar datos) |

## 4. Evidencia visual en `emulator-5554`

- **Ficha abierta al seleccionar Lago Panguipulli:** el polígono completo (extremos norte y sur, brazos oeste/este, islas interiores y 4 estaciones) queda encuadrado dentro del área visible sobre la ficha sin recortes.
- **Ficha cerrada:** al pulsar `Cerrar ficha`, el mapa re-encuadra suavemente el polígono para aprovechar la altura completa disponible.
- **Reapertura desde estación:** al seleccionar `LAGO PANGUIPULLI EN CENTRO DEL LAGO` tras cerrar la ficha, el mapa vuelve a re-encuadrar el polígono completo sin recortes.

![Polígono de Lago Panguipulli encuadrado con ficha abierta en emulator-5554](./aqu-323-panguipulli-con-ficha-2026-12-04.png)

![Polígono de Lago Panguipulli encuadrado al cerrar ficha en emulator-5554](./aqu-323-panguipulli-sin-ficha-2026-12-04.png)

## 5. Comprobaciones automatizadas ejecutadas sobre `2c03bc9`

- `npm.cmd run format:check`: aprobado.
- `.\node_modules\.bin\eslint.cmd src scripts qa`: aprobado sin errores ni advertencias.
- `.\node_modules\.bin\tsc.cmd --noEmit`: aprobado sin errores.
- `npm.cmd test`: **56 suites aprobadas, 408 pruebas aprobadas** (incluidas las pruebas de regresión en `geometry.test.ts` y `LakeMap.test.tsx`).
- `npm.cmd run test:offline`: 29 casos aprobados.
- `npm.cmd run test:capture-config`: 2 casos aprobados.
- `npm.cmd run test:contracts`: ambos contratos OpenAPI sincronizados.
- `npm.cmd run test:smoke`: 3 casos aprobados.
- `npm.cmd run export:android`: exportación JavaScript Android correcta (`_expo/static/js/android/entry-bebe130285bff6c583c7d03e9d45f808.hbc`, `4.9 MB`).

## 6. Limitaciones honestas

- **Dispositivos y plataforma:** la verificación nativa se realizó en el emulador Android `emulator-5554` (`sdk_gphone64_x86_64`, `1080x2400`, `420 dpi`); no se ejecutó en dispositivos físicos ni en iOS.
- **Alcance del recorrido en Mapa:** la prueba visual en `emulator-5554` cubrió el flujo público de Mapa (selección de `Lago Panguipulli` con ficha abierta, cierre de ficha y reapertura desde estación). No se ejercitó en vivo en el emulador la ficha de estimaciones autenticado (`EstimateInfoSheet`) ni el mapa embebido de [ObservationForm](../../src/features/observations/presentation/ObservationForm.tsx), aunque ambos reutilizan el mismo componente `LakeMap`.
- **Pruebas web / Playwright y dependencia local de `e2e`:** las pruebas Playwright fueron excluidas por indicación de la tarea y el `node_modules` local no incluye `@axe-core/playwright`, por lo que `eslint .` y `tsc --noEmit -p tsconfig.e2e.json` fallan únicamente en `e2e/accessibility.spec.ts` si se ejecutan sobre `e2e/`; `eslint src scripts qa` y `tsc --noEmit` aprobaron sin errores.
- **Gestor de paquetes:** `pnpm` no estaba en `PATH`, por lo que se usaron `npm.cmd run`, `node`, `npx.cmd` y `node_modules\.bin`.
- **Commit posterior de documentación:** este informe y las dos capturas PNG se agregan en un commit posterior sobre `2c03bc9` (commit compilado en el APK verificado), sin cambios en `src/`, `app.json`, `app.config.js`, `eas.json` ni `package.json`.
