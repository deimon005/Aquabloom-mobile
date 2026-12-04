# AQU-333, AQU-334 y AQU-336 · Verificación nativa de mapa y captura

Este documento reúne el estado verificable, los cambios aplicados, las pruebas
automatizadas y el protocolo ADB reproducible para el grupo de verificación
nativa del Sprint 3 móvil:

- **AQU-333 (`[M3-21]`)**: Verificar la posición capturada junto al lago —
  _«Un marcador propio y el encuadre muestran captura y polígono.»_
- **AQU-334 (`[M3-22]`)**: Probar degradación y recuperación del mapa —
  _«Se muestra el fallo y se puede reintentar sin perder el lago.»_
- **AQU-336 (`[M3-24]`)**: Documentar la prueba nativa de captura —
  _«Repetir M3-13 con el APK y adjuntar a AQU-288 evidencia de reinicio y recuperación.»_

## 1. Cambios y verificaciones reproducibles en esta rama

### AQU-333 · Posición capturada junto al lago

- [`src/features/map/domain/geometry.ts`](../src/features/map/domain/geometry.ts):
  se extrajeron y endurecieron `capturedLocationFeature` (validación WGS-84 y
  descarte seguro de coordenadas no finitas o fuera de rango) y
  `lakeWithCaptureBounds` (cálculo de encuadre combinado que abarca polígono
  del lago y punto capturado).
- [`src/features/map/presentation/LakeMap.tsx`](../src/features/map/presentation/LakeMap.tsx):
  renderiza la capa propia `captured-location-marker` (`#2656C7`, borde blanco,
  distinta de `lake-fill`/`lake-outline`, `station-markers` y
  `estimate-markers`) junto al polígono `selected-lake`, encuadra ambos en
  `<Camera bounds={...}>` y centra en el punto capturado si no hay polígono
  disponible.
- [`src/features/observations/presentation/ObservationForm.tsx`](../src/features/observations/presentation/ObservationForm.tsx):
  mantiene la leyenda `Punto azul: posición capturada. Contorno turquesa: lago seleccionado.`
  cuando hay polígono válido e informa explícitamente si el polígono no está
  disponible sin conexión.
- [`src/infrastructure/http/androidQaFetch.ts`](../src/infrastructure/http/androidQaFetch.ts):
  el fixture sintético `Panguipulli (prueba QA)` ahora expone un `Polygon`
  GeoJSON cerrado (`[-72.42, -39.72]` a `[-72.18, -39.58]`) que envuelve el
  punto GPS de prueba (`-39.64, -72.33`), permitiendo ejercitar AQU-333 y
  AQU-334 en el APK de QA sin depender de backend externo.

### AQU-334 · Degradación y recuperación del mapa

- [`src/features/map/presentation/LakeMap.tsx`](../src/features/map/presentation/LakeMap.tsx):
  ante `onDidFailLoadingMap` muestra `No se pudo cargar el mapa. Comprueba tu conexión.`
  y `Reintentar` dentro de `testID="lake-map-status"`; cada reintento remonta
  `<Map key={attempt}>` conservando `feature`, `bounds`, `stations`,
  `estimates` y `observationLocation`.
- [`src/features/map/__tests__/nativeMapCapture.integration.test.tsx`](../src/features/map/__tests__/nativeMapCapture.integration.test.tsx):
  verifica en integración de componentes (`MapScreen` + `LakeMap` real y
  `ObservationScreen` + `ObservationForm` + `LakeMap` real, con doble únicamente
  del módulo nativo `@maplibre/maplibre-react-native`) que:
  1. El fallo del mapa muestra el aviso y el botón `Reintentar` sin perder el
     lago seleccionado, su polígono, sus estaciones ni `MapInfoSheet`.
  2. Tras reintentar y recibir `onDidFinishLoadingMap`, el aviso desaparece y
     el encuadre del lago sigue intacto.
  3. Un fallo en la consulta del polígono (`useLakeDetail`) permite reintentar
     y recuperar el polígono del mismo lago sin perder la selección.
  4. Un fallo del mapa embebido en `ObservationForm` permite reintentar sin
     perder la nota, la posición capturada ni el polígono.

### AQU-336 · Evidencia de captura nativa (M3-13 / AQU-325 -> AQU-288)

La evidencia de ejecución en Android 16 (API 36) para el recorrido completo
offline de AQU-288 (crear con foto + GPS en modo sin red, detener proceso,
reabrir y recuperar campos/foto/ubicación sin duplicar, editar y eliminar de
forma selectiva) ya está registrada en
[`docs/verificacion-android-franco.md`](../docs/verificacion-android-franco.md)
sobre el APK de QA `7fb2cc2`
([build `30f847f7-66a2-4413-9338-d05d1f95c65e`](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/30f847f7-66a2-4413-9338-d05d1f95c65e)),
junto con las capturas en `docs/evidencia-android-franco/`:

- Guardado completo offline:
  [`aqu-288-guardado-completo.png`](../docs/evidencia-android-franco/aqu-288-guardado-completo.png)
- Recuperación tras cierre y reinicio del proceso:
  [`aqu-288-recuperado-campos.png`](../docs/evidencia-android-franco/aqu-288-recuperado-campos.png)
  y
  [`aqu-288-recuperado-foto.png`](../docs/evidencia-android-franco/aqu-288-recuperado-foto.png)
- Edición sin duplicar y eliminación selectiva:
  [`aqu-288-edicion-sin-duplicado.png`](../docs/evidencia-android-franco/aqu-288-edicion-sin-duplicado.png),
  [`aqu-288-cuadro-eliminado.png`](../docs/evidencia-android-franco/aqu-288-cuadro-eliminado.png),
  [`aqu-288-eliminacion-selectiva.png`](../docs/evidencia-android-franco/aqu-288-eliminacion-selectiva.png)
- Cancelación de reemplazo de fotografía y persistencia tras reinicio:
  [`aqu-288-reemplazo-cancelado.png`](../docs/evidencia-android-franco/aqu-288-reemplazo-cancelado.png)
  y
  [`aqu-288-foto-anterior-reabierta.png`](../docs/evidencia-android-franco/aqu-288-foto-anterior-reabierta.png)

A nivel automatizado en esta rama, la persistencia real en SQLite y archivos de
foto tras cierre/reapertura, la introspección de permisos Android/iOS y el
empaquetado Hermes se verifican con:

```powershell
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm run test
corepack pnpm run test:offline
corepack pnpm run test:capture-config
corepack pnpm run export:android
```

## 2. Estado físico y bloqueo para certificación en APK nuevo

**No se afirma ejecución física en un APK compilado desde el commit de esta
rama.** Estado observado del entorno local durante esta entrega:

- En `emulator-5554` (API 37, `x86_64`) se encuentran instalados únicamente
  artefactos previos:
  - `com.aquabloom.mobile.qa` con SHA-256
    `6ca6d76ddeecd45bb305bda5159df3a26a344609a2a6a7064a50bd80cd12b581`
    (compilación previa de AQU-314, cuyo fixture de lago tenía `geom: {}` sin
    polígono).
  - `com.aquabloom.mobile` con SHA-256
    `bf6b3929f63fe95410bbf0d4162e6bcc78dac2ceb7898fef10dffdd15d2f8743`
    (compilación previa conectada al Gateway real, sin cambios de esta rama ni
    credenciales de prueba en este worktree).
- Este worktree está en una ruta Windows larga con espacio
  (`C:\Users\Jose Jimenez\.t3\worktrees\...`), donde `expo prebuild` + CMake de
  React Native/MapLibre puede exceder el límite de rutas de Windows y además se
  comparte el emulador con otras tareas paralelas.

Por lo tanto, las pruebas unitarias, de integración de componentes, SQLite real,
introspección de permisos y exportación Hermes acreditan el comportamiento del
código en esta rama, pero **no sustituyen** la corrida visual y de sensores
nativos sobre un APK compilado desde este commit.

## 3. Protocolo reproducible para repetir con APK nuevo y adjuntar a AQU-288

1. Compilar e instalar el APK de QA desde el commit final de esta rama (en un
   checkout con ruta corta en Windows o mediante el workflow
   **Android Preview (Expo)** con perfil `android-qa`):

   ```powershell
   $env:CI = 'false'
   $env:EXPO_NO_DOTENV = '1'
   $env:EXPO_PUBLIC_AQUABLOOM_QA = '1'
   corepack pnpm exec expo prebuild --platform android --no-install --clean
   Push-Location android
   .\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=x86_64'
   Pop-Location
   $adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
   & $adb -s emulator-5554 install -r android/app/build/outputs/apk/release/app-release.apk
   ```

2. Ejecutar la automatización segura de ADB para AQU-333, AQU-334 y AQU-336
   (restaura Wi-Fi y datos móviles automáticamente en `finally`):

   ```powershell
   New-Item -ItemType Directory -Force test-results | Out-Null
   powershell -File qa/android-native-map-capture.ps1 `
     -Adb "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" `
     -Serial emulator-5554 `
     -Scenario all `
     -AllowNetworkToggle `
     -EvidenceDir test-results/android-native-map-capture |
     Set-Content -Encoding utf8 test-results/android-native-map-capture.json
   ```

3. Completar la foto sintética de cámara del emulador en el mismo borrador
   offline (cámara virtual -> `Capturar ubicación` -> `Finalizar observación`
   -> `am force-stop com.aquabloom.mobile.qa` -> reabrir con red desactivada)
   y adjuntar el JSON, el SHA-256 del APK, el commit exacto y las capturas de
   `test-results/android-native-map-capture/` en **AQU-288** (referenciando
   **AQU-336**, **AQU-333** y **AQU-334**).
