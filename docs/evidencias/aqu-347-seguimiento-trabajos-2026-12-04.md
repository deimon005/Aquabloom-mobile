# AQU-347 · Seguimiento activo de trabajos científicos y detención por estado terminal o foco de navegación

**Fecha de verificación:** 2026-12-04  
**Repositorio y rama:** `deimon005/Aquabloom-mobile`, rama `demian/sprint-4` (sincronizada por fast-forward con `deimon005/main` en `732cc89` tras el merge de PR #26; construida sobre `dfabc4d` de `AQU-345` / PR #23)  
**Alcance del PR:** cambios de `AQU-347` recuperados selectivamente desde `stash@{0}` (`preserve-unrelated-aqu-347-359-360-regresion-2026-12-04`) y acotados exclusivamente a `src/features/scientific/` y `docs/evidencias/aqu-347-seguimiento-trabajos-2026-12-04.md`, preservando intactos los stashes (`stash@{0}` y `stash@{1}`) y sin incluir trabajo ajeno (`AQU-359`, `AQU-360`, regresión Android).

---

## 1. Diagnóstico sobre la base de PR #23 (`dfabc4d` / AQU-345)

En `dfabc4d` (`AQU-345`), `useScientificJob` ya implementaba:

- Polling cada `5000 ms` (`SCIENTIFIC_JOB_POLL_INTERVAL_MS`) hasta `30` actualizaciones (`SCIENTIFIC_JOB_MAX_POLL_UPDATES`) solo mientras el estado es activo (`pending`, `queued`, `running`).
- Detención automática ante estados terminales (`completed`, `failed`, `cancelled`) o errores.
- Recuperación al reconectar (`onlineManager`) tras `NetworkError` o para trabajos activos, y pausa en segundo plano a nivel de app vía `AppState` → `focusManager.setFocused(state === 'active')` en `AppProviders.tsx`.

**Brecha detectada para AQU-347:** `ScientificJobScreen` y `useScientificJob` no estaban vinculados al **foco de navegación de la pantalla** (`useIsFocused` de `expo-router`). Cuando el usuario navega hacia otra ruta dentro del `Stack` (por ejemplo, con `router.push(...)`), la pantalla `ScientificJobScreen` permanece montada en memoria pero desenfocada (`blur`), por lo que:

1. `refetchInterval` continuaba consultando `GET /api/v1/executions/{job_id}` cada `5 s` en segundo plano mientras la aplicación seguía en `AppState === 'active'`.
2. Una consulta en vuelo al momento de perder foco no se abortaba mediante `AbortSignal`.
3. Eventos de reconexión (`onlineManager`) podían reconsultar un trabajo cuya pantalla estaba desenfocada.

---

## 2. Corrección implementada en archivos científicos

| Archivo                                                                                         | Cambio realizado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`ScientificJobScreen.tsx`](../../src/features/scientific/presentation/ScientificJobScreen.tsx) | Lee `useIsFocused()` de `expo-router` y lo pasa como `{ focused: isFocused }` a `useScientificJob`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| [`useScientific.ts`](../../src/features/scientific/application/useScientific.ts)                | Acepta `{ focused?: boolean } = {}` (por defecto `true`), detiene `refetchInterval` y `refetchOnReconnect` cuando `!isFocused`, evita consulta inicial si se monta sin foco antes de tener datos/error, cancela consultas activas o pausadas (`queryClient.cancelQueries({ queryKey, exact: true })`) al perder foco sin desmontar, y al recuperar foco (o volver la app a primer plano vía `refetchOnWindowFocus`) refresca de inmediato únicamente si el trabajo sigue activo (`pending`/`queued`/`running`, `< 30` actualizaciones) o si la carga inicial pendiente fue abortada; omite estados terminales y errores. |
| [`README.md`](../../src/features/scientific/README.md)                                          | Documenta la pausa y cancelación al perder foco de navegación o pasar la app a segundo plano.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

---

## 3. Cobertura de pruebas unitarias y de integración móvil

- [`scientificJobNavigation.integration.test.tsx`](../../src/features/scientific/__tests__/scientificJobNavigation.integration.test.tsx) (**nueva suite de integración con `ExpoRoot` + `Stack` + `RootLayout` + `AppProviders` + `useIsFocused` real + `fetchScientificJob` / `parseGatewayJob` reales y transporte `api` simulado**):
  - Verifica polling activo cada `5000 ms` (`pending` → `running`), detención inmediata de polling y reconexión al hacer `router.push('/lakes/[id]/estimates?demo=1')` manteniendo `ScientificJobScreen` montado en el `Stack`, refresco inmediato y reanudación al volver con `router.back()`, y detención definitiva al alcanzar `completed`.
  - Verifica abortado real de `AbortSignal` cuando el usuario abandona la pantalla con una solicitud en vuelo sin desmontar y recuperación limpia al volver.
  - Verifica pausa de polling cuando `AppState` pasa a `'background'` y refresco al volver a `'active'` si sigue activo, sin reconsultar trabajos terminales.
  - Verifica con `failed` y `cancelled` que el seguimiento se detiene de inmediato y no reconsulta al perder/recuperar foco.
- [`useScientific.integration.test.tsx`](../../src/features/scientific/__tests__/useScientific.integration.test.tsx): agrega prueba de integración con `QueryClient` real y temporizadores simulados para la transición completo de polling activo → blur sin desmontar → reconexión ignorada → refocus → estado terminal `completed`.
- [`useScientific.test.tsx`](../../src/features/scientific/__tests__/useScientific.test.tsx) y [`scientificScreens.test.tsx`](../../src/features/scientific/__tests__/scientificScreens.test.tsx): verifican compuertas unitarias de `focused: false`/`true`, `cancelQueries` al perder foco, `refetchOnWindowFocus` acotado a trabajos activos enfocados, y reenvío de `useIsFocused()` desde `ScientificJobScreen`.

---

## 4. Verificaciones ejecutadas (sólo móvil, sin emulador/API Kubero/Playwright ni web)

Tras sincronizar `demian/sprint-4` con `deimon005/main` (`732cc89`):

| Verificación                      | Comando                                                                                                     | Salida | Resultado observado                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Formato Prettier (repo completo)  | `.\node_modules\.bin\prettier.cmd --check .`                                                                | `0`    | `All matched files use Prettier code style!`                                                                                          |
| ESLint móvil completo             | `.\node_modules\.bin\eslint.cmd src scripts qa app.config.js eslint.config.js jest.config.js jest.setup.js` | `0`    | 0 errores, 0 advertencias (`e2e/` excluido por alcance sin Playwright)                                                                |
| TypeScript móvil                  | `.\node_modules\.bin\tsc.cmd --noEmit`                                                                      | `0`    | 0 errores (`tsconfig.e2e.json` excluido por depender de `@axe-core/playwright`)                                                       |
| Contratos OpenAPI                 | `npm.cmd run test:contracts`                                                                                | `0`    | `openapi.json` y `scientific.proposal.openapi.json` sincronizados                                                                     |
| Persistencia offline / borradores | `npm.cmd run test:offline`                                                                                  | `0`    | **29 pruebas aprobadas (29/29)** en SQLite local                                                                                      |
| Configuración de captura          | `npm.cmd run test:capture-config`                                                                           | `0`    | **2 pruebas aprobadas (2/2)**                                                                                                         |
| Smoke unitario local              | `npm.cmd run test:smoke`                                                                                    | `0`    | **3 pruebas aprobadas (3/3)** contra servidor HTTP local de pruebas (sin llamadas a Kubero)                                           |
| Suite científica Jest             | `npm.cmd test -- src/features/scientific/__tests__/`                                                        | `0`    | **7 suites aprobadas (7/7), 119 pruebas aprobadas (119/119)**                                                                         |
| Suite completa Jest móvil         | `npm.cmd test`                                                                                              | `0`    | **61 suites aprobadas (61/61), 492 pruebas aprobadas (492/492)** tras integrar `732cc89` (incluye 4 pruebas agregadas en PR #19/main) |

---

## 5. Limitaciones y requisito explícito para validación final

- **Trabajo real y organización NO fueron validados:** no se ejecutaron pruebas con un **`job_id` real** ni contra un contexto de **organización real autorizada**, ni se realizaron llamadas o cambios a API/BD Kubero, ni flujo de login real.
- **Sin dispositivo/emulador ni Playwright/web en esta entrega:** conforme a las restricciones del entorno, no se usó emulador Android (reservado para `AQU-333`) y no se ejecutaron pruebas web/Playwright (`e2e/`).
- **Validación final dependiente de trabajo real y organización autorizada:** todas las respuestas `JobStatus` (`pending`, `queued`, `running`, `completed`, `failed`, `cancelled`) se probaron mediante dobles de transporte HTTP con validación real de DTOs (`parseGatewayJob`). Para dar por cerrada la validación final end-to-end de `AQU-347` en staging/producción es obligatorio contar con:
  1. Un **`job_id` real** que transite estados activos a terminales en el servicio científico del Gateway (`GET /api/v1/executions/{job_id}`), y
  2. Un **contexto de organización real autorizado** (`X-Organization-ID` / membresía activa del usuario autenticado) para confirmar el ciclo completo de seguimiento, navegación entre pantallas y detención en dispositivo real.
