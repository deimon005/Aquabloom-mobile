# Contrato científico móvil y contraste con la API desplegada

**Fecha de verificación:** 2026-12-04  
**Cliente móvil revisado:** `demian/sprint-4` (actualizado para AQU-345 sobre `deimon005/main` `ea1600f`; revisión inicial AQU-324 en `8d1d9b5`) ([`src/features/scientific`](../src/features/scientific), [`contracts/scientific.proposal.openapi.json`](../contracts/scientific.proposal.openapi.json))  
**Gateway desplegado revisado:** `https://api-aquabloom-sur.inf.uct.cl` (`/api/v1/version` commit `831e2cb`, [`openapi.json`](https://api-aquabloom-sur.inf.uct.cl/openapi.json))

## Referencias e incidencias enlazadas

- **AQU-247:** [M2-01 Acordar el contrato móvil de estimaciones](https://linear.app/aquabloom/issue/AQU-247/m2-01-acordar-el-contrato-movil-de-estimaciones)
- **AQU-248:** [M2-02 Actualizar tipos científicos desde OpenAPI](https://linear.app/aquabloom/issue/AQU-248/m2-02-actualizar-tipos-cientificos-desde-openapi)
- **AQU-324 (evidencia reproducible):** [Evidencia AQU-324](./evidencias/aqu-324-contrato-cientifico-2026-12-04.md)
- **AQU-345 (evidencia móvil):** [Evidencia AQU-345](./evidencias/aqu-345-contrato-gateway-movil-2026-12-04.md)
- **OpenAPI publicado del gateway:** <https://api-aquabloom-sur.inf.uct.cl/openapi.json>
- **Dominios del backend (`831e2cb`):** <https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/app/domains>

> Estado: **contrato y adaptador móvil alineados con el Gateway `831e2cb` (AQU-345)**. Se validaron en móvil respuestas válidas, vacías, esquemas inválidos y rechazos mediante pruebas unitarias/integración con dobles HTTP, y se confirmó el rechazo `401` sin sesión contra el Gateway real; las respuestas autenticadas `200`/`403`/`404` contra staging quedan pendientes por ausencia de credenciales en esta verificación.

---

## 1. Rutas y autenticación (OpenAPI, backend `831e2cb`, cliente `8d1d9b5` y llamadas observadas)

| Ruta (`baseUrl` `/api/v1`)                 | OpenAPI desplegado (`831e2cb`)                                                                                                                                                                  | Cliente móvil (`8d1d9b5`)                                                                                                                                                                                                                                                                                                                                                                                 | Llamada sin credenciales (`2026-12-04`)                                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/lakes/{lake_id}/estimates`    | Publicada. Requiere `Authorization: Bearer <token>`. Parámetros: `lake_id` (`uuid`, path), `include_satellite` (`bool`, query, default `false`). Lee de PostgreSQL (`Cache-Control: no-store`). | Usada en modo `live` por [`fetchLakeEstimates`](../src/features/scientific/data/estimatesApi.ts) con `Bearer` automático ([`api.ts`](../src/infrastructure/http/api.ts)); envía `?include_satellite=true` si el usuario activa satelital.                                                                                                                                                                 | HTTP `401` (`{"error":"HTTP Error","message":"Not authenticated","correlation_id":"..."}`).                             |
| `GET /api/v1/executions/{job_id}`          | Publicada. Requiere `Authorization: Bearer <token>` y cabecera obligatoria `X-Organization-ID` (`uuid`). Lee de PostgreSQL (`Cache-Control: no-store`).                                         | **Alineada (AQU-345).** [`fetchScientificJob`](../src/features/scientific/data/jobsApi.ts) valida UUID de trabajo y organización, envía `Bearer` + `X-Organization-ID` y parsea `JobStatus`. En `live` requiere contexto de organización válido (`organizationId` o `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID` dev/staging; deshabilitado en `androidQa` o `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false`). | HTTP `401` (`{"error":"HTTP Error","message":"Not authenticated","correlation_id":"..."}`).                             |
| `GET /api/v1/executions/{job_id}/artifact` | Publicada. Requiere `Authorization: Bearer <token>` y `X-Organization-ID` (`uuid`). Devuelve metadatos del artefacto para trabajos `training`.                                                  | **Fuera de alcance AQU-345 (no consumida).**                                                                                                                                                                                                                                                                                                                                                              | HTTP `401` (`{"error":"HTTP Error","message":"Not authenticated","correlation_id":"..."}`).                             |
| `GET /api/v1/scientific/jobs/{job_id}`     | **Ausente** en `openapi.json` del gateway desplegado.                                                                                                                                           | **Retirada en AQU-345.** Reemplazada por `/executions/{job_id}` en `contracts/scientific.proposal.openapi.json` y `jobsApi.ts`.                                                                                                                                                                                                                                                                           | HTTP `503` (`{"error":"ServiceUnavailable","message":"La dependencia solicitada no está disponible.","details":null}`). |

### Estado de dependencias y alcance de la caché móvil

- **Dependencias (`/api/v1/health/dependencies` el `2026-12-04`):** el gateway `831e2cb` reportó `status: "degraded"` con `database` (`postgresql`) en `status: "ok"`, `healthy: true`, mientras `scientific` y `satellite` reportaron `status: "error"`, `healthy: false`. En el código backend `831e2cb`, `GET /api/v1/lakes/{lake_id}/estimates`, `GET /api/v1/executions/{job_id}` y `GET /api/v1/executions/{job_id}/artifact` consultan PostgreSQL directamente, por lo que no debe extrapolarse el estado degradado de `scientific`/`satellite` a estas consultas sobre BD (aunque el acoplamiento con datos satelitales frescos cuando `include_satellite=true` o la compatibilidad autenticada real requieren verificación con credenciales).
- **Activación y caché en el móvil (`useEstimates`):** la consulta `live` de estimaciones está activa por defecto salvo en `androidQa` o con `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false` ([`scientificSource.ts`](../src/features/scientific/application/scientificSource.ts)). [`useEstimates`](../src/features/scientific/application/useScientific.ts) persiste en caché local (`loadCachedCatalog` / `catalogCache`) con scope `[env.apiUrl, 'scientific-estimates-v2', user.id, includeSatellite ? 'satellite' : 'historical']` y clave `lakeId.toLowerCase()`, **sin** incluir identificador de organización.

---

## 2. Campos por recurso y diferencias entre OpenAPI, backend y cliente

### 2.1 `GET /api/v1/lakes/{lake_id}/estimates` (`EstimateListOutput` / `EstimateListResponse`)

| Campo          | OpenAPI desplegado (`EstimateListOutput`)                                       | Código backend (`schemas_estimates.py`)                     | Cliente móvil (`estimateDto.ts` / `estimate.ts`)                                                              | Diferencia / observación                                                                         |
| -------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `items`        | `EstimatePointOutput[]`, obligatorio, `maxItems: 2500`                          | Obligatorio (`max_length=2500`)                             | `EstimatePoint[]`, obligatorio                                                                                | Alineado; `parseLakeEstimates` valida además que cada `item.lake_id` coincida con el solicitado. |
| `model_status` | `"experimental"` (`const`), obligatorio                                         | `Literal["experimental"]`, obligatorio                      | `z.literal('experimental')`, obligatorio                                                                      | Alineado.                                                                                        |
| `scope`        | `"historical_dataset_points" \| "historical_and_satellite_points"`, obligatorio | `Literal[...]` obligatorio                                  | `z.enum(['historical_dataset_points', 'historical_and_satellite_points'])`, obligatorio                       | Alineado.                                                                                        |
| `measurements` | `object[] \| null`, opcional (`maxItems: 2000`)                                 | `list[dict[str, Any]] \| None = None`; omitido si es `None` | Validado como `z.array(z.record(z.string(), z.unknown())).nullable().optional()` y **descartado** al retornar | El cliente valida el tipo si está presente, pero no expone `measurements`.                       |

#### Elemento `EstimatePointOutput` / `EstimatePoint`

| Campo                | OpenAPI desplegado (`EstimatePointOutput`)                   | Cliente móvil (`estimateDto.ts`)                               | Diferencia / observación                                                              |
| -------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `id`                 | `string` (`uuid`), obligatorio                               | `catalogId` (`uuid`), obligatorio                              | Alineado.                                                                             |
| `lake_id`            | `string` (`uuid`), obligatorio                               | `catalogId` (`uuid`), obligatorio                              | Alineado; debe coincidir con el `lake_id` pedido.                                     |
| `point_id`           | `string`, obligatorio                                        | `z.string().min(1)`, obligatorio                               | Cliente exige cadena no vacía.                                                        |
| `value`              | `number`, obligatorio                                        | `z.number().finite()`, obligatorio                             | Cliente exige número finito.                                                          |
| `unit`               | `string`, obligatorio                                        | `z.string().min(1)`, obligatorio                               | Cliente exige cadena no vacía.                                                        |
| `variable`           | `string`, obligatorio                                        | `z.string().min(1)`, obligatorio                               | Cliente exige cadena no vacía.                                                        |
| `observed_at`        | `string` (`date-time`), obligatorio                          | `z.iso.datetime({ offset: true })`, obligatorio                | Cliente requiere zona/offset explícito (`Z` o `±HH:MM`).                              |
| `status`             | `string`, obligatorio                                        | `z.string().min(1)`, obligatorio                               | Cliente exige cadena no vacía.                                                        |
| `warnings`           | `string[]`, obligatorio                                      | `z.array(z.string())`, obligatorio                             | Alineado.                                                                             |
| `latitude`           | `number \| null`, opcional (omitido si es `null` en backend) | `z.number().finite().min(-90).max(90).nullable().optional()`   | Compatible con omisión (`exclude_none`) o `null`; cliente valida rango geográfico.    |
| `longitude`          | `number \| null`, opcional (omitido si es `null` en backend) | `z.number().finite().min(-180).max(180).nullable().optional()` | Compatible con omisión (`exclude_none`) o `null`; cliente valida rango geográfico.    |
| `scene_id`           | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| `model_id`           | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| `model_version`      | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| `dataset_id`         | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| `dataset_version`    | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| `source`             | `"satellite_acquisition" \| null`, opcional                  | `z.literal('satellite_acquisition').nullable().optional()`     | Compatible con omisión o `null`.                                                      |
| `processing_version` | `string \| null`, opcional                                   | `z.string().nullable().optional()`                             | Compatible con omisión o `null`.                                                      |
| Campos extra         | Permitidos (`additionalProperties: true` / `extra="allow"`)  | Stripped por `z.object(...)` en `parseLakeEstimates`           | Cualquier campo adicional de predicción del servidor es ignorado por el parser móvil. |

### 2.2 Trabajos científicos: `GET /api/v1/executions/{job_id}` (`JobStatus`) vs. cliente móvil (AQU-345)

| Concepto / campo          | OpenAPI desplegado (`JobStatus` en `/api/v1/executions/{job_id}`)                                                             | Cliente móvil (`jobDto.ts` / `job.ts` tras AQU-345)                                                               | Observación                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Identificador             | `job_id` (`uuid`), obligatorio                                                                                                | Validado con `catalogId` y comparado con `jobId`; mapeado a `id` en `ScientificJob`                               | Alineado (`parseGatewayJob`).                                                         |
| Tipo y configuración      | `job_type` (`training \| modeling \| estimation`), `config` (`object`), obligatorios                                          | Validados en `gatewayJobSchema`; `job_type` expuesto en UI (`JobState`); `config` descartado al dominio           | Alineado; `config` no se expone en UI para evitar filtrar detalles internos.          |
| Estados                   | `pending`, `queued`, `running`, `completed`, `failed`, `cancelled`                                                            | Todos modelados en `scientificJobStatuses`; activos (`pending`, `queued`, `running`) con polling cada 5 s en vivo | Alineado.                                                                             |
| Progreso                  | Ausente                                                                                                                       | Opcional (`progress?: number \| null`) solo para fixtures locales de demostración                                 | `JobState` muestra `Progreso no informado por la API.` si falta.                      |
| Fechas                    | `created_at` (`date-time` obligatorio), `started_at`/`completed_at`/`updated_at` (`date-time \| null`)                        | Validados en `gatewayJobSchema` con offset explícito; `updated_at` nullable (`No informado` en UI si es `null`)   | Alineado.                                                                             |
| Resultados y trazabilidad | `result`, `traceability_evidence`, `dataset_version_id`, `model_version_id`, `scene_id`, `requested_by` (opcionales/nullable) | Validados estructuralmente en `gatewayJobSchema` y descartados en `parseGatewayJob`                               | Conservador; evita exponer trazas/rutas internas no requeridas en la vista de estado. |
| Error                     | `error_message` (`string \| null`), opcional                                                                                  | Validado como `string \| null` y **descartado** en `parseGatewayJob`; nunca se renderiza en `JobState`            | Alineado y seguro frente a filtración de errores SQL/internos.                        |

### 2.3 `GET /api/v1/executions/{job_id}/artifact` (`ModelArtifactResponse`)

- **OpenAPI desplegado (`831e2cb`):** devuelve metadatos para trabajos `training` con campos obligatorios `id` (`uuid`), `job_id` (`uuid`), `filename` (`string`), `content_type` (`string`), `file_size` (`integer >= 1`), `checksum` (`string`, SHA-256 hex de 64 caracteres) y `created_at` (`date-time`). La ruta en disco (`storage_path`) no se expone.
- **Cliente móvil (`8d1d9b5`):** sin adaptador, tipos ni pantalla para artefactos.

---

## 3. Errores documentados, observados y manejo en el cliente móvil

### 3.1 Códigos HTTP por ruta

| Ruta                                       | OpenAPI desplegado (`831e2cb`)           | Propuesta móvil (`scientific.proposal.openapi.json`) | Observado sin credenciales (`2026-12-04`) |
| ------------------------------------------ | ---------------------------------------- | ---------------------------------------------------- | ----------------------------------------- |
| `GET /api/v1/lakes/{lake_id}/estimates`    | `401`, `404`, `422`                      | `401`, `403`, `404`, `422`, `503`                    | `401`                                     |
| `GET /api/v1/executions/{job_id}`          | `401`, `403`, `404`, `422`, `503`        | — (solo `/scientific/jobs/{job_id}`)                 | `401`                                     |
| `GET /api/v1/executions/{job_id}/artifact` | `401`, `403`, `404`, `409`, `422`, `503` | —                                                    | `401`                                     |
| `GET /api/v1/scientific/jobs/{job_id}`     | No existe en OpenAPI                     | `401`, `403`, `404`, `503`                           | `503`                                     |

### 3.2 Diferencia en estructura del cuerpo de error

- **Ejemplos en OpenAPI (`/api/v1/lakes/{lake_id}/estimates` `401`/`404`):** usan `{ "code": "...", "message": "...", "details": { ... }, "request_id": "..." }`; FastAPI `422` usa `HTTPValidationError` (`{ "detail": [...] }`).
- **Respuestas reales del gateway observadas el `2026-12-04`:**
  - `401` en `estimates`, `executions/{job_id}` y `executions/{job_id}/artifact`: `{"error":"HTTP Error","message":"Not authenticated","correlation_id":"..."}` (clave `error` y `correlation_id`, distinto a `code` y `request_id` de los ejemplos OpenAPI).
  - `503` en ruta inexistente/no disponible `/api/v1/scientific/jobs/{job_id}`: `{"error":"ServiceUnavailable","message":"La dependencia solicitada no está disponible.","details":null}`.
- **Comportamiento del cliente móvil:**
  - [`createHttpClient`](../src/infrastructure/http/http.ts) descarta el JSON del cuerpo cuando `!response.ok` y construye `ApiError(response.status, ...)`.
  - [`useEstimates`](../src/features/scientific/application/useScientific.ts) invalida la caché local cuando recibe `ApiError` con estado `401`, `403` o `404`.
  - [`scientificPresentation.ts`](../src/features/scientific/presentation/scientificPresentation.ts): `canRetryScientific` deshabilita reintentos para `401`, `403`, `404` y `422`; `scientificError` traduce explícitamente `401`, `403`, `404`, `422` y `[408, 429, 500, 502, 503, 504]`, mientras errores de esquema Zod muestran el mensaje genérico de error sin exponer trazas ni detalles crudos del servidor.

---

## 4. Seguridad de Organization IDs (`X-Organization-ID`)

- **No es credencial ni autorización:** en el Gateway, `X-Organization-ID` identifica el tenant para `GET /api/v1/executions/{job_id}`, pero la autorización real depende del JWT (`Authorization: Bearer`) y de la verificación en servidor de membresía activa en esa organización (`403` si no pertenece, `404` si el trabajo no pertenece a la organización).
- **Exposición en bundles `EXPO_PUBLIC_*`:** cualquier variable `EXPO_PUBLIC_*` (como `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID`) se incrusta en texto plano en el bundle JS/Hermes (`entry-*.hbc`). Por ello, no debe usarse un UUID fijo de producción para control de acceso multi-tenant ni documentarse UUIDs privados en el repo; queda restringido a pruebas/staging mientras no se integre selección dinámica desde `GET /api/v1/organizations/` o `GET /auth/me`.
- **Controles implementados en el cliente móvil (AQU-345):**
  1. Validación estricta de formato UUID (`catalogId`) antes de enviar `X-Organization-ID` (evita inyección de cabeceras o `422` evitables).
  2. Respeto de `androidQa` y `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false` incluso si se pasa `organizationId` por props (`scientificJobSource`).
  3. No aceptar `organizationId` desde parámetros de URL/deep links en `[jobId].tsx` ni exponer nombres internos de variables `EXPO_PUBLIC_*` en mensajes de UI.
  4. Aislamiento por tenant y usuario en React Query (`queryKey` incluye `apiUrl`, `user.id`, `source`, `jobId` y `organizationId`), `gcTime: 0` en trabajos `live`, `networkMode: 'online'` y **prohibición de persistir trabajos por organización en `catalogCache` SQLite**.

---

## 5. Reglas científicas de presentación y acuerdos pendientes

- El móvil mantiene la obligación de mostrar la condición experimental del modelo (`model_status === 'experimental'`), no convertir estimaciones en mediciones validadas, no interpretar clorofila-a como toxicidad ni agua segura y mostrar `No informado` ante metadatos ausentes o coordenadas nulas sin inventar valores ([`ScientificNotice.tsx`](../src/features/scientific/presentation/ScientificNotice.tsx), [`scientificPresentation.ts`](../src/features/scientific/presentation/scientificPresentation.ts)).
- **Pendientes posteriores a AQU-345:**
  1. Resolver dinámicamente las organizaciones activas del usuario autenticado mediante `GET /api/v1/organizations/` (`UserOrganizationResponse[]`) o `GET /auth/me` (`CurrentUserResponse.memberships`) para reemplazar la configuración manual de staging (`EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID`) en escenarios multi-tenant.
  2. Ejecutar las verificaciones dependientes de seguimiento/fidelidad/control de acceso en UI y dispositivo (AQU-346 / AQU-347 / AQU-348) y validar con credenciales reales autorizadas y restringidas las respuestas `200`, `403` y `404` en staging/producción (AQU-284 / AQU-285).
