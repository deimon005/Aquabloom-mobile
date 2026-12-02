# Pruebas replicables de José Jimenez · Sprint 3

Esta entrega corresponde a las 16 tareas AQU-313–316, AQU-325–328, AQU-337–340 y
AQU-349–352. La [matriz por tarea](cierre-jose-sprint3.md) relaciona cada criterio
con los casos y la evidencia. Incluye las pruebas existentes del repositorio y
dos E2E adicionales de regresión; no atribuye a José la autoría de todas las
pruebas previas.

## Resultado de esta entrega

La [ejecución final](evidencias/jose-pruebas-2026-11-30/resumen.json), con Node 24.3.0
y pnpm 11.5.0, aprobó 57 suites/383 casos Jest, cinco E2E sin omisiones ni
resultados inestables, 32 casos SQLite, dos de permisos y cinco de arquitectura.
Los cinco E2E guardaron video y traza. La lectura pública de la API también pasó.
La ejecución corresponde al commit `d35d438c18fe358d1b29980a1fc9c023c40df264`.
La evidencia posterior añadida a Git contiene reportes y documentación.

## Repetir las comprobaciones automáticas

Requisitos: Git, Node 24.3.0 (`.nvmrc`), pnpm 11.5.0 (`packageManager`) y Chromium
de Playwright. En Linux, Playwright necesita además sus dependencias del sistema.
La instalación usa el archivo de bloqueo del repositorio.

```sh
git clone --branch fix/jose-sprint3-evidence https://github.com/deimon005/Aquabloom-mobile.git
cd Aquabloom-mobile
corepack pnpm install --frozen-lockfile
corepack pnpm exec playwright install chromium
corepack pnpm run verify:jose
```

En Linux puede usarse `corepack pnpm exec playwright install --with-deps chromium`.
Si pnpm ya está instalado en la versión indicada, se puede omitir `corepack`.
El script no instala navegadores ni pide credenciales. El puerto local 8091 debe
estar libre; la prueba levanta y cierra su propio servidor Expo.

Cada ejecución crea una carpeta nueva bajo `test-results/jose-delivery/`, evitando
mezclar resultados viejos. `latest.json` indica la última carpeta. Sus archivos
no se añaden automáticamente a Git.

| Grupo                              | Comando individual             | Qué comprueba                                                                  |
| ---------------------------------- | ------------------------------ | ------------------------------------------------------------------------------ |
| Formato                            | `pnpm format:check`            | Formato de los archivos seguidos                                               |
| Análisis estático                  | `pnpm lint` y `pnpm typecheck` | ESLint y contratos TypeScript                                                  |
| Unitarias, componentes y contratos | `pnpm test`                    | Sesión, dominio, UUID, caché, errores, formularios y capas de mapa             |
| Integración SQLite                 | `pnpm test:offline`            | Persistencia, concurrencia, aislamiento, eliminación y respuestas tardías      |
| Permisos nativos declarados        | `pnpm test:capture-config`     | Cámara y ubicación en primer plano; exclusión de permisos no solicitados       |
| Arquitectura                       | `pnpm test:architecture`       | Dirección de dependencias y límites de composición                             |
| E2E de navegador                   | `pnpm test:e2e`                | Navegación, autenticación simulada, borradores y regresiones del catálogo/mapa |

`verify:jose` ejecuta los grupos en orden, falla ante el primer grupo rechazado y
guarda los registros. `summary.json` contiene el commit, versiones y resultados;
`unit.json` detalla los casos Jest; `e2e.json` y `playwright-report/index.html`
detallan los recorridos. `e2e-artifacts/` contiene capturas, videos y trazas de
las interacciones reales del navegador.

En este perfil cada caso Jest tiene un límite finito de 15 segundos para admitir
la inicialización del renderizador en una copia nueva o una máquina con carga.
No se omiten casos ni aserciones. La primera ejecución local agotó el límite
predeterminado de cinco segundos en la recuperación de un borrador; su repetición
aislada aprobó los diez casos del archivo. El paquete conserva ese primer
resultado y la repetición final por separado.

Para abrir un reporte o una traza:

```sh
pnpm exec playwright show-report test-results/jose-delivery/CARPETA/playwright-report
pnpm exec playwright show-trace test-results/jose-delivery/CARPETA/e2e-artifacts/CASO/trace.zip
```

## Recorridos E2E

1. Perfil invitado → login → perfil autenticado → catálogo → detalle por UUID.
2. Lago → login con retorno al destino → validaciones → borradores múltiples,
   recuperación, edición y eliminación selectiva sin envío al servidor.
3. Demostración científica explícita, procedencia y navegación con teclado,
   sin llamadas científicas reales.
4. Catálogo mezclado con evaluación → exclusión de los registros marcados →
   apertura de dos lagos por sus UUID correctos.
5. Selección de lago por teclado → respuesta retenida de forma controlada →
   retirada del lago anterior → carga del siguiente → regreso al lago guardado.

Los E2E usan la aplicación web real y simulan únicamente los servicios en el
límite de red con dominios `.invalid` y cuentas de prueba. `EXPO_NO_DOTENV=1`
evita cargar configuración local. Las credenciales de las fixtures son ficticias.
Estas pruebas no certifican el backend desplegado ni el renderizador nativo de
MapLibre; el último caso comprueba el estado y la selección web, no el cierre
Kotlin de Android.

## Android: repetir persistencia y actualización

El procedimiento completo y los comandos están en [qa/README.md](../qa/README.md).
Se compilan dos variantes del mismo código, con versiones 1 y 2 y el paquete
aislado `com.aquabloom.mobile.joseqa`. `Seed` prepara registros desechables;
`RecoverOffline` reinicia en modo avión; `Upgrade` instala encima sin borrar datos.
Se compara el contenido de SQLite, propiedad, UUID y bytes de las fotos.

En PowerShell, después de generar los APK indicados en la guía:

```powershell
./qa/run-android.ps1 -Phase Seed -Apk ./jose-qa-v1.apk -EvidenceDirectory ./test-results/native
./qa/run-android.ps1 -Phase RecoverOffline -EvidenceDirectory ./test-results/native
./qa/run-android.ps1 -Phase Upgrade -Apk ./jose-qa-v2.apk -EvidenceDirectory ./test-results/native
./qa/run-android.ps1 -Phase RecoverOffline -EvidenceDirectory ./test-results/native
```

La fase `Seed` limpia exclusivamente la app de QA. Se debe usar un emulador de
pruebas. El ejecutable usa fotos/GPS/cuentas sintéticas; SQLite, archivos y
SecureStore son nativos. No se debe instalar ese ejecutable como producto.

La evidencia Android archivada del 29 de noviembre registra 6 controles de
guardado, 8 de actualización y 8 de reapertura final. No se presenta como una
nueva ejecución del 30 de noviembre. El [ensayo del cierre entre lagos](correccion-cambio-lagos.md)
registra además nueve cambios en la APK normal, el mismo proceso y cero cierres,
con un video y resultados autenticados reales visibles.

## Lectura de la API publicada

```sh
pnpm verify:api
```

Esta comprobación opcional realiza lecturas públicas por HTTPS: salud, catálogo
real filtrado, piloto y estaciones, más el rechazo científico sin sesión. Depende
de que el servicio externo esté disponible y sus datos no cambien. Las lecturas
privadas se verifican con una sesión legítima iniciada por el propietario, sin
adjuntar contraseñas ni tokens a los reportes.

## Revisar en GitHub

La PR incluye los comandos y resultados para repetir la revisión. `Mobile CI`
ejecuta las mismas comprobaciones cuando la PR está lista para revisión o cuando
se inicia manualmente con **Run workflow**, y conserva los reportes durante 14 días.
No requiere secretos del proyecto. El estado de CI remoto debe comprobarse en
GitHub; preparar el workflow no demuestra que esa ejecución remota haya pasado.

La APK normal y sus hashes se entregan aparte de las variantes de QA. Su fuente
de producto es `8eed15ba76b399689f5e31f908ca686d2be557f1`; los cambios de esta
actualización se limitan a pruebas, su ejecución y documentación. Los controles
y pendientes de dependencias constan en el [registro de seguridad](seguridad-arquitectura-jose-sprint3.md).
