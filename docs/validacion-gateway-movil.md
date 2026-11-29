# Validación Android con el Gateway

Usa Node 24.3 y `pnpm install --frozen-lockfile`. Configura estas variables en
la sesión de terminal para ejecutar `pnpm run smoke:gateway`:

| Variable                         | Qué debe contener                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `AQUABLOOM_GATEWAY_URL`          | URL HTTPS de staging, con sufijo `/api/v1`. El comando también acepta HTTP en loopback para pruebas locales. |
| `AQUABLOOM_TEST_JWT`             | JWT temporal de una cuenta de prueba autorizada. Inyéctalo en la sesión desde el gestor del equipo.          |
| `AQUABLOOM_TEST_JOB_ID`          | UUID de un trabajo científico existente para comprobar su estado.                                            |
| `AQUABLOOM_TEST_ORGANIZATION_ID` | UUID de la organización a la que pertenecen la cuenta de prueba y el trabajo.                                |

El comando verifica salud, sesión, catálogo, detalle y geometría con los
esquemas y funciones que usa el móvil. Si recibe un trabajo de prueba, también
valida el estado en `/executions/{job_id}`. La salida indica qué comprobaciones
pasaron o quedaron bloqueadas sin incluir el JWT ni perfiles. Un código de
salida distinto de cero indica una comprobación incompleta o fallida.

Para probar el recorrido del trabajo en un APK de staging, configura el mismo
Gateway en `EXPO_PUBLIC_API_URL`, la URL y clave publicable del Auth de staging,
y el UUID de la organización en `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID`.
La configuración del UUID habilita la consulta del trabajo y el Gateway
comprueba la membresía del usuario. Deja `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false`
hasta que Web/API publique el contrato del listado por lago.

| Tarea                                                 | Evidencia de aceptación en staging                                                                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [AQU-322](https://linear.app/aquabloom/issue/AQU-322) | Obtener listado y detalle de Panguipulli, comprobar que ambos devuelven el mismo UUID y abrir la ficha desde el catálogo del móvil.                                                            |
| [AQU-323](https://linear.app/aquabloom/issue/AQU-323) | Comparar las coordenadas publicadas con el polígono y el encuadre observados en MapLibre Android. Los límites calculados por el comando sirven para el contraste.                              |
| [AQU-345](https://linear.app/aquabloom/issue/AQU-345) | Confirmar las rutas públicas de estimaciones por lago y detalle, los estados y el modelo de organización activa. Verificar respuesta válida, lista vacía, esquema inválido y rechazo.          |
| [AQU-346](https://linear.app/aquabloom/issue/AQU-346) | Comparar UUID, coordenadas, valor y unidad de una estimación real con el marcador y la ficha.                                                                                                  |
| [AQU-347](https://linear.app/aquabloom/issue/AQU-347) | Abrir un trabajo activo, observar la actualización hasta el estado terminal y repetir saliendo de la pantalla mientras sigue activo. Comprobar que las solicitudes se detienen en ambos casos. |
| [AQU-348](https://linear.app/aquabloom/issue/AQU-348) | En Android, acceder al mismo resultado con dos cuentas de prueba. La autorizada debe recibir los datos y la restringida debe recibir el `403` o `404` acordado sin datos previos visibles.     |
| [AQU-359](https://linear.app/aquabloom/issue/AQU-359) | Ejecutar la prueba contra staging y conservar los resultados de salud, sesión, catálogo, detalle y ciencia disponible.                                                                         |

El control de trabajos sigue los [ejemplos versionados de Web/API](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/48428bd67c82e29f8817e7c4a03bc75af57128d0/docs/mobile-client-examples.md#32-consultar-el-estado-polling).
