# AQU-333 · Posición capturada junto al polígono del lago

**Fecha de verificación:** 4 de diciembre de 2026

**Criterio Linear:** «Un marcador propio y el encuadre muestran captura y polígono.»

## 1. Cambios implementados

- [`src/features/map/domain/geometry.ts`](../../src/features/map/domain/geometry.ts):
  se extrajeron y validaron los helpers puros `capturedLocationFeature` (valida coordenadas WGS-84 finitas y rechaza valores `NaN`, infinitos o fuera de rango) y `lakeWithCaptureBounds` (calcula el rectángulo envolvente combinado del polígono `Polygon`/`MultiPolygon` del lago y el punto capturado).
- [`src/features/map/presentation/LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx):
  - Renderiza el marcador propio `captured-location-marker` (`#2656C7`, radio `9`, borde blanco `3`) sobre la fuente `captured-location`, distinguido visualmente del polígono `selected-lake` (`#006879`), `station-markers` (`#D85A14`) y `estimate-markers` (`#6A42B8`).
  - Encuadra ambos elementos con `<Camera bounds={bounds} />` y `cameraRef.current?.fitBounds(bounds, { padding, duration: 300, easing: 'ease' })` tras el layout del contenedor y la carga del mapa, y re-encuadra al actualizar la ubicación o al llegar el polígono.
  - Cuando el polígono del lago no está disponible (`feature = null`), centra la cámara sobre la captura (`center: [lng, lat], zoom: 13`) tanto por prop declarativa como mediante `cameraRef.current?.easeTo(...)`.
  - Agrega `testID="lake-map-status"` al aviso superpuesto de carga/error.
- [`src/features/observations/presentation/ObservationForm.tsx`](../../src/features/observations/presentation/ObservationForm.tsx):
  muestra la leyenda `'Punto azul: posición capturada. Contorno turquesa: lago seleccionado.'` cuando hay polígono disponible y `'Punto azul: posición capturada. El polígono del lago no está disponible.'` cuando falta geometría.
- [`src/features/observations/presentation/ObservationScreen.tsx`](../../src/features/observations/presentation/ObservationScreen.tsx):
  memoiza `selectedLakeFeature` con `useMemo` para evitar reconstruir la referencia del polígono y re-disparar `fitBounds` en renders no relacionados.
- [`src/infrastructure/http/androidQaFetch.ts`](../../src/infrastructure/http/androidQaFetch.ts):
  dota al lago sintético `Panguipulli (prueba QA)` de un `Polygon` GeoJSON cerrado (`[-72.42, -39.72]` a `[-72.18, -39.58]`) que contiene el punto de prueba (`-39.64, -72.33`).

## 2. Pruebas automatizadas agregadas y actualizadas

- [`src/features/map/__tests__/geometry.test.ts`](../../src/features/map/__tests__/geometry.test.ts): validación de `capturedLocationFeature` (WGS-84 válidas, `NaN`, infinitos y fuera de rango) y cálculo de `lakeWithCaptureBounds` para `Polygon` y `MultiPolygon` (captura interior, exterior suroeste/noreste y polígono nulo).
- [`src/features/map/__tests__/LakeMap.test.tsx`](../../src/features/map/__tests__/LakeMap.test.tsx): estilo distinto de `captured-location-marker`, `fitBounds` al medir el contenedor y actualizar coordenadas dentro y fuera del polígono, descarte seguro de coordenadas inválidas y centrado con `easeTo` cuando falta el polígono.
- [`src/features/map/__tests__/capturedLocationMap.integration.test.tsx`](../../src/features/map/__tests__/capturedLocationMap.integration.test.tsx): integración real `ObservationScreen` -> `ObservationForm` -> `LakeMap` (doble únicamente de `@maplibre/maplibre-react-native` y puertos externos) cubriendo captura inicial, actualización fuera del polígono y recuperación de borrador con llegada posterior del polígono.
- [`src/infrastructure/__tests__/androidQaFetch.test.ts`](../../src/infrastructure/__tests__/androidQaFetch.test.ts): verificación de que `GET /lakes/11111111-1111-4111-8111-111111111111` devuelve un `Polygon` cerrado válido.

## 3. Verificación en emulador Android y limitaciones honestas

### Observado en `emulator-5554`

- **Dispositivo:** `emulator-5554` (`sdk_gphone64_x86_64`, API `37`), sin alterar datos de usuario ni credenciales.
- **Paquete instalado:** `com.aquabloom.mobile` (`versionName=1.0.0`, `versionCode=1`, SHA-256 `59aac925561c511393bcb0c11a8ebb7fa4730f2d6f1d39ad043291fff6ad397c`, correspondiente al build de preview previo `2c03bc9`). El paquete sintético `com.aquabloom.mobile.qa` no está instalado en el emulador.
- **Estado comprobado sin credenciales:**
  - `MapScreen` muestra `Lago Panguipulli`, sus 4 estaciones y el aviso de sesión requerida (`Inicia sesión para consultar las estimaciones de este lago.`).
  - La inyección de ubicación controlada mediante `adb -s emulator-5554 emu geo fix -72.33 -39.64` responde `OK`.
  - El enlace profundo `aquabloom:///lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/observations` redirige correctamente a `Iniciar sesión` por `RequireSession` sin errores ni pérdida de estabilidad.

### Limitaciones honestas

- **Sin compilación de APK nuevo en este entorno:** el SDK local (`%LOCALAPPDATA%\Android\Sdk`) solo dispone de `build-tools`, `emulator`, `licenses`, `platform-tools`, `platforms`, `sources` y `system-images` (sin `ndk` ni `cmake`), y no hay sesión/token de EAS (`EXPO_TOKEN`) disponible para compilar un build `android-qa` o `preview` remoto desde esta terminal.
- **Sin recorrido autenticado de captura en pantalla:** al no contar con credenciales de prueba válidas ni alterar datos de usuario, y al no estar instalado `com.aquabloom.mobile.qa`, no se ejecutó visualmente en Android la captura interactiva dentro de `ObservationScreen` sobre un APK compilado desde este commit.
- **Sin Playwright/web:** las pruebas web y Playwright fueron excluidas por instrucción de la tarea.

### Protocolo para completar la evidencia visual en APK `android-qa`

1. Compilar e instalar el perfil `android-qa` desde el commit final de `demian/sprint-4` (vía workflow `Android Preview (Expo)` o en un entorno con NDK/CMake):
   ```powershell
   adb -s emulator-5554 install -r <ruta-aquabloom-qa.apk>
   ```
2. Fijar ubicación controlada en Panguipulli y abrir el formulario autenticado con la cuenta sintética QA (`franco@example.test` / `fixture-password`):
   ```powershell
   adb -s emulator-5554 emu geo fix -72.33 -39.64
   adb -s emulator-5554 shell am start -W -a android.intent.action.VIEW -d "aquabloom-qa:///lakes/11111111-1111-4111-8111-111111111111/observations" com.aquabloom.mobile.qa
   ```
3. Pulsar `Capturar ubicación`, verificar en pantalla el punto azul junto al contorno turquesa de `Panguipulli (prueba QA)` y repetir moviendo la posición fuera del polígono (`adb -s emulator-5554 emu geo fix -72.55 -39.81` -> `Actualizar ubicación`) para confirmar el re-encuadre conjunto.
