# Validación del contrato de catálogo publicado y polígono de Panguipulli en MapLibre (AQU-322 y AQU-323)

Este documento registra la verificación técnica de las tareas:

- **AQU-322 (`[M3-10]`)**: Validar el contrato del catálogo publicado (_el cliente interpreta listado y detalle reales de Panguipulli_).
- **AQU-323 (`[M3-11]`)**: Verificar el polígono de Panguipulli en MapLibre (_el polígono coincide con la API y el mapa lo encuadra_).

> **Aviso de alcance:** todas las ejecuciones automatizadas locales de esta rama
> usan **fixtures sintéticos** alineados con el contrato publicado en
> `aquabloom-sur`. Ningún resultado con fixtures sintéticos sustituye ni
> certifica una respuesta del Gateway real ni la observación visual en un APK
> Android instalado.

## 1. Contraste del contrato publicado (AQU-322)

Se contrastó el cliente móvil con la implementación y el OpenAPI candidato de
Web/API (`aquabloom-sur/apps/api/app/domains/catalog/controller_lakes.py`,
`schemas_lakes.py` y `contracts/openapi/gateway-candidate.json`):

| Aspecto                      | Contrato publicado (`aquabloom-sur`)                                                                                                                        | Cliente móvil (`aquabloom-mobile`)                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listado de lagos             | `GET /api/v1/lakes` con `text` (`minLength: 3`), `region`, `status`, `page >= 1`, `limit` (`1..100`)                                                        | `normalizeLakeFilters` + `serializeLakeFilters` envían `/lakes?text=Panguipulli&page=1&limit=20`; `contracts/openapi.json` declara `minLength: 3` en `text`   |
| Respuesta de listado         | `PaginatedLakes` (`items`, `page`, `page_size`, `total`) con `LakeSummary` (`id`, `name`, `region`, `status`, `description`, `stations_count`)              | `fetchLakes` valida la respuesta en el borde HTTP con `lakeListSchema.parse(...)`, aceptando `stations_count` opcional (`integer >= 0`)                       |
| Detalle de lago              | `GET /api/v1/lakes/{lake_id}` devuelve `LakeDetail` (`id`, `name`, `region`, `status`, `description`, `stations_count`, `geom`, `created_at`, `updated_at`) | `fetchLakeDetail` y `useLakeDetail` validan con `parseLakeDetailForId`, exigiendo esquema `lakeDetailSchema` y coincidencia de UUID (insensible a mayúsculas) |
| Integridad listado ↔ detalle | El UUID obtenido al buscar Panguipulli debe coincidir con el detalle consultado                                                                             | `verifyPublishedCatalogForLake` exige coincidencia única de Panguipulli en el listado, igualdad de UUID en el detalle y región no vacía                       |

## 2. Verificación del polígono y encuadre en MapLibre (AQU-323)

Se revisó y reforzó el flujo completo desde `LakeDetail.geom` hasta los
componentes nativos de `@maplibre/maplibre-react-native`:

- `lakeFeature(detail)` (`src/features/map/geometry.ts`) valida que `geom` sea
  un GeoJSON `Polygon` o `MultiPolygon` con coordenadas finitas en WGS84
  (`longitud ∈ [-180, 180]`, `latitud ∈ [-90, 90]`), anillos cerrados de al
  menos 4 posiciones y preservación exacta de vértices, huecos e islas (incluyendo
  coordenadas 3D si existen).
- `lakeBounds(feature)` y `lakeCameraBounds(feature, observationLocation)`
  calculan la envolvente exacta `[west, south, east, north]` exigida por
  `LngLatBounds` de MapLibre React Native v11.
- `LakeMap` (`src/features/map/LakeMap.tsx`) monta el polígono en
  `GeoJSONSource` (`id="selected-lake"`) con capas `lake-fill` (`fill`) y
  `lake-outline` (`line`), y configura `<Camera>` con `bounds`,
  `padding={LAKE_MAP_CAMERA_PADDING}` (`{ top: 40, bottom: 40, left: 40, right: 40 }`)
  y `duration={LAKE_MAP_CAMERA_DURATION_MS}` (`500`).
- `verifyLakePolygonForMapLibre(detail)`
  (`src/features/map/catalogMapVerification.ts`) contrasta que el `Feature`
  entregado a MapLibre conserva el tipo de geometría, la identidad del lago,
  todos los vértices en el mismo orden exacto que `detail.geom` y que `bounds`
  envuelve con exactitud todos los vértices sin invertir ejes.

Con el fixture sintético preliminar de Panguipulli (`[-72.15, -39.75]` a
`[-72.08, -39.68]`), el cliente:

- conserva los 5 vértices cerrados del polígono sin alteraciones,
- calcula los límites exactos `[-72.15, -39.75, -72.08, -39.68]`,
- configura la cámara de MapLibre con margen uniforme de `40` y duración `500 ms`,
- actualiza polígono y encuadre al cambiar desde otro lago hacia Panguipulli, y
- rechaza geometrías inválidas o anillos abiertos sin fallar ni inventar coordenadas.

## 3. Comandos reproducibles

### Validación contra el Gateway real (cuando esté operativo)

```sh
AQUABLOOM_GATEWAY_URL=https://<gateway>/api/v1 pnpm run verify:catalog-map
```

En PowerShell:

```powershell
$env:AQUABLOOM_GATEWAY_URL = 'https://<gateway>/api/v1'
pnpm run verify:catalog-map
```

El comando consulta `/lakes?text=Panguipulli&page=1&limit=20`, luego
`/lakes/{lake_id}`, y ejecuta los mismos esquemas Zod, validadores y cálculo de
límites de MapLibre del cliente móvil. Sale con código `0` solo si las tres
comprobaciones (listado, detalle y polígono/encuadre) pasan; devuelve código `1`
ante errores o bloqueos y `2` si `AQUABLOOM_GATEWAY_URL` no es una URL HTTPS
válida terminada en `/api/v1` (o HTTP en loopback para pruebas locales).

### Autocomprobación local con fixture sintético (etiquetada explícitamente)

```sh
pnpm run verify:catalog-map -- --synthetic-fixture
```

### Pruebas automatizadas del grupo

```sh
pnpm run test:catalog-map
pnpm exec jest --runInBand src/features/lakes/__tests__ src/features/map/__tests__
```

## 4. Registro de bloqueo real y limitaciones pendientes

Comprobación ejecutada el `2026-12-04`:

1. **Variables de entorno del Gateway no configuradas:** `AQUABLOOM_GATEWAY_URL`
   y `EXPO_PUBLIC_API_URL` no están definidas en el entorno de ejecución.
2. **Gateway público inaccesible:** `GET https://api.aquabloomsur.cl/api/v1/health`
   falló con `ENOTFOUND` (el dominio no resuelve DNS).
3. **Gateway local no activo:** `GET http://127.0.0.1:8000/api/v1/health` falló
   con `ECONNREFUSED`.
4. **Catálogo real de Panguipulli pendiente de servicio:** de acuerdo con
   `aquabloom-sur/docs/verificacion-salud-catalogo-despliegue.md`, aún no hay un
   despliegue HTTPS público operativo con el registro real de Panguipulli cargado.
5. **Observación visual en APK Android pendiente:** las pruebas con Jest,
   `@maplibre/maplibre-react-native` simulado y `verify-catalog-map.mjs` acreditan
   el contrato, la preservación exacta de coordenadas y los parámetros de cámara,
   pero **no** sustituyen abrir el APK Android (`development`/`preview`) contra el
   Gateway operativo para inspeccionar visualmente el polígono real de
   Panguipulli y su encuadre en MapLibre.
