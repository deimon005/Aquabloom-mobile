# Integración móvil con la API de Kubero UCT

La [actualización del 29 de noviembre](datos-reales-movil.md) habilita la ruta
científica autenticada publicada, filtra los registros de evaluación y desactiva
los ejemplos en la configuración normal. La configuración siguiente corresponde
a la entrega inicial y se conserva como antecedente.

Configuración pública de esta entrega (27 de noviembre de 2026):

```dotenv
EXPO_PUBLIC_AUTH_PROVIDER=aquabloom
EXPO_PUBLIC_API_URL=https://api-aquabloom.inf.uct.cl/api/v1
EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false
```

El valor predeterminado del código, `.env.example` y los perfiles EAS apuntan
a esta API. `.env.local` puede sobrescribirlos durante el desarrollo; reiniciar
Metro al modificarlo. Para Android se necesita un nuevo build por la protección
de captura de pantalla en la vinculación MFA. MapLibre también requiere un
development build o APK propio; Expo Go no contiene todos los módulos.

## Flujos conectados

| Función móvil                                               | Ruta del servidor                                 |
| ----------------------------------------------------------- | ------------------------------------------------- |
| Iniciar sesión, con TOTP o recuperación si ya está activado | `POST /auth/login`                                |
| Restaurar y renovar una sesión                              | `POST /auth/refresh`                              |
| Comprobar una sesión al volver al primer plano              | `GET /auth/me`                                    |
| Cerrar y revocar la sesión actual                           | `POST /auth/logout`                               |
| Vincular y confirmar el autenticador propio                 | `POST /auth/mfa/enroll`, `POST /auth/mfa/confirm` |
| Estado de API y PostgreSQL                                  | `GET /api/v1/health`                              |
| Catálogo, búsqueda, región y paginación                     | `GET /api/v1/lakes`                               |
| Detalle y geometría GeoJSON de un lago                      | `GET /api/v1/lakes/{id}`                          |
| Estaciones de un lago                                       | `GET /api/v1/lakes/{id}/stations`                 |

El prefijo `/api/v1` corresponde al catálogo; autenticación utiliza `/auth`
en el mismo origen. El cliente valida respuestas, aplica un plazo de 15 segundos
y no sigue redirecciones ni utiliza cookies para estas solicitudes.

El catálogo público admite navegación sin cuenta. En esta infraestructura el
registro público está deshabilitado y la app explica que las cuentas deben
solicitarse al equipo. Cambiar únicamente un botón no habilita el registro.

## Sesiones y segundo factor

Los tokens de acceso y el perfil permanecen en memoria. Solo el token de
renovación, su versión y el origen se guardan en SecureStore nativo; no se
guardan contraseñas ni claves de servidor en la app. La renovación se serializa
con el login y logout para evitar usar dos veces un token rotativo. En web,
la sesión permanece en memoria y la API debe autorizar explícitamente el origen
HTTPS mediante CORS antes de utilizarla desde un navegador.

Una sesión administrativa pendiente de MFA no expone un usuario autenticado a
las pantallas privadas ni aporta credenciales al cliente del catálogo. Se
conserva solo en memoria durante un máximo de cinco minutos. La app permite al
propietario iniciar la vinculación, agregar manualmente la clave TOTP en su
autenticador, confirmar un código y guardar sus códigos de recuperación. Los
códigos solo se muestran en esa pantalla; no se registran ni persisten. La app
no publica la sesión completa hasta que se confirma su custodia. La pantalla
nativa bloquea capturas; esto no sustituye la custodia privada del propietario.

Los límites administrativos de inactividad, duración absoluta, reautenticación,
autorización y consumo de TOTP se verifican en el servidor. La renovación
automática no amplía el plazo de inactividad del backend. Un fallo de red no
transforma una sesión vencida en válida. El logout elimina el registro local
y solicita revocación remota; si el servidor no responde, no acredita su
revocación y presenta un error. No hay migración automática de cuentas Supabase.

## Validación reproducible y alcance

```sh
pnpm check
pnpm verify:api
pnpm export:android
```

`verify:api` usa los adaptadores y validadores reales de la app para consultar
salud y catálogo mediante HTTPS. Es de solo lectura y no necesita credenciales.
Las pruebas de autenticación y MFA usan respuestas sintéticas, con casos de
rotación, aislamiento entre servidores, revocación y fallo del almacén seguro.
Evidencia de esta entrega:

| Comprobación         | Resultado                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`         | Formato, lint y tipos correctos; 367 pruebas Jest, 29 de persistencia, 2 de permisos y 5 de arquitectura aprobadas |
| `pnpm test:e2e`      | 3 flujos de interfaz aprobados con servicios simulados                                                             |
| `pnpm run doctor`    | 21 de 21 comprobaciones aprobadas con Expo 57.0.34                                                                 |
| `pnpm verify:api`    | API y PostgreSQL disponibles; catálogo real vacío y paginación de 20 registros aceptada                            |
| Archivo de bloqueo   | Instalación congelada correcta; también validado con pnpm 11.5.0, declarado para EAS                               |
| Revisión de secretos | Sin coincidencias de las credenciales privadas del proyecto en las fuentes revisadas                               |

Las pruebas simuladas de interfaz no sustituyen la comprobación nativa del APK
ni acreditan la activación personal de MFA.

### APK y simulador verificados

- Construcción `assembleRelease` aprobada para `arm64-v8a` y `x86_64`.
- Firma del APK verificada con `apksigner`.
- Instalación mediante `adb install -r` e inicio correctos en
  `Medium_Phone_API_37.0`, Android 17 / API 37.
- Pantalla principal: **API disponible**, comprobado en la interfaz nativa.
- Catálogo: respuesta vacía, sin error de conexión, coherente con PostgreSQL.
- Manifest final: cámara y ubicación de primer plano; sin audio, acceso general
  a imágenes/vídeos ni ubicación en segundo plano.
- APK y bundle revisados sin coincidencias de las credenciales privadas del
  proyecto. La dirección de Kubero está incorporada al bundle.

Artefacto local: `D:\Integracion\entregas\aquabloom-api\AquaBloom-API-evaluacion.apk`
(92.179.292 bytes). Las capturas públicas `API-disponible.png` y
`Catalogo-vacio.png` están en el mismo directorio.

SHA-256 del APK:

```text
1e77771145a169ff61eb3cd5d0032b883ffce255012230dce4cdb46cae7f4373
```

El adaptador móvil también se comprobó contra el servidor real con una sesión
administrativa: login correcto, `mfa_required=true`, perfil privado rechazado
con HTTP 403 y logout revocado. La prueba no vinculó ningún autenticador ni
guardó contraseñas o tokens nuevos. La activación del segundo factor sigue
siendo una operación personal del propietario.

## Construcción local en Windows

Se actualizaron los parches de Expo dentro del SDK 57; `expo-doctor` aprobó
21 de 21 comprobaciones. La configuración nativa generada existente forzaba
Java 25; se ajustó localmente a JDK 21, conforme a los requisitos del proyecto.
Si `android/gradle/gradle-daemon-jvm.properties` selecciona otra versión,
ajustar su criterio a `toolchainVersion=21` antes de construir. El archivo
anterior se conserva fuera de Git para recuperación.

Las rutas de CMake dentro del almacén pnpm excedían el límite de Windows.
El script de inicialización cambia únicamente la ubicación de sus archivos
temporales a `.android-cxx`, sin modificar las bibliotecas ni sus fuentes:

También conserva explícitamente el modo C++ del compilador. Al convertir una
ruta del SDK con espacios a su nombre corto de Windows, `clang++.exe` perdía
ese modo y no enlazaba la biblioteca estándar. Este ajuste se limita al proceso
de construcción local.

MapLibre genera también rutas de entrada de más de 260 caracteres. Se usa
Ninja 1.13.2 local al proyecto para ese módulo. El instalador descarga el archivo
oficial de `ninja-build/ninja` y comprueba su SHA-256 antes de extraerlo; no
reemplaza la herramienta del SDK global. La carpeta `.native-tools` queda fuera
de Git y del paquete móvil.

```powershell
.\scripts\setup-windows-ninja.ps1
cd android
.\gradlew.bat assembleRelease --init-script ..\scripts\android-windows.init.gradle --no-daemon --max-workers=2 '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

La firma local de evaluación utiliza la configuración de firma existente del
proyecto. No acredita una publicación en Google Play ni una firma de producción.

## Dependencias y revisión pendiente

Se actualizaron Zod y parches compatibles de `shell-quote`, `node-forge`,
`source-map-js` y `brace-expansion`. El archivo de bloqueo conserva las
versiones efectivas. Referencias de mantenimiento:
[aviso de Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) y
[aviso de shell-quote](https://github.com/advisories/GHSA-pqg4-j6r4-53mv).

La auditoría del árbol instalado todavía informa tres avisos: dos moderados y
uno alto, asociados a `decode-uri-component@0.2.2` y `minimatch@10.2.6`.
El primero llega mediante `query-string` de Expo Router y puede afectar el
procesamiento de enlaces; el segundo corresponde al árbol de herramientas.
Queda pendiente adoptar una corrección compatible del SDK. No se forzaron
cambios mayores de módulos CommonJS a ESM ni se ocultaron esos avisos; esta
entrega no acredita una auditoría sin vulnerabilidades. Revisar antes de una
distribución pública fuera de esta evaluación.

### Datos de evaluación cargados

La comprobación inicial del APK y sus capturas se realizaron con el catálogo
vacío. Posteriormente, el 27 de noviembre de 2026, se cargó el conjunto
`[AQUA-EVAL-V1]` en Kubero: 24 lagos activos, 2 inactivos y 78 estaciones.
Los nombres usan el prefijo `EVAL -` y las descripciones advierten que sus
geometrías son sintéticas y no representan mediciones ni límites oficiales.

La lectura con los adaptadores reales de esta app verificó páginas de 20 y 4
lagos, búsqueda de Villarrica, filtros por tres regiones, detalle GeoJSON y tres
estaciones para el lago de ejemplo. La API mantiene el rechazo HTTP 403 de
consultas anónimas a lagos inactivos. No hace falta otro APK para consultar los
registros remotos; vuelve a entrar al catálogo para actualizar la consulta.

La carga está documentada en el repositorio de la API, rama
`data/evaluation-seed`, archivo `docs/EVALUATION_DATA.md`. No se trasladaron
cuentas, archivos ni datos anteriores de Supabase. La vinculación del
autenticador del administrador sigue correspondiendo al propietario.

Las observaciones y fotos del Sprint 2 siguen siendo borradores locales;
esta integración no declara una sincronización de esos archivos con el servidor.
Las rutas científicas propuestas siguen deshabilitadas porque no están completas
en esta infraestructura. Las demostraciones existentes continúan siendo optativas
y están identificadas como sintéticas.

Para recuperar la versión anterior, revertir los commits de esta rama y generar
otro build conservando el mismo identificador Android. No borrar bases ni fotos
del teléfono como mecanismo de actualización. Las sesiones del proveedor anterior
no se importan al nuevo proveedor; se requiere iniciar sesión en AquaBloom.
