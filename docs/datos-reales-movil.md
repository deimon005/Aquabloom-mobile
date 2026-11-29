# Datos reales en la aplicación móvil

Cierre de la comprobación visual: la [corrección posterior del cambio entre lagos](correccion-cambio-lagos.md)
se instaló y verificó conservando la sesión personal. Se observaron los resultados
autenticados de Budi, Neltume y Panguipulli. Las referencias a verificaciones
pendientes más abajo describen la primera instalación del catálogo real.

Cambio de aplicación: `23b17a0ba6cada387f03afb0d0205e46f9244894`.

## Origen y navegación

La API de Kubero publica juntos registros del catálogo real y registros marcados
de evaluación. El lector de la aplicación separa estos últimos antes de calcular
las páginas de catálogo y mapa. La comprobación del 29 de noviembre de 2026
encontró 38 registros publicados: 14 del catálogo real y 24 marcados de evaluación.
Panguipulli usa su UUID real `e8ed7889-d7f1-587a-84d0-ee1710418947` y tiene cuatro
estaciones publicadas, con nombres DGA.

Los registros de evaluación conservan su identificación en el servidor y quedan
fuera de la navegación habitual de esta app. No se modifican borradores, fotos,
cuentas ni datos del servidor. Las páginas se calculan sobre los registros
filtrados; no se muestra una página vacía porque los ejemplos ocupen su lugar.

La clasificación utiliza las marcas explícitas del conjunto de evaluación:
nombre `EVAL - …` o descripción `[AQUA-EVAL-…]`. No se transforma ningún valor
ni se adjudica procedencia científica a una fila desconocida. Cada ficha mantiene
la descripción de origen recibida de la API.

## Mediciones y estimaciones

El perfil normal habilita `GET /api/v1/lakes/{lake_id}/estimates`. Esta ruta
publicada exige sesión; la prueba anónima obtuvo el HTTP 401 esperado. El cliente
envía la sesión mediante el adaptador existente y mantiene la exclusión de
sesiones administrativas pendientes de MFA. La autorización sigue en el servidor.

Los resultados corresponden a mediciones históricas y estimaciones experimentales
del modelo sobre muestras del dataset, con fechas, unidades y procedencia. No son
mediciones en tiempo real ni una certificación ambiental. La app conserva las
advertencias del modelo. Cuando el servicio devuelve puntos, se muestran puntos;
no se inventa una superficie para colorear todo el lago.

Sin sesión, el mapa presenta una acción para entrar a los resultados del lago.
Oculta resultados anteriores y evita una espera infinita de una consulta que aún
no está autorizada. La validación autenticada en la sesión del propietario se
realiza iniciando sesión directamente en el emulador, sin compartir credenciales
ni códigos por chat.

## Configuración y ejemplos

```dotenv
EXPO_PUBLIC_AUTH_PROVIDER=aquabloom
EXPO_PUBLIC_API_URL=https://api-aquabloom.inf.uct.cl/api/v1
EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=true
EXPO_PUBLIC_DEMO_ENABLED=false
```

Un enlace antiguo con `demo=1` no activa datos sintéticos en la configuración
normal. Los ejemplos visuales del mapa tampoco están disponibles con el indicador
de demostración deshabilitado. Las pruebas de interfaz habilitan ese indicador
expresamente en su entorno aislado para conservar la cobertura de demostraciones.

## Seguridad, persistencia y límites

- El nuevo catálogo usa una clave de caché versionada para evitar recuperar las
  páginas antiguas que incluían evaluación. Conserva la separación por API y cuenta.
- La lectura agregada admite como máximo 1.000 registros y diez páginas de API;
  propaga cancelación y errores, y rechaza totales cambiantes o UUID duplicados.
- Un fallo de servicio no se sustituye por un ejemplo. Los datos privados
  mantienen el descarte ante 401/403 y los controles de sesión existentes.
- No hay cambios de esquema ni de credenciales. Para volver a la versión previa
  puede reinstalarse el APK anterior de la misma firma sin borrar datos.
- Los avisos de dependencias registrados en
  [seguridad y arquitectura](seguridad-arquitectura-jose-sprint3.md) siguen pendientes.

## Comprobación reproducible

`pnpm verify:api` utiliza los adaptadores y validadores de la app. Comprueba salud,
catálogo filtrado, el lago real del piloto, sus estaciones y el rechazo de ciencia
sin sesión. Las pruebas incluyen paginación sobre registros mezclados, ausencia de
ejemplos en la configuración normal, cancelación y control de acceso visual.

La instalación del APK normal se realiza con `adb install -r`; el SHA-256 del
archivo instalado se compara con el artefacto construido. La evidencia de esta
entrega se guarda en `D:\Integracion\entregas\jose-sprint3-2026-11-29\datos-reales`.

El APK instalado tiene SHA-256
`0fa218091ab0e58ac9449abc04bcf18ea31ccf574b446c2920120eb9641d46fd`.
La [evidencia versionada](evidencias/jose-sprint3-2026-11-29/datos-reales/verification.json)
registra la comparación de hashes y las comprobaciones visuales. La revisión
final en pantalla se completó en la corrección posterior del cambio entre lagos,
conservando la sesión iniciada por el propietario. Se creó, con autorización
expresa, una cuenta personal de consulta con
rol `auditor`, sin permisos administrativos ni de escritura del catálogo. El
registro público permanece deshabilitado.

La [comprobación autenticada de API](evidencias/jose-sprint3-2026-11-29/datos-reales/authenticated-api.json)
verificó inicio de sesión, identidad y los contratos reales de la app para una
medición de Panguipulli del 16 de abril de 2024 y una estimación experimental de
clorofila a, en µg/L, del modelo `mlp-evaluado-127-v1`. Se revocó y comprobó la
revocación de la sesión temporal del ensayo. La prueba inicial de API no equivalía
a iniciar sesión en la aplicación instalada; la comprobación visual posterior
está documentada por separado. Ninguna de ellas acredita mediciones actuales.

La credencial nueva se generó en el servidor; solo salió por la consola dentro
de un sobre RSA-OAEP/SHA-256 cifrado para esta entrega, usando la biblioteca
[cryptography](https://cryptography.io/en/latest/hazmat/primitives/asymmetric/rsa/#encryption).
El archivo de configuración privado local restringe su acceso al propietario y
SYSTEM. Contraseña, hashes y tokens quedan fuera del repositorio y de la evidencia.
