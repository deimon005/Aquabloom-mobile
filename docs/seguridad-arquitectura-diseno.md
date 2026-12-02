# Recuperación del diseño de AquaBloom · 2 de diciembre de 2026

## Causa y alcance

La PR #5 se fusionó en `integrate/kubero-api` mediante `2ad7339`, no en
`main`. El diseño de la APK verificada (`8eed15b`) permaneció en esa rama.
`main`, en `6e9cccf`, incorporó las PR #6, #7 y #8 y conservó las pantallas
anteriores: botones nativos, encabezados claros, pestañas sin iconos y un inicio
limitado al estado de la API. No hubo una eliminación del tema dentro de la PR #5;
faltó llevar el diseño a la rama desde la cual se construyó la nueva versión.

Esta corrección parte de `main` y recupera la paleta azul oscuro/turquesa, la
cabecera, los iconos, las formas del inicio, las tarjetas, las sombras y los
bordes redondeados de la entrega verificada. Adapta la presentación al árbol
actual por funcionalidades; no introduce la arquitectura ni los adaptadores
de la otra rama. Aplica las mismas superficies a estaciones, observaciones y
resultados científicos.

La verificación nativa detectó además que el Gateway de `main` volvía a listar
registros `Demo APK` y `EVAL`. Se conserva la corrección de catálogo de la entrega
anterior: un caso de uso independiente reúne una instantánea acotada y consistente,
excluye únicamente marcadores explícitos de demostración/evaluación y calcula
después las páginas y el total. Se limita a 1.000 registros y 50 páginas, conserva
filtros y cancelación, y rechaza duplicados, páginas incompletas o totales cambiantes.
Los fallos de autorización no se convierten en listas vacías. La consulta pública
del 2/12 encontró 40 registros, de los cuales 26 tenían esos marcadores y 14 no.

La caché de listados usa `field-list-v2` para evitar restaurar los ejemplos
anteriores; los enlaces directos y la lectura de detalles almacenados también
rechazan registros marcados como evaluación. No se elimina ningún registro del
servidor ni se modifica una cuenta. Las pruebas incluyen exclusión, paginación,
límites, cancelación y un E2E con filas reales y de demostración mezcladas.

## Controles conservados

- La integración del Gateway, autenticación, segundo factor, cierre de sesión,
  validación, persistencia, aislamiento de borradores y contratos de red permanecen
  en sus módulos actuales. La presentación utiliza los casos de uso existentes.
- Se conservan el foco visible, el rechazo de solicitudes privadas sin sesión,
  el estado de reintento y las advertencias de datos experimentales. Los iconos
  decorativos no añaden elementos al lector de pantalla. El título respeta el
  tamaño de texto del sistema.
- Los avisos científicos siguen indicando límites y procedencia. El estilo de
  una tarjeta no certifica un dato ambiental ni agrega resultados ficticios.
- No se agregan servicios, permisos, credenciales o rutas administrativas. La
  compilación normal usa el Gateway configurado en `main`; las simulaciones se
  limitan a pruebas y al paquete de QA ya existente.

## Compatibilidad y construcción

La comprobación oficial `expo install --check` detectó nueve paquetes de Expo
atrasados en `main`. Se alinearon con SDK 57.0.34 y se actualizó el bloqueo y la
regla compartida de Metro Runtime a 57.0.19. No se cambia la versión mayor de
Expo ni de React Native. Las instrucciones de referencia consultadas son las
[de SDK 57](https://docs.expo.dev/versions/v57.0.0/).

La auditoría del 2/12 detectó 39 avisos: dos críticos, 17 altos, 13 moderados y
siete bajos. La comparación del bloqueo confirma que las versiones afectadas
de los 39 avisos también están en `main` (`6e9cccf`); la restauración visual no
los resuelve. Los críticos corresponden a herramientas de ejecución de comandos
(`shell-quote` y `cross-spawn`); requieren entrada no confiable para la ejecución
de procesos según sus avisos. Zod 4.6.4 también mantiene un aviso alto de consumo
de memoria. Se registran como mantenimiento pendiente y deben revisarse antes
de una distribución de producción. No se ha realizado un análisis completo de
alcanzabilidad del resto de dependencias.

Referencias: [shell-quote](https://github.com/advisories/GHSA-pqg4-j6r4-53mv),
[cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m),
[Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

Para repetir las comprobaciones, con Node 24.3.0 y pnpm 11.5.0:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm exec playwright install chromium
corepack pnpm run check
corepack pnpm run api:setup
corepack pnpm run test:contracts
corepack pnpm run test:smoke
corepack pnpm run test:e2e
corepack pnpm exec expo install --check
```

El recorrido `e2e/design-review.spec.ts` guarda cinco capturas con servicios
simulados e identifica expresamente sus datos de prueba. Comprueba inicio,
catálogo, ficha, formulario de acceso, perfil y etiquetas visibles de navegación.
Los demás E2E verifican MFA del Gateway, foco, validación, recuperación de
borradores y ciencia. Las pruebas web no certifican el renderizado de MapLibre
ni los sensores de un teléfono físico.

Para compilar en Windows, con JDK 21, Android SDK y herramientas 36:

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_API_URL='https://api-aquabloom-sur.inf.uct.cl/api/v1'
$env:EXPO_PUBLIC_AQUABLOOM_QA='0'
$env:EXPO_PUBLIC_SCIENTIFIC_API_ENABLED='true'
corepack pnpm exec expo prebuild --platform android --no-install
./scripts/setup-windows-ninja.ps1
Set-Location android
./gradlew.bat :app:assembleRelease --init-script ../scripts/android-windows.init.gradle --no-daemon --max-workers=2 '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

Usar un checkout dedicado para generar Android. Configurar `JAVA_HOME` y
`ANDROID_HOME` según la máquina. Ninja se descarga de su repositorio oficial y se
comprueba por SHA-256 antes de ejecutarlo. La configuración nativa generada y
las herramientas locales quedan fuera de Git. El APK de evaluación usa la firma
de desarrollo; una publicación en tienda requiere la firma del propietario.

## Evidencia y recuperación

Las [capturas web](evidencias/diseno-2026-12-02/) permiten revisar la restauración
sin usar una cuenta personal. El informe de ejecución y el APK de evaluación se
adjuntan a la entrega de revisión; deben contrastarse por su SHA-256. Los reportes
de CI quedan como artefactos durante 14 días.

La primera comprobación de accesibilidad encontró contraste insuficiente entre
el turquesa y el fondo de la pestaña activa; se corrigió usando el azul oscuro de
la misma paleta. Un primer recorrido nuevo esperaba `/profile` sin indicar un
destino de retorno; se corrigió el recorrido para solicitarlo explícitamente,
conservando la regla de navegación del producto.

La actualización del APK debe hacerse conservando datos, con una firma
compatible. No desinstalar la aplicación ni borrar su almacenamiento. Para
recuperar la presentación anterior en código, revertir esta corrección mediante
otra PR; no restaurar archivos de autenticación o persistencia de otra rama.
La revisión y fusión humanas se mantienen pendientes hasta que el equipo las
apruebe. No se presenta una captura de prueba como una consulta real al servidor.

Verificación final local: 55 suites y 407 pruebas unitarias, ocho E2E sin
omisiones ni resultados inestables, 29 casos SQLite, dos de permisos y tres de
smoke aprobados. La compilación Android universal terminó correctamente. Se
actualizó el emulador sin borrar datos y se revisaron inicio, catálogo de 14
lagos y ficha real de Budi. Las capturas `android-*` corresponden al APK instalado;
las otras cinco capturas usan servicios simulados para repetir la revisión.

APK de evaluación: `AquaBloom-diseno-restaurado-2026-12-02.apk`, 92.142.968 bytes,
SHA-256 `68744fb848ae527f0698c1e7d544c3cf4654ce04a279be679cb77a539cbadd7c`.
La copia instalada coincide por hash. No se repitió el acceso a mediciones
protegidas ni la validación de sensores; esta inspección nativa certifica
solamente las pantallas públicas observadas.
