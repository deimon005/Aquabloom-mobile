# AQU-324 · Documentación de contrato científico móvil y contraste con el gateway

**Fecha de verificación:** 2026-12-04  
**Rama / commit base del cliente móvil:** `demian/sprint-4` en `8d1d9b5`  
**Gateway verificado:** `https://api-aquabloom-sur.inf.uct.cl` (`/api/v1/version` commit `831e2cb`)

- **AQU-324:** [Criterio literal: «Documentar rutas, campos y errores y enlazar AQU-247 y AQU-248»](https://linear.app/aquabloom/issue/AQU-324)
- **AQU-247:** [M2-01 Acordar el contrato móvil de estimaciones](https://linear.app/aquabloom/issue/AQU-247/m2-01-acordar-el-contrato-movil-de-estimaciones)
- **AQU-248:** [M2-02 Actualizar tipos científicos desde OpenAPI](https://linear.app/aquabloom/issue/AQU-248/m2-02-actualizar-tipos-cientificos-desde-openapi)
- **Contrato documentado:** [`docs/scientific-mobile-contract.md`](../scientific-mobile-contract.md)
- **OpenAPI del gateway:** <https://api-aquabloom-sur.inf.uct.cl/openapi.json>
- **Dominios backend (`831e2cb`):** <https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/app/domains>

## 1. Resumen de verificación

Se contrastó el módulo científico móvil ([`src/features/scientific`](../../src/features/scientific)) y su contrato de propuesta ([`contracts/scientific.proposal.openapi.json`](../../contracts/scientific.proposal.openapi.json)) frente al OpenAPI publicado en `https://api-aquabloom-sur.inf.uct.cl/openapi.json`, la implementación backend en el commit `831e2cb` y llamadas `GET` sin credenciales ejecutadas el `2026-12-04`.

Los hallazgos completos de rutas, campos, errores, reglas de caché y brechas entre OpenAPI, código y respuestas observadas quedaron registrados en [`docs/scientific-mobile-contract.md`](../scientific-mobile-contract.md).

## 2. Respuestas reales observadas en el gateway (`2026-12-04`)

| Endpoint consultado (`GET`)                                                    | Estado HTTP | Respuesta observada                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/version`                                                              | `200`       | `{"service":"AquaBloom Sur","version":"v1","commit":"831e2cb"}`                                                                                                                                                               |
| `/api/v1/health/dependencies`                                                  | `200`       | `status: "degraded"`, `database.status: "ok"`, `dependencies.database.healthy: true`, `dependencies.satellite.healthy: false`, `dependencies.scientific.healthy: false`, `unhealthy_dependencies: ["satellite","scientific"]` |
| `/api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/estimates` (sin token)     | `401`       | `{"error":"HTTP Error","message":"Not authenticated","correlation_id":"f4ea82592c29510ddfa03679a87796da"}`                                                                                                                    |
| `/api/v1/executions/44444444-4444-4444-8444-444444444440` (sin token)          | `401`       | `{"error":"HTTP Error","message":"Not authenticated","correlation_id":"cbc1317a91ca2cf0d658dbbef1072cde"}`                                                                                                                    |
| `/api/v1/executions/44444444-4444-4444-8444-444444444440/artifact` (sin token) | `401`       | `{"error":"HTTP Error","message":"Not authenticated","correlation_id":"3353521d4b4d71ed34b1e47c19297f8a"}`                                                                                                                    |
| `/api/v1/scientific/jobs/44444444-4444-4444-8444-444444444440` (sin token)     | `503`       | `{"error":"ServiceUnavailable","message":"La dependencia solicitada no está disponible.","details":null}`                                                                                                                     |

## 3. Comandos reproducibles

### Sonda `GET` al gateway y OpenAPI

```powershell
@'
const https = require('node:https');
const get = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      })
      .on('error', reject);
  });

(async () => {
  const urls = [
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/version',
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/health/dependencies',
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/estimates',
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/executions/44444444-4444-4444-8444-444444444440',
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/executions/44444444-4444-4444-8444-444444444440/artifact',
    'https://api-aquabloom-sur.inf.uct.cl/api/v1/scientific/jobs/44444444-4444-4444-8444-444444444440',
  ];
  for (const url of urls) {
    const r = await get(url);
    console.log(url, r.status, r.body);
  }
})();
'@ | node -
```

### Comprobaciones locales de formato, contratos y diff

```powershell
npm.cmd run format:check
npm.cmd run test:contracts
git diff --stat
```

## 4. Limitaciones

- **Sin pruebas autenticadas (`200`/`403`/`404`):** no se dispuso de credenciales ni `X-Organization-ID` en esta verificación, por lo que no se afirma compatibilidad en runtime para respuestas autenticadas ni autorización por organización.
- **Dependencias degradadas en `/api/v1/health/dependencies`:** `scientific` y `satellite` reportaron error mientras `database` reportó `ok`. Aunque en `831e2cb` las rutas `/estimates`, `/executions/{job_id}` y `/executions/{job_id}/artifact` leen de PostgreSQL, no se extrapola disponibilidad operativa de flujos que dependan de `satellite` o `scientific`.
- **Alcance documental:** no se modificaron contratos (`.json`), tipos generados (`.ts`), adaptadores ni UI; tampoco se ejecutaron suites Jest ni flujos Playwright/web.
- **Rama de compañero y PR #17:** se observó la rama remota `deimon005/jose/aqu-324-348-contrato-cientifico` sin modificarla ni fusionarla. El PR #17 sobre `demian/sprint-4` seguía abierto al momento del commit, por lo que los cambios quedaron únicamente en commit local para no alterar dicho PR.
