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

`scientific.proposal.openapi.json` conserva el nombre histórico del artefacto
para no romper los comandos de verificación, pero ahora alinea las dos rutas
científicas de solo lectura publicadas por el Gateway en la revisión `831e2cb`:
`GET /api/v1/lakes/{lake_id}/estimates` (`EstimateListOutput` /
`EstimatePointOutput`) y `GET /api/v1/executions/{job_id}` (`JobStatus` con
cabecera `X-Organization-ID`). Ver
[`docs/scientific-mobile-contract.md`](../docs/scientific-mobile-contract.md)
para el contraste completo de AQU-324, AQU-247, AQU-248 y AQU-345. Regenera los
tipos científicos con este comando.

```sh
pnpm run api:generate -- ./contracts/scientific.proposal.openapi.json ./src/types/scientific.proposal.generated.ts
```
