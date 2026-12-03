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

| Área                   | Escenarios que se comprueban                                                                                                         | Dónde revisar                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Autenticación y sesión | Formulario, credenciales inválidas, retorno a destinos internos, rutas inválidas, cierre y bloqueo de pantallas privadas             | [Jest](../src/features/auth/__tests__) · [E2E](../e2e/login-detail.spec.ts)                                                       |
| Aislamiento de QA      | Se requieren la bandera explícita y el identificador QA. Se rechazan métodos y orígenes ajenos al fixture                            | [Configuración](../src/config/__tests__/androidQa.test.ts) · [Transporte](../src/infrastructure/__tests__/androidQaFetch.test.ts) |
| Catálogo y fichas      | Carga, filtros, vacío, errores 401/403/404/500, arranque lento con 503, reintento, lago sin estaciones y detalle de estación         | [Jest](../src/features/lakes/__tests__) · [E2E](../e2e/catalog-recovery.spec.ts)                                                  |
| Mapa                   | Geometría admitida, datos ausentes, selección de lago y detalle asociado                                                             | [Jest](../src/features/map/__tests__)                                                                                             |
| Observaciones          | Fecha inválida, foco en el error, cámara y ubicación denegadas, foto no disponible, borrador parcial y guardado sin envío            | [Jest](../src/features/observations/__tests__) · [E2E](../e2e/observations.spec.ts)                                               |
| Persistencia           | Migración, edición en el mismo registro, reapertura, eliminación selectiva, aislamiento por cuenta y catálogo, TTL y rollback        | [Borradores](../scripts/observation-store.test.mjs) · [Caché](../scripts/offline.test.mjs)                                        |
| Red y recuperación     | Aviso de desconexión, caché vigente, casos sin copia, reconexión y borradores conservados                                            | [Conectividad](../src/features/connectivity/__tests__) · [E2E](../e2e/observations.spec.ts)                                       |
| Ciencia                | Demostración explícita, vínculo a ficha y trabajo, unidades, estado, avisos y ausencia de llamadas científicas en el modo demo       | [Jest](../src/features/scientific/__tests__) · [E2E](../e2e/scientific.spec.ts)                                                   |
| Accesibilidad web      | Etiquetas, selección de pestañas, foco y navegación con teclado, revisión automática de reglas WCAG 2.0/2.1 A/AA en login y catálogo | [Navegación](../e2e/navigation.spec.ts) · [Axe](../e2e/accessibility.spec.ts)                                                     |
| Contratos              | Comprueba que el catálogo y la propuesta científica generen los tipos versionados                                                    | [Documentación OpenAPI](../contracts/README.md)                                                                                   |
| Android                | APK de QA instalado, arranque en frío, pestañas accesibles, selección y carga del lago tras reintento si aparece el error de prueba  | [Smoke ADB](./android-smoke.ps1)                                                                                                  |
| Backend real           | `/health` debe indicar `ok` y el catálogo debe devolver una primera página válida                                                    | [Sonda de preview](./preview-smoke.mjs)                                                                                           |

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

El modo predeterminado del script abre el paquete de QA. Para cubrir interacción táctil,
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
