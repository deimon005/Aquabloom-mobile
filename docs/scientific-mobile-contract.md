# Contrato científico móvil — alineación con Web/API (AQU-324)

**Estado:** contrastado con el OpenAPI publicado del Gateway (`https://api-aquabloom-sur.inf.uct.cl/openapi.json`, revisión `831e2cb`) y el código fuente correspondiente de `aquabloom-sur` el 4 de diciembre de 2026.

**Referencias enlazadas:**

- Antecedentes de propuesta móvil: [AQU-247](https://linear.app/aquabloom/issue/AQU-247) y [AQU-248](https://linear.app/aquabloom/issue/AQU-248).
- Revisión del contrato y rutas Web/API: [AQU-324](https://linear.app/aquabloom/issue/AQU-324).
- Grupo dependiente de implementación y verificación móvil: [AQU-345](https://linear.app/aquabloom/issue/AQU-345), [AQU-346](https://linear.app/aquabloom/issue/AQU-346), [AQU-347](https://linear.app/aquabloom/issue/AQU-347) y [AQU-348](https://linear.app/aquabloom/issue/AQU-348).

---

## 1. Rutas científicas publicadas en el Gateway (`831e2cb`)

| Operación móvil (solo lectura)              | Ruta publicada bajo `/api/v1`    | Cabeceras y parámetros requeridos                                                                                        | Caché HTTP del Gateway    | Estado en el cliente móvil                                                                                |
| ------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| Estimaciones por lago                       | `GET /lakes/{lake_id}/estimates` | `Authorization: Bearer <token>`, `lake_id` (UUID en path), `include_satellite` (query boolean opcional, default `false`) | `Cache-Control: no-store` | Habilitada por defecto salvo Android QA o `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false`                      |
| Estado de trabajo científico                | `GET /executions/{job_id}`       | `Authorization: Bearer <token>`, `X-Organization-ID: <UUID>` (obligatoria), `job_id` (UUID en path)                      | `Cache-Control: no-store` | Alineada al contrato; habilitada en vivo cuando se configura `EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID` |
| Organizaciones del usuario (soporte futuro) | `GET /organizations/`            | `Authorization: Bearer <token>`                                                                                          | —                         | Documentada para futura selección dinámica de organización                                                |

### Rutas fuera del alcance móvil o no publicadas en OpenAPI del Gateway

- `GET /api/v1/scientific/api/v1/predictions/{prediction_id}` (proxy interno hacia `apps/scientific`, oculto del `/openapi.json` del Gateway) y la ruta candidata `GET /api/v1/predictions/{prediction_id}` (`PredictionDetailResponse` con `points` y `provenance` anidados): siguen sin exposición directa en el OpenAPI del Gateway; el móvil consume las estimaciones por punto desde `GET /api/v1/lakes/{lake_id}/estimates`.
- `POST /api/v1/executions/` y `POST /api/v1/executions/jobs`: rutas de creación/escritura fuera del alcance de solo lectura del móvil. Consultar un trabajo nunca inicia entrenamiento ni inferencia.

---

## 2. Esquemas de respuesta verificados

### 2.1 Estimaciones por lago (`EstimateListOutput` / `EstimatePointOutput`)

Contrato local sincronizado en [`contracts/scientific.proposal.openapi.json`](../contracts/scientific.proposal.openapi.json) y tipos generados en [`src/types/scientific.proposal.generated.ts`](../src/types/scientific.proposal.generated.ts).

| Campo                                                                                                  | Tipo en Gateway (`831e2cb`)                                        | Obligatorio | Comportamiento en el cliente móvil                                              |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------- |
| `items`                                                                                                | `EstimatePointOutput[]` (máx. 2500)                                | Sí          | Validado ítem por ítem; `items: []` es estado vacío válido                      |
| `measurements`                                                                                         | `object[] \| null` (máx. 2000)                                     | No          | Aceptado en DTO, no inferido ni expuesto como medición validada                 |
| `model_status`                                                                                         | `"experimental"`                                                   | Sí          | Validado estrictamente; nunca se presenta como medición validada                |
| `scope`                                                                                                | `"historical_dataset_points" \| "historical_and_satellite_points"` | Sí          | Validado estrictamente y reflejado en pantalla                                  |
| `items[].id`, `items[].lake_id`                                                                        | UUID                                                               | Sí          | `lake_id` debe coincidir con el lago solicitado (insensible a mayúsculas)       |
| `items[].point_id`                                                                                     | `string` (no vacío)                                                | Sí          | Etiqueta de punto o estación                                                    |
| `items[].latitude`, `items[].longitude`                                                                | `number \| null` (`[-90, 90]`, `[-180, 180]`)                      | No          | Si faltan, el punto aparece en lista/ficha sin inventar coordenadas ni marcador |
| `items[].value`, `items[].unit`, `items[].variable`                                                    | `number` finito, `string`, `string`                                | Sí          | Se muestran junto con advertencia de que clorofila-a no equivale a toxicidad    |
| `items[].observed_at`                                                                                  | `date-time` con zona horaria                                       | Sí          | Formateada en UTC                                                               |
| `items[].status`                                                                                       | `string` (no vacío)                                                | Sí          | Estado informado por la API                                                     |
| `items[].scene_id`, `model_id`, `model_version`, `dataset_id`, `dataset_version`, `processing_version` | `string \| null`                                                   | No          | Si faltan o están vacíos se rotulan explícitamente como `No informado`          |
| `items[].source`                                                                                       | `"satellite_acquisition" \| null`                                  | No          | Diferencia puntos satelitales opt-in                                            |
| `items[].warnings`                                                                                     | `string[]`                                                         | Sí          | Se muestran todas; su ausencia nunca implica validación científica              |

> **Nota de serialización:** el Gateway serializa `EstimateListOutput` con `response_model_exclude_none=True` y `EstimatePointOutput` permite propiedades extra (`extra="allow"`). El parser móvil (`parseLakeEstimates`) acepta campos opcionales ausentes o `null` y descarta propiedades extra no mapeadas de forma conservadora.

### 2.2 Estado de trabajo científico (`JobStatus`)

| Campo                                                                | Tipo en Gateway (`831e2cb`)                                                    | Obligatorio | Comportamiento en el cliente móvil                                                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `job_id`                                                             | UUID                                                                           | Sí          | Debe coincidir con el `jobId` solicitado; se mapea a `id` en el dominio                                                            |
| `job_type`                                                           | `"training" \| "modeling" \| "estimation"`                                     | Sí          | Validado en DTO y conservado en el modelo                                                                                          |
| `status`                                                             | `"pending" \| "queued" \| "running" \| "completed" \| "failed" \| "cancelled"` | Sí          | Activos (`pending`, `queued`, `running`) reconsultan cada 5 s; terminales (`completed`, `failed`, `cancelled`) detienen el polling |
| `config`                                                             | `Record<string, unknown>`                                                      | Sí          | Validado como objeto JSON (rechaza arreglos/primitivos)                                                                            |
| `created_at`                                                         | `date-time` con zona horaria                                                   | Sí          | Validado y conservado en el modelo                                                                                                 |
| `updated_at`                                                         | `date-time \| null`                                                            | No          | Puede ser `null`; la UI muestra `No informado` cuando falta                                                                        |
| `started_at`, `completed_at`                                         | `date-time \| null`                                                            | No          | Validados cuando están presentes                                                                                                   |
| `result`, `traceability_evidence`                                    | `object \| null`                                                               | No          | Validados como objeto JSON o `null`                                                                                                |
| `dataset_version_id`, `model_version_id`, `scene_id`, `requested_by` | `UUID \| null`                                                                 | No          | Validados como UUID cuando están presentes                                                                                         |
| `error_message`                                                      | `string \| null`                                                               | No          | Nunca se muestra crudo en la UI para evitar filtración de detalles internos                                                        |

---

## 3. Autorización, caché y manejo de errores

| Código HTTP                 | Significado en el Gateway (`831e2cb`)                                         | Comportamiento del cliente móvil                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `401 Unauthorized`          | Token ausente, inválido o expirado (`WWW-Authenticate: Bearer`)               | Mensaje seguro de sesión vencida, sin reintento automático; invalida caché de estimaciones                          |
| `403 Forbidden`             | Sin membresía activa en `X-Organization-ID` (trabajos) o permiso insuficiente | Mensaje seguro de permiso denegado, sin reintento automático; invalida caché de estimaciones y oculta datos previos |
| `404 Not Found`             | Lago inexistente/inactivo o trabajo no encontrado en la organización          | Mensaje seguro de recurso no encontrado, sin reintento automático; invalida caché de estimaciones                   |
| `422 Unprocessable Content` | UUID, query o cabecera `X-Organization-ID` con formato inválido               | El cliente valida UUID antes de enviar; ante `422` remoto no expone detalle crudo ni reintenta                      |
| `502` / `503` / `504`       | Dependencia o base de datos no disponible                                     | Mensaje seguro de indisponibilidad temporal con botón de reintento; en trabajos detiene el polling                  |

### Formato de cuerpo de error y seguridad

- En tiempo de ejecución, `apps/api/app/core/handlers.py` responde con `{"error": "...", "message": "...", "details"?: ..., "correlation_id": "..."}` y cabecera `X-Correlation-ID` (aunque los ejemplos OpenAPI de `COMMON_ERRORS` documentan `code` y `request_id`).
- El cliente móvil (`createHttpClient` + `scientificError`) clasifica los errores por código HTTP y descarta trazas o mensajes crudos del servidor.
- La caché persistente de estimaciones aísla por `apiUrl`, versión de esquema, `user.id`, `lakeId` e `includeSatellite`, y purga el registro ante `401`, `403` o `404`. Las consultas en vivo de trabajos usan `gcTime: 0` y clave aislada por `apiUrl`, `user.id`, `jobId` y `organizationId`.

---

## 4. Verificación en vivo y bloqueos externos registrados

Comprobación contra `https://api-aquabloom-sur.inf.uct.cl` el 4 de diciembre de 2026:

- `GET /openapi.json`: HTTP `200`, publica `/api/v1/lakes/{lake_id}/estimates` y `/api/v1/executions/{job_id}` con los esquemas `EstimateListOutput`, `EstimatePointOutput`, `JobStatus`, `ScientificJobType` y `ScientificJobStatusEnum`.
- `GET /api/v1/health`: HTTP `200`, `{"service":"AquaBloom Sur","version":"v1","revision":"831e2cb","status":"ok","database":{"status":"ok","engine":"postgresql"}}`.
- `GET /api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/estimates` (sin token): HTTP `401`.
- `GET /api/v1/executions/44444444-4444-4444-8444-444444444444` (sin token): HTTP `401`.

**Bloqueo externo para certificación en entorno real (AQU-346, AQU-347, AQU-348):** no existen en el entorno credenciales de cuentas de prueba reales (una autorizada y una restringida), UUID de organización activa ni UUID de trabajo real en `api-aquabloom-sur.inf.uct.cl`. La evidencia reproducible del repositorio cubre el contrato exacto `831e2cb` con fixtures sintéticos explícitos y documenta el procedimiento para repetirlo en Android cuando el equipo entregue esas cuentas. Ver [`docs/evidencias/aqu-324-348-contrato-cientifico-2026-12-04.md`](./evidencias/aqu-324-348-contrato-cientifico-2026-12-04.md).
