# Matriz de cierre móvil del Sprint 3

Responsable Franco Oyarzo. Estado de la evidencia al 26 de noviembre de 2026.
Los enlaces identifican las tarjetas del proyecto Sprint 3 - Mobile.

## Registro histórico

Los resultados de esta sección corresponden a los builds del Sprint 3 y al
estado registrado en Linear. La aceptación del candidato Android del PR #19
se revisa por separado con el APK instalado del commit evaluado.

| Tarjeta                                               | Resultado y evidencia                                                                                                       | Pendiente de aceptación             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| [AQU-317](https://linear.app/aquabloom/issue/AQU-317) | Done. Prueba web de carga, vacío, filtros y reintento.                                                                      | —                                   |
| [AQU-318](https://linear.app/aquabloom/issue/AQU-318) | Done. Prueba web con tres respuestas 503 y recuperación manual.                                                             | —                                   |
| [AQU-319](https://linear.app/aquabloom/issue/AQU-319) | Done. Ficha web con Panguipulli y estaciones vacías de prueba.                                                              | —                                   |
| [AQU-320](https://linear.app/aquabloom/issue/AQU-320) | Línea base priorizada con foco de TalkBack y texto al 150 % en Android 16.                                                  | Validado en Android.                |
| [AQU-329](https://linear.app/aquabloom/issue/AQU-329) | Diálogo nativo denegado, aviso de recuperación y nota conservada.                                                           | Validado en Android.                |
| [AQU-330](https://linear.app/aquabloom/issue/AQU-330) | Permiso desde Ajustes, retorno sin captura automática y posición simulada sólo tras pulsar la acción.                       | Validado en Android.                |
| [AQU-331](https://linear.app/aquabloom/issue/AQU-331) | Done. Prueba web de guardado local incompleto y reconexión.                                                                 | —                                   |
| [AQU-332](https://linear.app/aquabloom/issue/AQU-332) | TalkBack al 150 %, error de fecha anunciado, foco en Nota y reapertura del borrador.                                        | Validado en Android.                |
| [AQU-341](https://linear.app/aquabloom/issue/AQU-341) | Pruebas de componentes y web verifican punto, valor, unidad, fecha UTC, escena, modelo, dataset y ausencias.                | Done en Linear.                     |
| [AQU-342](https://linear.app/aquabloom/issue/AQU-342) | Pruebas de componentes para vacío, coordenadas ausentes, HTTP 503 y HTTP 403. El ejemplo sin coordenadas conserva su ficha. | Done en Linear.                     |
| [AQU-343](https://linear.app/aquabloom/issue/AQU-343) | Recorrido con etiqueta de datos sintéticos y condición experimental, sin tráfico a rutas científicas.                       | Done en Linear.                     |
| [AQU-344](https://linear.app/aquabloom/issue/AQU-344) | Lectura de la lista, ficha, trabajo y aviso sin conexión con TalkBack.                                                      | Validado con la demostración local. |
| [AQU-353](https://linear.app/aquabloom/issue/AQU-353) | Revisión de permisos, foco, texto al 150 % y persistencia. Hallazgos priorizados.                                           | Validado en Android.                |
| [AQU-354](https://linear.app/aquabloom/issue/AQU-354) | [Guion de presentación](./sprint3-guion-demo-franco.md) con sesión, mapa, captura y recuperación.                           | Done en Linear.                     |
| [AQU-355](https://linear.app/aquabloom/issue/AQU-355) | [Guía de Android](./sprint3-guia-android-franco.md) contrastada con el APK de QA, reintento, permisos y reapertura.         | Validado en Android.                |
| [AQU-356](https://linear.app/aquabloom/issue/AQU-356) | Esta matriz registra evidencia o bloqueo para cada tarjeta asignada.                                                        | Done en Linear.                     |

La [evidencia de Android](./sprint3-evidencia-android-franco.md) contiene el
recorrido, la revisión de accesibilidad y los enlaces de cada captura. El
[APK de QA de la rama](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/30f847f7-66a2-4413-9338-d05d1f95c65e)
se generó desde `7fb2cc2` e incluye la corrección de AQU-288. Usa un paquete separado y datos sintéticos.

El 26 de noviembre el preview conectado al backend seguía devolviendo
HTTP 500 en `/lakes?page=1&limit=1` y `/health` informaba `degraded`. El
resultado de la comprobación posterior aparece en la auditoría siguiente.

## Cobertura automatizada del 4 de diciembre de 2026

Base revisada `5ba9dff` de `deimon005/Aquabloom-mobile`, con las
correcciones de esta rama. El registro de Linear del equipo a las 01:45
mostraba las 16 tarjetas en **Done**. Ese estado corresponde a la captura
de esa hora.

| Tarjeta | Cobertura local, documental y evidencia histórica                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AQU-317 | `CatalogScreen.test.tsx` cubre carga, error y vacíos general y filtrado.                                                                                                                                                                   |
| AQU-318 | `catalogRecovery.test.ts` verifica dos reintentos acotados ante HTTP 503. La recuperación en Android se comprueba con el caso nativo de la sección de aceptación.                                                                          |
| AQU-319 | Los parsers aceptaron Lago Panguipulli y sus cuatro estaciones del Gateway. `detailFlow.test.tsx` cubre lista vacía y error de estaciones por separado.                                                                                    |
| AQU-320 | La escala al 150 % y la lectura con TalkBack corresponden al registro nativo archivado del Sprint 3.                                                                                                                                       |
| AQU-329 | `captureFlow.test.tsx` comprueba denegación, conservación de los campos y reintento. El diálogo del sistema está en la evidencia nativa.                                                                                                   |
| AQU-330 | `captureFlow.test.tsx` cubre el retorno desde Ajustes y exige una acción explícita antes de capturar ubicación. La evidencia Android registra el flujo con posición simulada.                                                              |
| AQU-331 | `ObservationScreen.test.tsx`, `offlineFlow.test.tsx` y `observation-store.test.mjs` cubren recuperación local, reconexión y SQLite. Se añadieron regresiones por fallo de lectura local con el catálogo indisponible y por anillos vacíos. |
| AQU-332 | `ObservationForm.test.tsx` y `captureFlow.test.tsx` comprueban validación y separación de errores del formulario. El anuncio de TalkBack, el paso a Nota y la reapertura constan en la evidencia Android.                                  |
| AQU-341 | `scientificScreens.test.tsx` comprueba punto, valor, unidad, fecha UTC y procedencia disponible o ausente.                                                                                                                                 |
| AQU-342 | `scientificScreens.test.tsx` cubre vacío, coordenadas ausentes, 503 y 403. La ficha conserva la información disponible aunque el punto quede fuera del mapa.                                                                               |
| AQU-343 | `scientificSource.test.ts` y `scientificScreens.test.tsx` comprueban la selección de origen y el ingreso explícito al ejemplo local con datos de prueba.                                                                                   |
| AQU-344 | La lectura con TalkBack de lista, ficha, trabajo y aviso sin conexión se documentó con el APK archivado. El criterio en el candidato se registra en la aceptación nativa.                                                                  |
| AQU-353 | Se revisaron los flujos automatizados de permisos, formulario y persistencia. Las pruebas de fuente ampliada y TalkBack del Sprint 3 corresponden al APK archivado.                                                                        |
| AQU-354 | Se actualizó el [guion](./sprint3-guion-demo-franco.md) con recorridos distintos para el Gateway institucional y el catálogo sintético de Android QA.                                                                                      |
| AQU-355 | Se actualizó la [guía](./sprint3-guia-android-franco.md) para identificar perfil, commit, SHA-256 y paquete, reproducir el reintento y verificar el borrador tras detener el proceso.                                                      |
| AQU-356 | Esta auditoría registra evidencia por tarjeta y el alcance de cada entorno.                                                                                                                                                                |

### Catálogo institucional

`pnpm run qa:preview https://api-aquabloom-sur.inf.uct.cl/api/v1` devolvió
200 en `/health` con estado `ok` y en `/lakes?page=1&limit=1`. La
búsqueda con `text=Panguipulli` devolvió dos registros. El ítem exacto
**Lago Panguipulli** y su detalle compartieron el UUID
`e8ed7889-d7f1-587a-84d0-ee1710418947`. Los parsers del cliente aceptaron
el listado, detalle y estaciones. El mapa interpretó un polígono y cuatro
puntos de estaciones asociados a ese UUID.

El recorrido [AQU-322](./evidencias/aqu-322-panguipulli-real-2026-12-04.md)
también registra la integración Android con ese mismo lago. Las pruebas de
403, 503 y catálogo vacío usan respuestas controladas. La verificación
contra el Gateway se limitó a lecturas públicas del catálogo.

## Aceptación nativa del PR #19

La evaluación del producto requiere el perfil `preview` de la revisión
`8ea8463e057c8ed01e952e96b31554e0633171af`, instalado con el paquete
`com.aquabloom.mobile`. El perfil `android-qa` de esa misma revisión
permite inyectar escenarios de prueba con otra instalación y una cuenta
sintética. Registrar por separado los resultados de los dos perfiles.

La prueba al 150 % sobre el APK del PR #16 quedó interrumpida por System UI.
El [registro Android archivado](./sprint3-evidencia-android-franco.md)
documenta los recorridos previos de permisos, TalkBack y SQLite.
La [validación del candidato Android](./sprint3-franco-validacion-candidato-android.md)
identifica los builds de esta revisión y especifica los pasos y la evidencia
que requiere cada tarjeta.

### Reproducción

Ejecutar `pnpm install --frozen-lockfile` y `pnpm run check` para revisar
formato, lint, tipos, Jest, SQLite y la configuración Android.
`pnpm run test:contracts` contrasta los contratos OpenAPI y sus tipos.
`pnpm run test:smoke` comprueba la sonda HTTP de preview.

La aceptación móvil requiere identificar el APK instalado y ejecutar los
casos de sistema operativo del procedimiento Android.
