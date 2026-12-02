# Contrato API

`openapi.json` mantiene el subconjunto del catálogo que consume la app. Las
rutas son relativas al prefijo `/api/v1`. El contrato se contrastó con la
revisión desplegada `df14858`. [OpenAPI publicado](https://api-aquabloom-sur.inf.uct.cl/openapi.json)

Regenera los tipos del catálogo con estos comandos.

```sh
pnpm run api:setup
pnpm run api:generate -- ./contracts/openapi.json
```

El archivo no contiene tokens ni datos privados. Cualquier cambio incompatible
del backend debe actualizar primero el contrato, regenerar
`src/types/api.generated.ts` y ejecutar las pruebas del cliente.

`scientific.proposal.openapi.json` incluye el contrato publicado de
`GET /api/v1/lakes/{lake_id}/estimates` y el esquema de trabajos que usa la
demostración local. El gateway aún no publica rutas de consulta de trabajos.
Regenera los tipos científicos con este comando.

```sh
pnpm run api:generate -- ./contracts/scientific.proposal.openapi.json ./src/types/scientific.proposal.generated.ts
```
