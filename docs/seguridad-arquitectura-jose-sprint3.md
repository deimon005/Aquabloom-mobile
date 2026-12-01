# Seguridad y arquitectura · cierre de José, Sprint 3

## Alcance

Validación de sesión, borradores y fotografías locales, caché científico,
reconexión y conservación de datos durante actualización Android. Base local
`e0d43f4c158339402aad9f98301874ecfa474323`, con la integración de Kubero ya
existente. La rama de trabajo conserva esa implementación y sus datos.

## Decisiones

- La identidad del catálogo cambia una generación de consultas en memoria.
  Las respuestas y escrituras anteriores quedan canceladas sin borrar las
  instantáneas persistentes al restaurar la misma cuenta.
- Las instantáneas científicas siguen separadas por origen de API, usuario y
  lago. Las consultas públicas mantienen un espacio de nombres independiente.
  El cierre explícito de sesión continúa cancelando consultas y purgando caché.
- Un rechazo 401/403/404 elimina la entrada y cancela respuestas anteriores que
  podrían volver a guardarla. Si falla esa eliminación, el adaptador bloquea
  lecturas y escrituras persistentes durante esa instancia hasta una limpieza
  correcta. No se presenta el contenido anterior como resultado autorizado.
- Los borradores y las fotos pertenecen al ámbito API/cuenta/UUID. Conservan
  independencia del caché y del cierre de sesión. Las pruebas de interfaz
  comprueban que los campos y las referencias de foto desaparecen al cambiar
  de cuenta y vuelven únicamente con el propietario.
- Los casos de uso continúan independientes de React, Expo y SQLite. La
  composición conecta los adaptadores. La corrección se limita al ciclo de vida
  del caché, con pruebas de comportamiento y concurrencia.
- La copia de fotografía espera el `Promise` de `File.copy` de Expo SDK 57
  antes de comprobar el archivo y guardar su referencia en SQLite. El ensayo
  nativo reprodujo el rechazo del guardado al comprobar el destino antes de
  terminar la copia; las pruebas ahora incluyen copia demorada y rechazada.

## Entorno de evidencia

El ejecutable `qa/native-entry.tsx` se empaqueta solo mediante un script de
compilación explícito. Usa `com.aquabloom.mobile.joseqa` y no comparte el
almacenamiento del producto. La entrada normal no lo importa. Sus cuentas,
sesiones, imágenes y coordenadas son sintéticas; las llamadas de autenticación
y ciencia se sustituyen en el límite de red. SQLite, el sistema de archivos y
SecureStore sí son los módulos nativos reales.

El ejecutable de QA es depurable para extraer informes sin dar acceso al
almacenamiento del producto. No debe distribuirse como aplicación final. Los
ensayos de eliminación afectan exclusivamente a registros desechables creados
por el propio ensayo. No se restablece ni desinstala la aplicación del usuario.

ESLint excluye las carpetas nativas generadas y sus intermediarios de CMake;
mantiene el análisis de las fuentes de la aplicación y del ejecutable de QA.

## Recuperación

La corrección no modifica esquemas ni transforma datos. Para revertirla se
puede revertir el commit correspondiente y generar otro APK con la misma firma
e identificador. No borrar bases o fotos para actualizar. La regresión de
actualización se limita al par exacto de APK de QA identificado en la evidencia;
no demuestra compatibilidad con todas las versiones históricas.

## Límites y pendientes

Las pruebas sintéticas no acreditan la autorización del Gateway científico real,
la precisión de un modelo, el funcionamiento de sensores físicos ni la
vinculación personal de MFA. En el APK inicial la consulta científica remota
estaba deshabilitada. La actualización de datos reales habilita la ruta publicada
y conserva su requisito de sesión. La prueba autenticada de API con una cuenta
personal de rol `auditor` pasó y su sesión temporal se revocó. La comprobación
autenticada en pantalla del emulador se completó después de corregir el cierre
al cambiar de lago, conservando la sesión personal durante la actualización.

La auditoría de dependencias del 29 de noviembre informa tres avisos existentes:
dos moderados y uno alto en `decode-uri-component` y `minimatch`. No se modificó
el árbol de dependencias en esta corrección. La aplicabilidad y actualización
compatible deben resolverse antes de distribución pública; esta entrega de
evaluación no se presenta como libre de vulnerabilidades.

La API de Kubero se comprobó por HTTPS mediante el adaptador real: salud y base
de datos `ok`, 38 lagos en catálogo y tamaño de página 20. Es una comprobación
de lectura pública; no certifica sesiones reales ni rutas científicas privadas.

## Referencias

La [entrega de pruebas replicables de José](pruebas-replicables-jose.md) ejecuta
pruebas controladas sin cargar archivos `.env`. Cada ejecución conserva reportes
separados para evitar resultados antiguos mezclados. Los videos y trazas E2E
usan exclusivamente fixtures, sin sesiones personales. CI tiene permisos de
lectura del repositorio y retención de reportes de 14 días; las acciones se fijan
por SHA. Esta actualización no modifica el código de producto ni sus dependencias.

El propietario solicitó el cierre de las 16 tareas de Linear y se verificaron en
**Done**. La entrega de GitHub en borrador contiene el APK normal, evidencia,
video y hashes. El SHA-256 y el tamaño informados por GitHub coinciden con cada
archivo local; el APK pasó la revisión de secretos conocidos antes de subirse.
La revisión técnica independiente y la fusión del PR siguen pendientes. No se
modificaron permisos, credenciales ni configuración del servidor para esta entrega.

La [corrección del cierre al cambiar de lago](correccion-cambio-lagos.md) mantiene
el orden de capas nativas con datos GeoJSON vacíos durante las cargas. No modifica
autenticación, permisos, persistencia ni dependencias. La instalación conserva
almacenamiento y sesión; el registro de fallo se limita al error nativo y excluye
respuestas de autenticación y datos de configuración privada.

La actualización posterior de [datos reales](datos-reales-movil.md) documenta la
separación del catálogo de evaluación, las nuevas claves de caché, los límites de
agregación y la habilitación de la ruta científica autenticada publicada. Los
ejemplos quedan deshabilitados en el perfil normal y la autorización sigue siendo
responsabilidad del servidor.

- [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/).
- [SQLite nativo en Expo 57](https://docs.expo.dev/versions/v57.0.0/sdk/sqlite/).
- [Copia asíncrona en Expo FileSystem 57](https://docs.expo.dev/versions/v57.0.0/sdk/filesystem.md).
- [Procedimiento nativo de QA](../qa/README.md).
- [Integración y controles existentes de Kubero](kubero-api-mobile.md).
