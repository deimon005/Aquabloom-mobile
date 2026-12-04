# AQU-333 · Evidencia visual en emulador Android (`APK 98ee5ec2`)

**Fecha de documentación:** 2026-12-04  
**Criterio Linear ([`AQU-333`](https://linear.app/aquabloom/issue/AQU-333)):** «Un marcador propio y el encuadre muestran captura y polígono.»  
**Relación con evidencia previa:** complementa [`aqu-333-posicion-capturada-2026-12-04.md`](./aqu-333-posicion-capturada-2026-12-04.md), donde quedaron registrados el código implementado, las pruebas automatizadas y la verificación inicial sin recorrido autenticado sobre el APK anterior `2c03bc9`.

---

## 1. Artefacto APK, commit y dispositivo verificado

| Dato                                                            | Valor verificado                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repositorio                                                     | `deimon005/Aquabloom-mobile`                                                                                                                                                                                                                                                                 |
| Commit compilado en el APK                                      | [`6c89c1a91d3e23e8f1b8927504a6fb6ede0c046f`](https://github.com/deimon005/Aquabloom-mobile/commit/6c89c1a91d3e23e8f1b8927504a6fb6ede0c046f) (`main`, merge PR #21 con [`d1cc4c6`](https://github.com/deimon005/Aquabloom-mobile/commit/d1cc4c6be3b974fbd164c7f06122cbcb98116aad) de AQU-333) |
| Build EAS                                                       | Perfil `preview`, prefijo `98ee5ec2`                                                                                                                                                                                                                                                         |
| Archivo APK local                                               | `AquaBloom-main-preview-6c89c1a-98ee5ec2.apk` (`151.083.308` bytes)                                                                                                                                                                                                                          |
| Paquete y versión en Android                                    | `com.aquabloom.mobile` (`versionName=1.0.0`, `versionCode=1`, `minSdk=24`, `targetSdk=36`)                                                                                                                                                                                                   |
| SHA-256 del APK (archivo local y `base.apk` en `emulator-5554`) | `5D4E6A7BD59BACE8BD95CBE0402ABD79A584A70A40F7ADAE92F8B440DB882F42`                                                                                                                                                                                                                           |
| Emulador                                                        | `emulator-5554` (`sdk_gphone64_x86_64`, Android `17`, API `37`, `1080x2400`)                                                                                                                                                                                                                 |

> La coincidencia exacta de SHA-256 (`5d4e6a7bd59bace8bd95cbe0402abd79a584a70a40f7adae92f8b440db882f42`) se verificó tanto en el APK descargado como en `/data/app/~~tK6-q_qKvlAMCIYoz2lHJg==/com.aquabloom.mobile-xTqF1VJVh5XG2SwjBtxkWg==/base.apk` dentro de `emulator-5554` (`lastUpdateTime=2026-12-04 04:04:12`).

---

## 2. Método de ubicación GPS simulada y restauración de proveedores

1. **Captura en la app:** en [`ObservationForm.tsx`](../../src/features/observations/presentation/ObservationForm.tsx) y [`captureServices.ts`](../../src/features/observations/data/captureServices.ts), pulsar `Capturar ubicación` o `Actualizar ubicación` solicita permiso en primer plano y ejecuta `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })` (`expo-location`), sin rastreo en segundo plano ni coordenadas fijas inventadas.
2. **Inyección de posición controlada en `emulator-5554`:** se simularon coordenadas GPS en el emulador sobre los proveedores `gps` (`Android Studio Emulator GPS`) y `fused` (`com.google.android.gms/.../FusedLocationService`) para probar dos escenarios:
   - **Dentro del polígono del lago:** `-39.710, -72.230` (mostrada en pantalla con precisión `100.0 m`).
   - **Fuera del polígono del lago:** `-39.810, -72.549998` (registrada en `dumpsys location` tanto en `gps` como en `fused` con `hAcc=47.0644`, mostrada en pantalla con precisión `47.1 m`).
3. **Restauración de _test providers_:** en `dumpsys location` consta la adición y posterior remoción de los _mock provider overrides_ usados durante la prueba (`network` añadido a las `05:38:31.028` / `05:38:48.337` y removido a las `05:41:18.310`; `fused` añadido a las `05:41:57.840` y removido a las `05:42:49.801`). Tras finalizar la prueba, `cmd location is-location-enabled` devuelve `true` y los proveedores estándar `gps` y `fused` quedan activos sin overrides de prueba pendientes.
4. **Borrador local QA sin envío:** la corrida de validación QA en `emulator-5554` incluyó guardado como borrador local simulado para AQU-333 sin envío al servidor ni escritura en API/BD de Kubero.

---

## 3. Evidencia visual verificada (inspeccionada sin PII ni secretos)

Antes de copiar las capturas desde el directorio temporal de trabajo al repositorio, se inspeccionaron visualmente y en sus propiedades PNG (`1080×2400`, `RGBA`, únicamente chunk `srgb`, sin metadatos EXIF ni rutas): no contienen correos, nombres de usuario, tokens, claves, notificaciones personales ni datos sensibles.

### 3.1 Punto azul dentro del polígono (`-39.710, -72.230`)

- **Archivo:** [`aqu-333-android-punto-dentro-2026-12-04.png`](./aqu-333-android-punto-dentro-2026-12-04.png)
- **Observado en pantalla (`Observación de terreno`):**
  - Coordenadas mostradas: `Latitud: -39.710000 · Longitud: -72.230000 · Precisión: 100.0 m`.
  - Leyenda visible: `Punto azul: posición capturada. Contorno turquesa: lago seleccionado.`
  - Mapa MapLibre con atribución visible, contorno turquesa del lago seleccionado y marcador circular azul con borde blanco (`captured-location-marker`) ubicado **dentro** del polígono del lago, con el botón `Actualizar ubicación` debajo.

![Punto azul capturado en -39.710, -72.230 dentro del polígono del lago en emulator-5554](./aqu-333-android-punto-dentro-2026-12-04.png)

### 3.2 Punto azul fuera del polígono y re-encuadre conjunto (`-39.810, -72.549998`)

- **Archivo:** [`aqu-333-android-punto-fuera-2026-12-04.png`](./aqu-333-android-punto-fuera-2026-12-04.png)
- **Observado en pantalla (`Observación de terreno`):**
  - Coordenadas mostradas: `Latitud: -39.810000 · Longitud: -72.549998 · Precisión: 47.1 m`.
  - Leyenda visible: `Punto azul: posición capturada. Contorno turquesa: lago seleccionado.`
  - Mapa MapLibre re-encuadrado mediante [`lakeWithCaptureBounds`](../../src/features/map/domain/geometry.ts) y [`LakeMap.tsx`](../../src/features/map/presentation/LakeMap.tsx) mostrando simultáneamente el polígono completo del lago y el punto azul al suroeste, **fuera** del contorno turquesa, sin recortar ninguno de los dos elementos.

![Punto azul actualizado en -39.810, -72.549998 fuera del polígono con encuadre conjunto en emulator-5554](./aqu-333-android-punto-fuera-2026-12-04.png)

---

## 4. Límites honestos

1. **Emulador con GPS simulado, no dispositivo físico en terreno:** la validación se ejecutó en `emulator-5554` (`sdk_gphone64_x86_64`, API `37`) mediante coordenadas simuladas; no cubre comportamiento de hardware GNSS en teléfono físico ni iOS.
2. **Solo borrador local QA sin envío:** el flujo validado mantuvo el registro en borrador local QA sin envío a la API ni a la base de datos de Kubero. Las capturas archivadas aquí documentan los dos estados del mapa dentro de `Observación de terreno` (punto dentro y punto fuera del polígono).
3. **Alcance del APK `98ee5ec2` (`6c89c1a`):** este build contiene el código integrado de AQU-333 en `main`, pero es anterior a commits y trabajos posteriores en el repositorio (`ea1600f` AQU-357, `dfabc4d` AQU-345 y cambios locales de AQU-334, AQU-359, AQU-360 y AQU-347).
4. **Exclusiones intencionales de esta documentación:** no se modificaron archivos de código ni evidencias previas, no se realizaron pruebas contra API/BD Kubero ni Playwright/web, y no se ejecutaron `git add`, `git commit`, `git push` ni `git checkout` para preservar el árbol de trabajo concurrente.
