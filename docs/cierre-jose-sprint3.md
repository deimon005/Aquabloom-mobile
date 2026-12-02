# José Jimenez · Sprint 3 · evidencia del 29 de noviembre de 2026

Las 16 tareas tienen implementación y comprobaciones registradas y están **Done**
en Linear por indicación expresa de José el 29 de noviembre de 2026. El
[estado de cierre se volvió a consultar](evidencias/jose-sprint3-2026-11-29/cierre-linear.json).
La revisión técnica independiente y la fusión del PR siguen pendientes; el cierre
de tarjetas no se presenta como una aprobación técnica de otro integrante.

Se corrigieron el borrado de caché al restaurar la identidad y el
guardado de fotografía antes de terminar su copia asíncrona. También se reforzó
la retirada de resultados rechazados frente a respuestas tardías y errores de disco.

Código del APK normal final: `8eed15ba76b399689f5e31f908ca686d2be557f1`.
Las secciones posteriores conservan el historial de las comprobaciones iniciales.
Base de integración preservada: `e0d43f4c158339402aad9f98301874ecfa474323`.
La rama `fix/jose-sprint3-evidence` propone estos cambios sobre
`integrate/kubero-api`; no se publicaron en producción.

## Resultados

La [entrega reproducible del 30 de noviembre](pruebas-replicables-jose.md) repitió
las comprobaciones con versiones fijadas y añadió dos regresiones E2E. Aprobó
383 casos Jest, cinco E2E, 32 SQLite, dos permisos y cinco arquitectura. Sus
reportes distinguen la ejecución actual de las comprobaciones Android del día
anterior. La aprobación independiente sigue pendiente en la PR #5.

| Comprobación                                         | Evidencia                                                                 | Resultado                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Formato, ESLint y TypeScript; suite completa         | [Registro](evidencias/jose-sprint3-2026-11-29/check-final.log)            | 55 suites y 374 pruebas Jest; 32 SQLite; 2 permisos; 5 arquitectura, aprobadas |
| Reconexión científica adicional con QueryClient real | [Registro](evidencias/jose-sprint3-2026-11-29/scientific-reconnect.log)   | 5 casos de la suite focalizada aprobados, incluido el caso nuevo               |
| Navegador                                            | [Registro](evidencias/jose-sprint3-2026-11-29/e2e.log)                    | 3 recorridos aprobados                                                         |
| Guardado nativo en modo avión                        | [Informe](evidencias/jose-sprint3-2026-11-29/native-seed.json)            | 6/6 comprobaciones                                                             |
| Actualización con `adb install -r`, sin borrar datos | [Informe](evidencias/jose-sprint3-2026-11-29/native-apk-upgrade.json)     | 8/8 comprobaciones                                                             |
| Nueva reapertura del candidato en modo avión         | [Informe](evidencias/jose-sprint3-2026-11-29/native-restart-offline.json) | 8/8 comprobaciones                                                             |
| Entrada normal de producto                           | [Informe](evidencias/jose-sprint3-2026-11-29/production-entry-check.json) | Exportación Android aprobada; código del ejecutable QA ausente                 |
| Firma del APK QA v2                                  | [Registro](evidencias/jose-sprint3-2026-11-29/apk-signature.txt)          | Verificada                                                                     |
| Revisión de secretos conocidos y archivos prohibidos | [Informe](evidencias/jose-sprint3-2026-11-29/secret-scan.json)            | Sin coincidencias en fuentes seguidas y recursos de APK                        |

El [manifiesto](evidencias/jose-sprint3-2026-11-29/manifest.json) contiene los
SHA-256, tamaños, versiones de herramientas y fechas de recolección. El reloj
del emulador puede diferir del anfitrión tras pausarlo durante las compilaciones;
`collectedAtHostUtc` identifica la recolección real de los informes finales.

## Matriz por tarea

| Tarea                                                 | Comprobación realizada                                                                         | Alcance                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [AQU-313](https://linear.app/aquabloom/issue/AQU-313) | Inicio, restauración de SecureStore tras reinicio/actualización, renovación rechazada y cierre | Adaptador real en Android, respuestas de autenticación sintéticas                                      |
| [AQU-314](https://linear.app/aquabloom/issue/AQU-314) | Retirada de pantalla al vencer sesión y conservación de `returnTo`; retorno tras autenticar    | Componentes React Native y navegación web con cuenta de prueba; rechazo de renovación nativo           |
| [AQU-315](https://linear.app/aquabloom/issue/AQU-315) | Dos guardados conservan un UUID y una fila                                                     | SQLite nativo                                                                                          |
| [AQU-316](https://linear.app/aquabloom/issue/AQU-316) | Varios borradores recuperados con campos y propiedad correctos                                 | Reinicio y actualización Android                                                                       |
| [AQU-325](https://linear.app/aquabloom/issue/AQU-325) | Guardado en modo avión; reinicio conserva campos, foto, ubicación sintética y estado           | Archivos y SQLite nativos; adquisición de foto/GPS sintética                                           |
| [AQU-326](https://linear.app/aquabloom/issue/AQU-326) | Retirar foto de prueba, recuperar campos y reemplazar sin cambiar UUID                         | Android y componente de vista previa                                                                   |
| [AQU-327](https://linear.app/aquabloom/issue/AQU-327) | Otra cuenta no obtiene borradores; ocultación de notas/fotos y recuperación al volver          | Almacén nativo e interfaz React Native                                                                 |
| [AQU-328](https://linear.app/aquabloom/issue/AQU-328) | Editar mantiene UUID; eliminar retira solo fila/fotos elegidas                                 | Android; confirmación/cancelación en interfaz                                                          |
| [AQU-337](https://linear.app/aquabloom/issue/AQU-337) | Refresco de lago al reconectar conserva edición, foto, fecha, UUID y estado                    | Componente React Native con respuestas de catálogo simuladas                                           |
| [AQU-338](https://linear.app/aquabloom/issue/AQU-338) | Caché por API/cuenta/lago persiste al restaurar identidad y reiniciar                          | SQLite nativo; resultados científicos sintéticos                                                       |
| [AQU-339](https://linear.app/aquabloom/issue/AQU-339) | Fecha visible offline y sustitución automática al reconectar                                   | QueryClient real e interfaz; persistencia nativa con transporte simulado                               |
| [AQU-340](https://linear.app/aquabloom/issue/AQU-340) | 401/403 eliminan resultados; no reaparecen offline ni por respuestas tardías                   | Android, SQLite real de escritorio e interfaz con errores simulados                                    |
| [AQU-349](https://linear.app/aquabloom/issue/AQU-349) | Regresión de guardado, recuperación, edición, eliminación y foto faltante                      | Candidato Android QA v2                                                                                |
| [AQU-350](https://linear.app/aquabloom/issue/AQU-350) | Instalar v2 sobre v1 conserva campos, fotos exactas y propiedad                                | Par de APK QA identificado por SHA-256; no toda versión histórica                                      |
| [AQU-351](https://linear.app/aquabloom/issue/AQU-351) | Repetición del aislamiento y regreso del propietario                                           | Candidato Android y prueba de interfaz                                                                 |
| [AQU-352](https://linear.app/aquabloom/issue/AQU-352) | Pasos, resultados, capturas, defectos y APK identificados                                      | Esta matriz y recursos de la tarjeta; referencia [AQU-288](https://linear.app/aquabloom/issue/AQU-288) |

## Defectos y repetición

1. Restaurar la identidad ejecutaba un borrado global de caché. Ahora invalida
   consultas pendientes conservando los espacios de nombres propios. El cierre
   explícito de sesión continúa purgando el caché.
2. El primer ensayo Android reprodujo el rechazo del guardado de foto porque
   `File.copy` de SDK 57 devuelve un `Promise` y no se esperaba. Se conserva el
   [informe inicial](evidencias/jose-sprint3-2026-11-29/native-initial-photo-failure.json)
   y su [captura](evidencias/jose-sprint3-2026-11-29/native-initial-photo-failure.png).
   La corrección espera la copia y comprueba el destino antes de guardar SQLite.
   Las fases finales de guardado, actualización y reinicio pasaron.
3. Se corrigió un falso negativo del ejecutable QA: comparaba objetos mediante
   JSON dependiente del orden de claves. La comparación ahora normaliza ese
   orden y sigue comprobando todos los valores y bytes de las fotografías.

## Artefactos y revisión

### Archivos descargables en GitHub

La [entrega en borrador](https://github.com/deimon005/Aquabloom-mobile/releases/tag/untagged-b744ce236176ac18ddca)
incluye el APK normal corregido, el ZIP de evidencia del cambio de lago, el video
y `SHA256SUMS.txt`. Tamaños y SHA-256 de cada archivo remoto coinciden con los
locales, según el [manifiesto de carga](evidencias/jose-sprint3-2026-11-29/github-release.json).
El código, las pruebas y la documentación están en el
[PR #5](https://github.com/deimon005/Aquabloom-mobile/pull/5).

Los binarios están fuera del historial Git. La entrega de archivos permanece en
borrador para evaluación; la PR #5 está abierta y lista para revisión y aprobación
de otro integrante. No hay una publicación en tienda ni fusión del PR.

### Corrección posterior: cierre al cambiar de lago

Se reprodujo y corrigió el fallo nativo `MLRNLayer.afterId` al pasar de Budi a
Neltume. El APK normal del commit `8eed15ba76b399689f5e31f908ca686d2be557f1`
está instalado sin borrar datos. Se verificaron nueve cambios entre cuatro lagos,
con estados de carga y cambios rápidos, conservando el mismo proceso y sin
nuevos cierres. La sesión y los resultados históricos reales se comprobaron
en pantalla. Pasaron 57 suites/383 pruebas Jest, 32 SQLite, dos permisos y cinco
arquitectura. [Causa, solución, hashes y evidencia](correccion-cambio-lagos.md).

### Actualización con catálogo real del 29 de noviembre

La versión posterior del producto es `23b17a0ba6cada387f03afb0d0205e46f9244894`.
El catálogo normal contiene 14 lagos reales y excluye los 24 registros marcados
de evaluación publicados junto a ellos. Se verificaron visualmente en Android
el catálogo, la ficha de Panguipulli con procedencia DGA y el mapa con su contorno
y cuatro estaciones reales. Los ejemplos quedan deshabilitados en este APK.

- APK local: `D:\Integracion\entregas\jose-sprint3-2026-11-29\datos-reales\AquaBloom-datos-reales-23b17a0.apk`.
- SHA-256 construido e instalado: `0fa218091ab0e58ac9449abc04bcf18ea31ccf574b446c2920120eb9641d46fd`.
- Instalación normal `com.aquabloom.mobile`, release, sin ejecutable de QA ni borrado de datos.
- Validación de código: 57 suites/382 pruebas Jest, 32 SQLite, dos permisos,
  cinco arquitectura, análisis estático y formato aprobados; tres recorridos Playwright.
- API real: salud y base de datos `ok`, 38 filas publicadas, 14 del catálogo
  filtrado y cuatro estaciones de Panguipulli; ciencia anónima rechazada con 401.
- [Verificación de instalación](evidencias/jose-sprint3-2026-11-29/datos-reales/verification.json)
  y [configuración, procedencia y límites](datos-reales-movil.md).

La ruta científica publicada queda habilitada y exige sesión. En esa primera
instalación quedaba pendiente verificar las mediciones protegidas con la cuenta
personal en el emulador; la corrección posterior documentada arriba completó
esa comprobación.
La [prueba autenticada de API](evidencias/jose-sprint3-2026-11-29/datos-reales/authenticated-api.json)
sí pasó con la cuenta personal de solo consulta: una medición histórica del
16 de abril de 2024 y una estimación experimental de Panguipulli, validadas con
los contratos de la app; la sesión temporal se revocó al terminar.
Los ensayos nativos de persistencia descritos más abajo siguen siendo pruebas
aisladas con respuestas sintéticas y no sustituyen esa comprobación.

![Catálogo real instalado](evidencias/jose-sprint3-2026-11-29/datos-reales/catalogo-real.png)

![Panguipulli con contorno y estaciones reales](evidencias/jose-sprint3-2026-11-29/datos-reales/mapa-panguipulli-real.png)

### APK normal con las correcciones instalado en el emulador

Después de los ensayos aislados se compiló la entrada normal `expo-router/entry`
del commit `8d3786fdfec859e4ed1912f872e060fb2799e816`. El APK de la aplicación
`com.aquabloom.mobile` se instaló mediante `adb install -r`, sin borrar datos,
y se abrió su `MainActivity` en el emulador visible. El hash del APK instalado
se comparó con el artefacto y coincide. Esto sustituye el APK de evaluación
anterior que se había abierto inicialmente.

- Archivo local: `D:\Integracion\entregas\jose-sprint3-2026-11-29\producto-corregido\AquaBloom-corregida-8d3786f.apk`.
- SHA-256: `4c7f172bb80276c0a39978bceb77145574d64a47476ee4ab51ee692708a1e8bc`.
- El mapa de fuentes del bundle acredita `await source.copy(target)` y la
  invalidación de consultas sin borrado global al restaurar identidad.
- Compilación release normal, firma comprobada y ejecutable de QA ausente.
- La revisión de secretos conocidos del APK no encontró coincidencias.
- La API volvió a responder salud/base de datos `ok`, con catálogo de 38 lagos.
- [Verificación de instalación y hashes](evidencias/jose-sprint3-2026-11-29/producto-corregido/verification.json).

Esta instalación anterior fue local para verificación manual, sin despliegue en el
servidor ni publicación en una tienda. La consulta científica real sigue con
su configuración previa en ese APK; la actualización de datos reales indicada
arriba lo sustituye y habilita la ruta autenticada publicada.

### APK e informes del ensayo aislado

Emulador Android 17/API 37, x86_64, con almacenamiento temporal de pruebas.
Paquete aislado: `com.aquabloom.mobile.joseqa`. Los dos APK son de QA, depurables
y con datos sintéticos; no son una publicación del producto. Están disponibles
en `D:\Integracion\entregas\jose-sprint3-2026-11-29` como
`jose-qa-v1.apk` y `jose-qa-v2.apk`. Linear rechazó su adjunto por el límite de
10 MB del plan gratuito; los informes y capturas sí pueden adjuntarse.

Inicialmente, la [plantilla](../.github/pull_request_template.md) motivó mantener
las tareas en **In Review** hasta la revisión y aceptación. Posteriormente José
pidió expresamente marcarlas como listas; las 16 se cerraron como **Done** por
esa instrucción. La revisión de otro integrante permanece pendiente en GitHub.

Las cuentas, sesiones, coordenadas, fotografías y respuestas científicas son
sintéticas. Las pruebas no certifican cámara/GPS físicos, permisos científicos
del Gateway real ni activación personal de MFA. La API pública de Kubero sí
respondió salud/base de datos `ok` y catálogo de 38 lagos en esta ejecución.
Persisten tres avisos de dependencias documentados en el
[registro de seguridad y arquitectura](seguridad-arquitectura-jose-sprint3.md).

Procedimiento reproducible: [qa/README.md](../qa/README.md).

![Actualización Android aprobada](evidencias/jose-sprint3-2026-11-29/native-apk-upgrade.png)

![Controles finales de caché y sesión](evidencias/jose-sprint3-2026-11-29/native-final-bottom.png)
