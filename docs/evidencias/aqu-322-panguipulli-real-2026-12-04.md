# AQU-322 · Evidencia de integración real con Lago Panguipulli

**Fecha de verificación** 4 de diciembre de 2026

**Resultado** Los parsers originales de `demian/sprint-4` y la app Android instalada en `emulator-5554` interpretaron correctamente el listado y el detalle reales de **Lago Panguipulli** contra `https://api-aquabloom-sur.inf.uct.cl/api/v1`, con coincidencia exacta de UUID entre listado y detalle.

[AQU-322 en Linear](https://linear.app/aquabloom/issue/AQU-322) · Criterio verificado: «El cliente interpreta listado y detalle reales de Panguipulli».

## 1. Parsers originales sobre respuestas reales de la API

Se ejecutaron sin modificaciones los módulos originales de la rama:

- [`src/infrastructure/http/http.ts`](../../src/infrastructure/http/http.ts) (`createHttpClient`)
- [`src/features/lakes/application/lakeFilters.ts`](../../src/features/lakes/application/lakeFilters.ts) (`normalizeLakeFilters`, `serializeLakeFilters`)
- [`src/features/lakes/data/lakesApi.ts`](../../src/features/lakes/data/lakesApi.ts) (`fetchLakes`, `parseLakeList`)
- [`src/features/lakes/data/catalogApi.ts`](../../src/features/lakes/data/catalogApi.ts) (`fetchLakeDetail`, `parseLakeDetail`, `fetchStations`, `parseStationsForLake`)
- [`src/features/lakes/data/dto/catalogSchemas.ts`](../../src/features/lakes/data/dto/catalogSchemas.ts) (`lakeListSchema`, `lakeDetailSchema`, `stationsSchema`)

### Resultados observados contra `https://api-aquabloom-sur.inf.uct.cl/api/v1`

| Consulta / parser                                                                 | Ruta HTTP real                                         | Resultado observado                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qa/preview-smoke.mjs`                                                            | `/health` y `/lakes?page=1&limit=1`                    | HTTP `200` (`service: "ok"`, `ok: true`) y HTTP `200` (`ok: true`)                                                                                                                                                                                                                                              |
| `fetchLakes({ page: 1, page_size: 20 })` + `parseLakeList`                        | `/lakes?page=1&limit=20`                               | `total: 40`, `page: 1`, `page_size: 20`, 20 ítems válidos (`Lago Panguipulli` aparece en página 2, no en página 1)                                                                                                                                                                                              |
| `fetchLakes({ search: 'Panguipulli', page: 1, page_size: 20 })` + `parseLakeList` | `/lakes?text=Panguipulli&page=1&limit=20`              | `total: 2`, `page: 1`, `page_size: 20`; devuelve `EVAL - Lago Panguipulli` (`1d321445-8b77-5a18-8cbc-876470cbd331`, 3 estaciones) y **`Lago Panguipulli`** (`e8ed7889-d7f1-587a-84d0-ee1710418947`, 4 estaciones)                                                                                               |
| `fetchLakeDetail('e8ed7889-d7f1-587a-84d0-ee1710418947')` + `parseLakeDetail`     | `/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947`          | Validado por `lakeDetailSchema`; `id` coincide exactamente (`e8ed7889-d7f1-587a-84d0-ee1710418947`), `name: "Lago Panguipulli"`, `region: "Los Ríos"`, `status: "active"`, `stations_count: 4`, `geom` tipo `Polygon`, `created_at: "2026-11-29T16:32:14.298209Z"`, `updated_at: "2026-12-02T10:03:49.549293Z"` |
| `fetchStations('e8ed7889-d7f1-587a-84d0-ee1710418947')` + `parseStationsForLake`  | `/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947/stations` | 4 estaciones activas (`10108003-K`, `10108002-1`, `10108004-8`, `10108010-2`), todas con `lake_id` igual a `e8ed7889-d7f1-587a-84d0-ee1710418947` y `point` GeoJSON `Point`                                                                                                                                     |

Comprobación de UUID:

- UUID en el ítem exacto `Lago Panguipulli` del listado: `e8ed7889-d7f1-587a-84d0-ee1710418947`
- UUID en el detalle `/lakes/e8ed7889-d7f1-587a-84d0-ee1710418947`: `e8ed7889-d7f1-587a-84d0-ee1710418947`
- Igualdad estricta (`===`) e insensible a mayúsculas (`toLowerCase()`): `true`.

## 2. Recorrido Android en `emulator-5554` y correspondencia del APK

| Dato                                                    | Valor observado                                                                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emulador                                                | `emulator-5554` (`sdk_gphone64_x86_64`, API `37`, ABI `x86_64`)                                                                                                                                   |
| Paquete instalado                                       | `com.aquabloom.mobile` (`versionName=1.0.0`, `versionCode=1`, instalado el `2026-12-04 00:25:02`, sin borrar datos)                                                                               |
| Ruta del APK en el emulador                             | `/data/app/~~VFg0LYQQLV2FyiyYIcMw5g==/com.aquabloom.mobile-w4W9i6Nxajwf2wDcsF07QQ==/base.apk`                                                                                                     |
| SHA-256 en el emulador                                  | `7b7c80bc1363e850e1d43699e787457a2f0bd643ac3f43076deea5200fa4f030`                                                                                                                                |
| APK local coincidente                                   | `AquaBloom-Sprint4-preview-655698a-5a7d616d.apk` (151.077.196 bytes, SHA-256 `7B7C80BC1363E850E1D43699E787457A2F0BD643AC3F43076DEEA5200FA4F030`)                                                  |
| Bundle Hermes dentro del APK                            | `assets/index.android.bundle` (4.024.152 bytes, SHA-256 `83b721e3555cf32b446401bb4c4ff760dd55a9c58d630612399d887031267b41`)                                                                       |
| Cadenas verificadas en el bundle                        | Contiene `https://api-aquabloom-sur.inf.uct.cl/api/v1`, `parseLakeList`, `parseLakeDetail`, `lakeListSchema` y `lakeDetailSchema`; no contiene `onrender.com` ni `EXPO_PUBLIC_AQUABLOOM_QA`       |
| Diferencia de código fuente entre `655698a` y `3d20c74` | `git diff --stat 655698a..3d20c74 -- src app package.json app.config.js app.json eas.json` vacío (sin cambios de código ni configuración de runtime respecto al commit base de `demian/sprint-4`) |

### Flujo público verificado en pantalla

1. **Catálogo inicial (`Catálogo`)**: mostró `40 lagos` servidos desde la API real.
2. **Filtro por nombre (`Panguipulli`)**: al ingresar `Panguipulli` en `Nombre del lago` y pulsar `Aplicar filtros`, mostró `2 lagos`: `EVAL - Lago Panguipulli` (`3 estaciones`) y `Lago Panguipulli` (`Los Ríos`, `ACTIVE`, `4 estaciones`).
3. **Ficha de detalle (`Lago Panguipulli`)**: al seleccionar `Ver detalle de Lago Panguipulli, Los Ríos`, mostró el título `Lago Panguipulli`, `Región: Los Ríos`, `Estado: active`, la descripción DGA/MOP (`catastro 2020-09-01`) y la sección `Estaciones de monitoreo` con las estaciones del lago (`LAGO PANGUIPULLI EN CENTRO DEL LAGO` `10108003-K · active`, `LAGO PANGUIPULLI EN BAHIA PANGUIPULLI` `10108002-1 · active`, entre otras).

![Catálogo filtrado por Panguipulli en emulator-5554](./aqu-322-catalogo-panguipulli-2026-12-04.png)

![Ficha de detalle de Lago Panguipulli en emulator-5554](./aqu-322-ficha-lago-panguipulli-2026-12-04.png)

## 3. Comandos reproducibles

### Sonda básica de la API real

```powershell
node qa/preview-smoke.mjs https://api-aquabloom-sur.inf.uct.cl/api/v1
```

### Ejecución de los parsers originales sobre respuestas reales de Lago Panguipulli

Ejecutar desde la raíz del repositorio (`Aquabloom-mobile`):

```powershell
@'
const fs = require('node:fs');
const path = require('node:path');
const repoRoot = process.cwd();
const ts = require(path.join(repoRoot, 'node_modules', 'typescript'));
const compileTs = (mod, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  });
  return mod._compile(outputText, filename);
};
require.extensions['.ts'] = compileTs;
require.extensions['.tsx'] = compileTs;
const apiPath = path.join(repoRoot, 'src', 'infrastructure', 'http', 'api.ts');
require.cache[apiPath] = { id: apiPath, filename: apiPath, loaded: true, exports: { api: null } };
const { createHttpClient } = require(path.join(repoRoot, 'src/infrastructure/http/http.ts'));
const { fetchLakes, parseLakeList } = require(path.join(repoRoot, 'src/features/lakes/data/lakesApi.ts'));
const { fetchLakeDetail, parseLakeDetail, fetchStations, parseStationsForLake } = require(path.join(repoRoot, 'src/features/lakes/data/catalogApi.ts'));
(async () => {
  const request = createHttpClient('https://api-aquabloom-sur.inf.uct.cl/api/v1');
  const all = await fetchLakes({ page: 1, page_size: 20 }, undefined, request);
  const filtered = await fetchLakes({ search: 'Panguipulli', page: 1, page_size: 20 }, undefined, request);
  const item = filtered.items.find((l) => l.name === 'Lago Panguipulli');
  if (!item) throw new Error('No se encontró Lago Panguipulli exacto');
  const rawDetail = await request(`/lakes/${item.id}`);
  const detail = parseLakeDetail(item.id, rawDetail);
  const detailViaFetch = await fetchLakeDetail(item.id, undefined, request);
  const stations = await fetchStations(item.id, undefined, request);
  console.log(JSON.stringify({
    listAllTotal: all.total,
    filteredTotal: filtered.total,
    listItemId: item.id,
    detailId: detail.id,
    uuidExactEqual: item.id === detail.id && detail.id === detailViaFetch.id,
    name: detail.name,
    region: detail.region,
    status: detail.status,
    stationsCountField: detail.stations_count,
    stationsFetched: stations.length,
    parseListOk: parseLakeList(filtered).items.length === filtered.items.length,
    parseStationsOk: parseStationsForLake(item.id, stations).length === stations.length,
  }, null, 2));
})();
'@ | node -
```

### Verificación de APK instalado y capturas en `emulator-5554`

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb -s emulator-5554 shell pm path com.aquabloom.mobile
# Tomar el path después de "package:" y comparar SHA-256:
& $adb -s emulator-5554 shell sha256sum /data/app/<directorio>/base.apk
Get-FileHash "$env:USERPROFILE\Downloads\AquaBloom-Sprint4-preview-655698a-5a7d616d.apk" -Algorithm SHA256
# Captura limpia sin corrupción de redirección en PowerShell:
& $adb -s emulator-5554 shell screencap -p /sdcard/aqu322.png
& $adb -s emulator-5554 pull /sdcard/aqu322.png docs/evidencias/captura.png
& $adb -s emulator-5554 shell rm -f /sdcard/aqu322.png
```

### Verificaciones de código del repositorio

```powershell
npm.cmd run format:check
.\node_modules\.bin\eslint.cmd src scripts qa
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd run test
npm.cmd run test:offline
npm.cmd run test:capture-config
npm.cmd run test:contracts
npm.cmd run test:smoke
```

Resultados observados antes del commit de evidencia:

- `format:check`: aprobado en todos los archivos coincidentes.
- `eslint src scripts qa`: aprobado sin errores ni advertencias.
- `tsc --noEmit`: aprobado sin errores.
- `npm.cmd run test` (Jest): 55 suites aprobadas, 395 pruebas aprobadas.
- `npm.cmd run test:offline`: 29 casos aprobados.
- `npm.cmd run test:capture-config`: 2 casos aprobados.
- `npm.cmd run test:contracts`: ambos contratos sincronizados (`openapi.json` y `scientific.proposal.openapi.json`).
- `npm.cmd run test:smoke`: 3 casos aprobados.

## 4. Limitaciones

- **Alcance del recorrido en Android**: solo se ejercitó el flujo público `Catálogo → búsqueda Panguipulli → Lago Panguipulli → ficha de detalle` en `emulator-5554` sin borrar datos; no se probaron flujos autenticados, mapa ni creación de observaciones en esta verificación.
- **Compilación del APK**: no se generó un APK nuevo a partir de la cabeza actual de `demian/sprint-4`; se validó el APK ya instalado (`AquaBloom-Sprint4-preview-655698a-5a7d616d.apk`) verificando su SHA-256 en el dispositivo, las cadenas del bundle Hermes y que no hay cambios en `src/`, `app/`, `package.json`, `app.config.js`, `app.json` ni `eas.json` entre `655698a` y `3d20c74`.
- **Pruebas web / Playwright y dependencia local de `e2e`**: las pruebas web / Playwright fueron excluidas en esta tarea. Además, el `node_modules` local conservado en el repositorio no tenía instalado `@axe-core/playwright`, por lo que `eslint .` y `tsc --noEmit -p tsconfig.e2e.json` fallaron únicamente sobre `e2e/accessibility.spec.ts` por módulo no resuelto; `eslint src scripts qa` y `tsc --noEmit` aprobaron sin errores.
- **Herramienta de paquetes**: `pnpm` no estuvo disponible en el `PATH` del entorno, por lo que los scripts equivalentes se ejecutaron mediante `npm.cmd run`, `node` y los binarios de `node_modules\.bin`.
