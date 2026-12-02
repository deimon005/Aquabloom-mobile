# Catálogo, detalle y estaciones

Implementa AQU-37–40 y compatibilidad con el esquema público desplegado en
`https://api-aquabloom-sur.inf.uct.cl/openapi.json` (rutas relativas a
`/api/v1`).

- `GET /api/v1/lakes`: usa `text` (`minLength: 3`), `region`, `status`, `page` y `limit` (`1..100`). La interfaz conserva `search`/`page_size`, valida el mínimo de 3 caracteres antes de enviar `text`, expone controles de paginación cuando `total > page_size` y conserva `stations_count` sin invalidar entradas heredadas en SQLite que aún no lo tenían.
- `GET /api/v1/lakes/{lake_id}`: muestra nombre, región, estado y descripción, conserva `stations_count` y tolera geometrías nulas (`geom: null` → `{}`) para no interrumpir la ficha ni el mapa.
- `GET /api/v1/lakes/{lake_id}/stations`: devuelve una lista sin paginación (`Station[]` con `GeoJsonPoint` en el contrato) y usa `status_filter` como parámetro opcional de consulta; el parser conserva `GeoJsonPoint` y puntos nulos heredados en caché, dejando la validación de coordenadas al renderizado de marcadores del mapa.
- El backend no ofrece `GET /api/v1/stations/{station_id}` (solo `PATCH`). La ficha móvil usa el listado del lago y valida la pertenencia; funciona al abrir un enlace directo.
- Las rutas validan UUID; los tres clientes validan las respuestas con Zod y propagan `AbortSignal`.
- Se muestran carga, vacío, enlaces inválidos y errores recuperables (incluyendo `422` por parámetros inválidos) sin exponer detalles internos del servidor.

Los tres endpoints de lectura desplegados responden públicamente sin sesión ni
escritura externa desde el cliente móvil.
