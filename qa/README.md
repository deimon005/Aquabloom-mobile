# QA de AquaBloom Mobile

Esta carpeta reúne las instrucciones y la matriz de pruebas para revisar el
proyecto. Las pruebas de cada módulo están junto al código en `__tests__`.
Los recorridos en navegador están en `e2e/` y las pruebas contra SQLite
están en `scripts/`.

## Reproducir la revisión

Usa Node 24 y pnpm 11.5.0. Ejecuta desde la raíz del repositorio.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm run qa
pnpm run test:coverage
pnpm run export:android
```

`pnpm run qa` revisa formato, ESLint y TypeScript. Luego ejecuta Jest,
SQLite, configuración de permisos, sincronía OpenAPI, las pruebas de la
sonda de preview y los recorridos web. Usa datos de prueba y no requiere
credenciales, el servidor desplegado ni un emulador. Cada comando falla
con código distinto de cero si encuentra una diferencia.

| Comando                        | Alcance                                                 | Salida                             |
| ------------------------------ | ------------------------------------------------------- | ---------------------------------- |
| `pnpm run test`                | Reglas del dominio, componentes, clientes y adaptadores | Resumen Jest                       |
| `pnpm run test:offline`        | SQLite real, TTL, aislamiento, migraciones y borradores | Resumen Node                       |
| `pnpm run test:capture-config` | Permisos declarados para Android e iOS                  | Resumen Node                       |
| `pnpm run test:contracts`      | OpenAPI versionado contra tipos sin modificar archivos  | Resultado de ambos contratos       |
| `pnpm run test:smoke`          | Funcionamiento de la sonda con un servidor local        | Resumen Node                       |
| `pnpm run test:e2e`            | Navegación, errores, sesión, borradores, ciencia y axe  | `playwright-report/index.html`     |
| `pnpm run test:coverage`       | Líneas, ramas, funciones y sentencias medidas con Jest  | `coverage/index.html`, `lcov.info` |
| `pnpm run export:android`      | Empaquetado JavaScript del perfil Android normal        | Carpeta local `dist/`              |

Playwright adjunta auditorías axe y conserva trazas si un caso falla. Los
reportes se generan localmente y quedan fuera del historial de Git. El
workflow manual **Mobile CI** publica las evidencias web como artefacto
`playwright-qa`. Puede descargarse al abrir la ejecución en GitHub Actions.

## Matriz de cobertura

| Área                   | Escenarios que se comprueban                                                                                                                                                                                          | Dónde revisar                                                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticación y sesión | Formulario, credenciales inválidas, retorno a destinos internos, rutas inválidas, cierre y bloqueo de pantallas privadas                                                                                              | [Jest](../src/features/auth/__tests__) · [E2E](../e2e/login-detail.spec.ts)                                                                                          |
| Aislamiento de QA      | Se requieren la bandera explícita y el identificador QA. Se rechazan métodos y orígenes ajenos al fixture                                                                                                             | [Configuración](../src/config/__tests__/androidQa.test.ts) · [Transporte](../src/infrastructure/__tests__/androidQaFetch.test.ts)                                    |
| Catálogo y fichas      | Carga, filtros, vacío, errores 401/403/404/500, arranque lento con 503, reintento, lago sin estaciones y detalle de estación                                                                                          | [Jest](../src/features/lakes/__tests__) · [E2E](../e2e/catalog-recovery.spec.ts)                                                                                     |
| Mapa                   | Geometría admitida, datos ausentes, selección de lago y detalle asociado                                                                                                                                              | [Jest](../src/features/map/__tests__)                                                                                                                                |
| Observaciones          | Fecha inválida, foco en el error, cámara y ubicación denegadas, foto no disponible, borrador parcial y guardado sin envío                                                                                             | [Jest](../src/features/observations/__tests__) · [E2E](../e2e/observations.spec.ts)                                                                                  |
| Persistencia           | Migración, edición en el mismo registro, reapertura, eliminación selectiva, aislamiento por cuenta y catálogo, TTL y rollback                                                                                         | [Borradores](../scripts/observation-store.test.mjs) · [Caché](../scripts/offline.test.mjs)                                                                           |
| Red y recuperación     | Aviso de desconexión, caché vigente, casos sin copia, reconexión y borradores conservados                                                                                                                             | [Conectividad](../src/features/connectivity/__tests__) · [E2E](../e2e/observations.spec.ts)                                                                          |
| Ciencia                | Demostración explícita, vínculo a ficha y trabajo, unidades, estado, avisos, caché científica aislada con reconexión y descarte ante 401/403 (unitarias/integración y APK Android nativo con fixture sintético local) | [Jest](../src/features/scientific/__tests__) · [E2E web](../e2e/scientific.spec.ts) · [QA Android](../docs/evidencias/scientific-cache-android-2026-12-04/README.md) |
| Accesibilidad web      | Etiquetas, selección de pestañas, foco y navegación con teclado, revisión automática de reglas WCAG 2.0/2.1 A/AA en login y catálogo                                                                                  | [Navegación](../e2e/navigation.spec.ts) · [Axe](../e2e/accessibility.spec.ts)                                                                                        |
| Contratos              | Comprueba que el catálogo y la propuesta científica generen los tipos versionados                                                                                                                                     | [Documentación OpenAPI](../contracts/README.md)                                                                                                                      |
| Android                | APK de QA instalado, arranque en frío, pestañas accesibles, catálogo tras reintento y validación nativa de caché científica (aislamiento, reinicio, actualización APK, reconexión y 401/403)                          | [Smoke ADB](./android-smoke.ps1) · [Caché científica ADB](./android-scientific-cache-qa.ps1)                                                                         |
| Backend real           | `/health` debe indicar `ok` y el catálogo debe devolver una primera página válida                                                                                                                                     | [Sonda de preview](./preview-smoke.mjs)                                                                                                                              |

## Android en el emulador

Descarga e instala el [APK Android QA](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/18d884a7-4896-4691-bf69-61d24bb9bdb8)
en un emulador Android x86_64. El APK usa el catálogo y la cuenta
sintéticos del perfil QA. Inicia el emulador, espera a que termine de
arrancar, desbloquéalo y confirma que tiene red antes de ejecutar.

```powershell
adb devices -l
adb -s emulator-5554 install -r C:\ruta\aquabloom-qa.apk
pwsh -File qa/android-smoke.ps1 -Adb adb -Serial emulator-5554
```

Elige un recorrido por ejecución según el APK instalado.

| Opción         | Paquete Android           | Qué comprueba                                     |
| -------------- | ------------------------- | ------------------------------------------------- |
| Sin opción     | `com.aquabloom.mobile.qa` | Catálogo y datos sintéticos                       |
| `-Session`     | `com.aquabloom.mobile.qa` | Inicio, restauración y cierre de sesión sintética |
| `-ProductTabs` | `com.aquabloom.mobile`    | Área segura y toque de etiquetas de producto      |

Para cubrir interacción táctil,
TalkBack, texto al 150 % y 200 %, Ajustes, cámara, ubicación y reapertura del
borrador sin red, sigue la [guía Android](../docs/sprint3-guia-android-franco.md)
y contrasta con la [evidencia registrada](../docs/sprint3-evidencia-android-franco.md).
La exportación JavaScript y axe no cubren esos casos ni certifican
accesibilidad completa. iOS cuenta con revisión automatizada de configuración;
la ejecución en un dispositivo iOS y con VoiceOver sigue pendiente.

### Área segura de las pestañas en Android 16

Instala el APK de producto que quieras comprobar en un emulador Android 16 aislado.
En Ajustes del emulador, busca «Navegación del sistema». Selecciona
**Navegación por gestos**, ejecuta el comando y repite con **Navegación con tres botones**.
Usa una instalación sin sesión para que Perfil abra el formulario de ingreso.

```powershell
pwsh -File qa/android-smoke.ps1 -Adb adb -Serial emulator-5554 -ProductTabs
```

El comando arranca AquaBloom desde cero, obtiene el borde superior de la barra
del sistema y mide la separación de cada botón y etiqueta en píxeles. Después
toca el texto de Catálogo, Mapa, Inicio y Perfil, comprueba qué pantalla abre
cada toque y verifica que la flecha del formulario vuelva al Panel general.
El resultado incluye el modo detectado (`2` para gestos y `0` para tres botones)
y la distancia de las pestañas al sistema. Un valor negativo indica superposición.

### Ciclo de sesión (AQU-313)

Usa un emulador de pruebas desbloqueado con una instalación del APK de QA
sin sesión iniciada. Desde PowerShell 7, con Android SDK y Java 21 configurados,
genera el APK de este checkout y ejecuta el recorrido:

```powershell
$env:CI = 'false'
$env:EXPO_NO_DOTENV = '1'
$env:EXPO_PUBLIC_AQUABLOOM_QA = '1'
pnpm exec expo prebuild --platform android --no-install
Push-Location android
.\gradlew.bat :app:assembleRelease '-PreactNativeArchitectures=x86_64'
Pop-Location
adb -s emulator-5554 install -r android/app/build/outputs/apk/release/app-release.apk
New-Item -ItemType Directory -Force test-results | Out-Null
./qa/android-smoke.ps1 -Adb adb -Serial emulator-5554 -Session |
  Set-Content -Encoding utf8 test-results/android-session.json
```

Expo vuelve a generar el bundle de Metro desde una caché limpia con `CI=false`
cuando Gradle lo empaqueta. Si el APK ya se compiló con otro perfil en ese
checkout, ejecuta `expo prebuild --clean` en una copia de trabajo de QA para
regenerar el proyecto Android. En Windows, usa una ruta de checkout corta si
CMake supera el límite de rutas. El recorrido usa la cuenta sintética del APK y
Expo SecureStore en Android. Comprueba que Perfil pide inicio de sesión, que
reaparece la cuenta al abrir un nuevo proceso y que vuelve a pedir acceso tras
cerrar la sesión y reiniciar. Deja la cuenta de prueba con la sesión cerrada.

El [E2E web](../e2e/session-lifecycle.spec.ts) usa un Gateway simulado y
verifica que la recarga descarta la sesión y que el cierre llama a `/auth/logout`.
La [prueba de integración del cliente Gateway](../src/infrastructure/__tests__/gatewayAuth.test.ts)
comprueba persistencia y revocación con SecureStore simulado. El flujo
[UI review](../.github/workflows/ui-review.yml) ejecuta Jest y Playwright y
adjunta sus reportes en el artefacto `ui-review`. La ejecución Android se
realiza en el emulador por separado.

### Sesión vencida y retorno a la pantalla privada (AQU-314)

La [guía de AQU-314](./aqu-314-sesion-vencida.md) describe cómo reproducir el
vencimiento de sesión con datos sintéticos y revisar la evidencia en CI.

### Borradores locales, fotografías y captura offline (AQU-315–352)

La [evidencia de borradores offline](../docs/evidencia-offline-borradores-jose.md)
consolida la matriz por tarea (`AQU-315`, `AQU-316`, `AQU-325–328`, `AQU-337`,
`AQU-349–352`), separando explícitamente la **ejecución nativa Android con APK y
ADB** (SQLite real en disco, cámara virtual, GPS de emulador, modo avión,
actualización `adb install -r` y foto faltante) de las pruebas **Playwright/web**
(`e2e/observations.spec.ts`, almacenamiento en memoria por sesión) y `node:sqlite`.

Para reproducir la verificación nativa Android en un emulador `x86_64` con el
perfil `com.aquabloom.mobile.qa` (compila `v1` release, `v2` release con
`versionCode 2` para `AQU-350` y opcionalmente `v3-inspect` con `debuggable true`
para `run-as` en emuladores `user/release-keys`):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File qa/android-offline-drafts.ps1 `
  -Adb "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" `
  -Serial emulator-5554 `
  -ApkV1 C:\ruta\aquabloom-qa-v1.apk `
  -ApkV2 C:\ruta\aquabloom-qa-v2.apk `
  -ApkV3Inspect C:\ruta\aquabloom-qa-v3-inspect.apk `
  -EvidenceDir test-results/android-offline-drafts `
  -CleanInstall
```

Prueba la decisión de AQU-349 y la atribución de fallos sin conectar un
dispositivo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File qa/android-offline-drafts.ps1 -TestHarness
```

La acción [Android PR candidate](../.github/workflows/android-pr-candidate.yml)
compila un APK QA para cada PR y publica el APK junto con un manifiesto que
separa el commit fuente del enlace al build y registra tamaño y SHA-256. AQU-352
queda pendiente hasta que esa acción termine correctamente y el APK candidato
se valide en Android.

El arnés apoya la inspección del archivo SQLite extraído mediante
[`qa/inspect-android-drafts-db.mjs`](./inspect-android-drafts-db.mjs). La
evidencia nativa verificada sobre `jose/aqu-315-352-borradores-offline`
(`eb93c67`) en Android 17 (API 37) se guarda en
[`qa/evidence/aqu-315-352-android-2026-12-04/`](./evidence/aqu-315-352-android-2026-12-04/manifest.json)
(11 capturas, informe JSON, log ADB filtrado y hashes SHA-256 sin secretos).

### Caché científica nativa en Android (AQU-338, AQU-339, AQU-340)

Playwright (`e2e/scientific.spec.ts`) valida el flujo en navegador web **sin**
persistencia SQLite (`database.web.ts`), `expo-secure-store` ni eventos nativos
de `NetInfo`. Para validar la caché científica real en Android sin modificar
`src/`, usa un APK Release compilado con `EXPO_PUBLIC_AQUABLOOM_QA=0` y
`EXPO_PUBLIC_API_URL=http://127.0.0.1.nip.io:18080/api/v1` (con
`network_security_config` de loopback únicamente en el `android/` temporal)
apuntando por `adb reverse` al fixture sintético local del Gateway:

```powershell
# Terminal 1: fixture sintético local del Gateway (solo 127.0.0.1, sin secretos reales)
node qa/scientific-gateway-fixture.mjs --port 18080

# Terminal 2: suite nativa ADB sobre emulator-5554 (v1 y v2 para actualización in-place)
powershell -NoProfile -ExecutionPolicy Bypass -File qa/android-scientific-cache-qa.ps1 `
  -Adb adb -Serial emulator-5554 `
  -ApkV1 test-results/apk-scientific-qa-v1.apk `
  -ApkV2 test-results/apk-scientific-qa-v2.apk `
  -Port 18080 `
  -EvidenceDir docs/evidencias/scientific-cache-android-2026-12-04
```

Este recorrido ejercita `createGatewayAuthClient`, `expo-secure-store`,
`expo-sqlite` (`aquabloom-catalog-v1.db`) y `NetInfo` reales en Android para
comprobar aislamiento por cuenta/lago/alcance satelital, persistencia tras
`am force-stop` y actualización de APK (`versionCode 1 → 2`), aviso fechado sin
conexión con recarga automática al reconectar, y ocultamiento/expulsión ante
rechazos `401` y `403` inyectados. Consulta el informe completo y los bloqueos
con el Gateway desplegado en la
[evidencia Android de caché científica](../docs/evidencias/scientific-cache-android-2026-12-04/README.md).

## Resultado de la ejecución del 30 de noviembre de 2026

| Verificación                        | Resultado                                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Jest                                | 331 pruebas aprobadas en 52 suites                                                                       |
| SQLite                              | 29 casos aprobados con el motor real                                                                     |
| Configuración nativa                | 2 comprobaciones aprobadas                                                                               |
| Contratos OpenAPI                   | 2 comparaciones aprobadas. Una copia alterada fue rechazada sin sobrescribirla                           |
| Sonda de preview con servidor local | 3 casos aprobados                                                                                        |
| Playwright                          | 7 casos aprobados en Chromium. Las dos auditorías axe no detectaron infracciones en las reglas evaluadas |
| Android QA                          | Smoke aprobado en API 36 x86_64. El APK instalado coincide por SHA-256 con el publicado                  |
| Preview remoto                      | Salud degradada y HTTP 500 en el catálogo                                                                |

En total pasaron 374 comprobaciones automatizadas entre Jest, Node, contratos
y navegador. El smoke del emulador se ejecutó aparte.

Jest midió 82,82 % de líneas, 76,17 % de ramas, 75,72 % de funciones
y 80,41 % de sentencias. Consulta el reporte HTML para ver qué rutas
o adaptadores todavía tienen ramas sin cubrir.

La primera ejecución de Mobile CI aprobó la batería de QA y publicó el
reporte. El chequeo de Expo marcó nueve paquetes del SDK con parches
recomendados y dejó el workflow en estado fallido. El lockfile de la app
conserva esas versiones para que la entrega se pueda reproducir.
[Reporte web de GitHub Actions](https://github.com/deimon005/Aquabloom-mobile/actions/runs/46557057978/artifacts/15444032201).

## Verificar el entorno de preview

```sh
pnpm run qa:preview -- https://aquabloom-api-hebn.onrender.com/api/v1
```

Esta prueba hace dos consultas GET públicas y muestra el estado HTTP y un
resultado por ruta. Descarta los cuerpos de error y limita la espera a 15 s.
Si Render está iniciando, vuelve a ejecutar una vez pasados unos segundos.
Al 30 de noviembre de 2026, `/health` devolvió 200 con `degraded` y
`/lakes?page=1&limit=1` devolvió 500. El resultado de la integración real
sigue pendiente.

La [referencia de Playwright](https://playwright.dev/docs/accessibility-testing)
describe el alcance de las auditorías automáticas de accesibilidad.
