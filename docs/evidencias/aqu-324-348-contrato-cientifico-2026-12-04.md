# AQU-324 → AQU-345 → AQU-346 / AQU-347 / AQU-348 · Verificación del contrato científico móvil

**Fecha de verificación:** 4 de diciembre de 2026

**Alcance:** grupo científico dependiente de Sprint 3 Mobile ([AQU-324](https://linear.app/aquabloom/issue/AQU-324), [AQU-345](https://linear.app/aquabloom/issue/AQU-345), [AQU-346](https://linear.app/aquabloom/issue/AQU-346), [AQU-347](https://linear.app/aquabloom/issue/AQU-347), [AQU-348](https://linear.app/aquabloom/issue/AQU-348)), enlazado con los antecedentes [AQU-247](https://linear.app/aquabloom/issue/AQU-247) y [AQU-248](https://linear.app/aquabloom/issue/AQU-248).

---

## 1. Contraste real contra el Gateway desplegado (AQU-324)

El 4 de diciembre de 2026 se consultó directamente el Gateway publicado (`https://api-aquabloom-sur.inf.uct.cl`) y se contrastó con el código fuente del repositorio `aquabloom-sur` en la misma revisión desplegada (`831e2cb`).

| Comprobación en vivo               | Ruta consultada                                                                                        | Resultado observado                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Salud del servicio                 | `GET https://api-aquabloom-sur.inf.uct.cl/api/v1/health`                                               | HTTP `200`, `revision: "831e2cb"`, `status: "ok"`, `database.status: "ok"`, `engine: "postgresql"`                                                                                                          |
| Esquema OpenAPI publicado          | `GET https://api-aquabloom-sur.inf.uct.cl/openapi.json`                                                | HTTP `200`, publica `GET /api/v1/lakes/{lake_id}/estimates` (`EstimateListOutput`, `EstimatePointOutput`) y `GET /api/v1/executions/{job_id}` (`JobStatus`, `ScientificJobType`, `ScientificJobStatusEnum`) |
| Rechazo sin sesión en estimaciones | `GET https://api-aquabloom-sur.inf.uct.cl/api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/estimates` | HTTP `401`                                                                                                                                                                                                  |
| Rechazo sin sesión en trabajos     | `GET https://api-aquabloom-sur.inf.uct.cl/api/v1/executions/44444444-4444-4444-8444-444444444444`      | HTTP `401`                                                                                                                                                                                                  |

Detalle completo de rutas, cabeceras, esquemas y códigos de error en [`docs/scientific-mobile-contract.md`](../scientific-mobile-contract.md).

---

## 2. Estado por tarjeta y evidencia reproducible

| Tarjeta                                               | Criterio de aceptación                                                          | Estado técnico en esta rama                                                                                                                                                                         | Evidencia automatizada reproducible                                                                                                                                                                                                                                                                                                                                                    | Pendiente externo para certificación en entorno real                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [AQU-324](https://linear.app/aquabloom/issue/AQU-324) | Documentar rutas, campos y errores y enlazar AQU-247 y AQU-248                  | Completo en contrato y documentación                                                                                                                                                                | [`contracts/scientific.proposal.openapi.json`](../../contracts/scientific.proposal.openapi.json), [`src/types/scientific.proposal.generated.ts`](../../src/types/scientific.proposal.generated.ts), [`docs/scientific-mobile-contract.md`](../scientific-mobile-contract.md), `pnpm run test:contracts`                                                                                | Ninguno para las rutas publicadas en `831e2cb`; `/api/v1/predictions/{prediction_id}` sigue siendo candidata no publicada en OpenAPI del Gateway         |
| [AQU-345](https://linear.app/aquabloom/issue/AQU-345) | Probar respuesta válida, vacío, esquema inválido y rechazo                      | Completo contra esquema publicado `831e2cb`                                                                                                                                                         | [`estimatesApi.test.ts`](../../src/features/scientific/__tests__/estimatesApi.test.ts), [`jobsApi.test.ts`](../../src/features/scientific/__tests__/jobsApi.test.ts), [`scientificSource.test.ts`](../../src/features/scientific/__tests__/scientificSource.test.ts)                                                                                                                   | Ejecutar contra respuesta autenticada real del Gateway cuando existan credenciales de prueba                                                             |
| [AQU-346](https://linear.app/aquabloom/issue/AQU-346) | UUID, coordenadas, valor y unidad coinciden con el resultado del Gateway        | Verificado con fixture sintético exacto del contrato `831e2cb` para Lago Panguipulli (`e8ed7889-d7f1-587a-84d0-ee1710418947`)                                                                       | [`EstimateInfoSheet.tsx`](../../src/features/map/presentation/EstimateInfoSheet.tsx), [`EstimateDetail.tsx`](../../src/features/scientific/presentation/EstimateDetail.tsx), [`scientificGatewayAcceptance.test.tsx`](../../src/features/scientific/__tests__/scientificGatewayAcceptance.test.tsx) (`AQU-346`)                                                                        | Falta sesión autorizada y resultado real persistido en `api-aquabloom-sur.inf.uct.cl` para contrastar en Android                                         |
| [AQU-347](https://linear.app/aquabloom/issue/AQU-347) | Actualizar mientras esté activo y detener al terminar o salir de pantalla       | Verificado con `QueryClientProvider` real, `pending`/`queued`/`running` cada 5 s, parada en `completed`/`failed`/`cancelled` y cancelación `AbortSignal` + desmontaje por `useIsFocused` al salir   | [`useScientific.ts`](../../src/features/scientific/application/useScientific.ts), [`[jobId].tsx`](../../src/app/scientific/jobs/[jobId].tsx), [`ScientificJobRoute.test.tsx`](../../src/features/scientific/__tests__/ScientificJobRoute.test.tsx), [`scientificGatewayAcceptance.test.tsx`](../../src/features/scientific/__tests__/scientificGatewayAcceptance.test.tsx) (`AQU-347`) | Falta UUID real de trabajo científico y `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID` de staging para ejecutarlo en vivo                                  |
| [AQU-348](https://linear.app/aquabloom/issue/AQU-348) | Cuenta autorizada consulta y restringida recibe rechazo sin exposición de datos | Verificado con dos cuentas sintéticas (autorizada vs restringida `403`/`404`), aislamiento de clave de caché, purga ante `401`/`403`/`404`, `gcTime: 0` en trabajos y ocultamiento de trazas crudas | [`useScientific.test.tsx`](../../src/features/scientific/__tests__/useScientific.test.tsx), [`scientificScreens.test.tsx`](../../src/features/scientific/__tests__/scientificScreens.test.tsx), [`scientificGatewayAcceptance.test.tsx`](../../src/features/scientific/__tests__/scientificGatewayAcceptance.test.tsx) (`AQU-348`)                                                     | Faltan dos cuentas reales (autorizada y restringida) en el Gateway y la ejecución manual en APK Android con `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID` |

---

## 3. Comandos reproducibles

### Validación automatizada sin secretos

```sh
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm run test:contracts
pnpm run test -- src/features/scientific src/features/map/__tests__/MapScreen.test.tsx
pnpm run test
pnpm run test:offline
pnpm run test:capture-config
pnpm run test:smoke
```

### Protocolo para repetir AQU-346 / AQU-347 / AQU-348 en Android con credenciales reales

No se guardan contraseñas, JWTs ni identificadores privados en el repositorio. Cuando el equipo provea una cuenta autorizada, una cuenta restringida, un UUID de organización y un UUID de trabajo en `https://api-aquabloom-sur.inf.uct.cl/api/v1`:

1. Compilar o ejecutar el build de integración con `EXPO_PUBLIC_API_URL=https://api-aquabloom-sur.inf.uct.cl/api/v1` y `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID=<UUID_ORG_STAGING>`.
2. Iniciar sesión con la cuenta autorizada, abrir **Mapa → Lago Panguipulli** y **Estimaciones del lago**, y contrastar UUID, coordenadas (`latitude, longitude`), valor y unidad frente a `GET /api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/estimates` (AQU-346).
3. Navegar a `/scientific/jobs/<UUID_TRABAJO>`, observar la transición de estado activo (`pending`/`queued`/`running`) hasta estado terminal (`completed`/`failed`/`cancelled`) y repetir retrocediendo desde la pantalla mientras está activo para confirmar que cesan las peticiones a `GET /api/v1/executions/<UUID_TRABAJO>` (AQU-347).
4. Cerrar sesión, iniciar sesión con la cuenta restringida (o sin membresía activa en la organización), intentar abrir las mismas estimaciones y el mismo trabajo y verificar que se muestra el rechazo seguro (`403` o `404`) sin mostrar datos previos de la cuenta autorizada ni trazas internas (AQU-348).
