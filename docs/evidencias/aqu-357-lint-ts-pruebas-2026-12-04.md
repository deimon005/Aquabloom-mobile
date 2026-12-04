# AQU-357 · Registro de lint, TypeScript, pruebas y fallos reproducibles

**Fecha de verificación:** 2026-12-04  
**Repositorio y rama:** `deimon005/Aquabloom-mobile`, rama `demian/sprint-4`  
**Commit base verificado:** `d1cc4c6be3b974fbd164c7f06122cbcb98116aad` (`fix(map): validar marcador propio, encuadre y evidencia de captura (AQU-333)`)  
**Criterio Linear (AQU-357):** «Registrar lint, TypeScript, pruebas y fallos reproducibles»

> Nota de alcance: en esta verificación no se ejecutaron pruebas Playwright/web ni se utilizó el emulador Android (para no interferir con la verificación en curso de AQU-333 ni disparar flujos web). Tampoco se incluyeron secretos ni credenciales.

## 1. Resumen ejecutivo

Sobre el commit `d1cc4c6` de `demian/sprint-4`:

- **Código móvil (`src/`, `scripts/`, `qa/`) y configuración de app/Jest/ESLint:** formato Prettier (`format:check`), ESLint móvil (`eslint src scripts qa` y con `app.config.js`, `eslint.config.js`, `jest.config.js`, `jest.setup.js`), TypeScript móvil (`tsc --noEmit`), **58 suites / 426 pruebas Jest**, **29 pruebas SQLite (`test:offline`)**, **2 pruebas de permisos (`test:capture-config`)**, **2 contratos OpenAPI (`test:contracts`)**, **3 sondas locales (`test:smoke`)** y la exportación del bundle Hermes Android (`export:android`, 1.679 módulos) aprobaron con código de salida `0`.
- **Checks completos de `package.json` (`lint`, `typecheck`, `check`) y `expo install --check`:** presentan **fallos reproducibles** acotados al entorno local / carpeta `e2e/` web y a parches menores del SDK 57:
  1. `npm.cmd run lint` (`eslint .`) y `npm.cmd run typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.e2e.json`) fallan **exclusivamente** en [`e2e/accessibility.spec.ts`](../../e2e/accessibility.spec.ts) porque `@axe-core/playwright` no está presente en el `node_modules` local.
  2. `npm.cmd run check` falla de inmediato porque `pnpm` no está disponible en el `PATH` de este entorno Windows (y `corepack` tampoco está disponible), aunque los scripts internos ejecutados con `npm.cmd run` y `node_modules\.bin` sí operan.
  3. `.\node_modules\.bin\expo.cmd install --check` (paso final de [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)) falla con salida `1` por 9 paquetes de Expo SDK 57 con parches más recientes disponibles respecto al lockfile actual.

## 2. Entorno local observado

| Componente / parámetro              | Valor observado en esta verificación                                   | Referencia del repositorio                              |
| ----------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------- |
| Node.js                             | `v26.13.0`                                                             | `.nvmrc` (`24.3.0`), `package.json` (`>=24.3.0 <25`)    |
| Gestor disponible                   | `npm` `11.20.0` (`pnpm` y `corepack` ausentes en `PATH`)               | `package.json` (`pnpm@11.5.0`)                          |
| `node_modules/@playwright/test`     | Presente                                                               | `package.json` (`^1.63.0`)                              |
| `node_modules/@axe-core/playwright` | **Ausente** (en `pnpm-lock.yaml` figura `@axe-core/playwright@4.14.1`) | `package.json` (`^4.14.1`), `e2e/accessibility.spec.ts` |
| Emulador Android / Playwright web   | **No utilizados** por restricción explícita de la tarea                | —                                                       |

## 3. Distinción entre verificaciones completas y sólo móvil (commit `d1cc4c6`)

### 3.1 Formato, ESLint y TypeScript

| Verificación              | Comando ejecutado                                                                                           | Alcance                                                                                                                          | Salida | Resultado observado                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato completo          | `npm.cmd run format:check` (`prettier --check .`)                                                           | Todo el repo coincidente                                                                                                         | `0`    | `All matched files use Prettier code style!`                                                                                                      |
| Lint completo             | `npm.cmd run lint` (`eslint .`)                                                                             | Repo completo (incluye `e2e/`, ignora `dist/`, `coverage/`, `test-results/`, `playwright-report/`, `src/types/api.generated.ts`) | `1`    | **1 error, 0 advertencias** en `e2e/accessibility.spec.ts:1:28`: `Unable to resolve path to module '@axe-core/playwright' (import/no-unresolved)` |
| Lint sólo móvil           | `.\node_modules\.bin\eslint.cmd src scripts qa`                                                             | Código app, pruebas Jest, scripts SQLite/config y QA móvil                                                                       | `0`    | 0 errores, 0 advertencias                                                                                                                         |
| Lint móvil + configs raíz | `.\node_modules\.bin\eslint.cmd src scripts qa app.config.js eslint.config.js jest.config.js jest.setup.js` | Todo código móvil y configuración fuera de `e2e/`                                                                                | `0`    | 0 errores, 0 advertencias                                                                                                                         |
| TypeScript completo       | `npm.cmd run typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.e2e.json`)                               | App (`tsconfig.json`) + E2E (`tsconfig.e2e.json`)                                                                                | `2`    | `tsc --noEmit` pasa; falla en la segunda fase (`tsconfig.e2e.json`) con **5 errores** en `e2e/accessibility.spec.ts`                              |
| TypeScript sólo móvil     | `.\node_modules\.bin\tsc.cmd --noEmit`                                                                      | `src/**/*.ts`, `src/**/*.tsx` (`tsconfig.json`)                                                                                  | `0`    | 0 errores                                                                                                                                         |
| TypeScript sólo E2E       | `.\node_modules\.bin\tsc.cmd --noEmit -p tsconfig.e2e.json`                                                 | `playwright.config.ts`, `e2e/**/*.ts` (`tsconfig.e2e.json`)                                                                      | `2`    | **5 errores** en `e2e/accessibility.spec.ts` (`TS2307` y `TS7031`/`TS7006` derivados)                                                             |

### 3.2 Pruebas automatizadas y empaquetado Android (sin web ni emulador)

| Verificación                        | Comando ejecutado                                                                                      | Salida | Cobertura / conteo observado                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pruebas unitarias e integración     | `npm.cmd test` (`jest --runInBand`)                                                                    | `0`    | **58 suites aprobadas (58/58), 426 pruebas aprobadas (426/426)** en `43.799 s`                                                                                                              |
| Almacenamiento offline y borradores | `npm.cmd run test:offline` (`node --test scripts/offline.test.mjs scripts/observation-store.test.mjs`) | `0`    | **29 pruebas aprobadas (29/29)** con SQLite real en `476.1089 ms`                                                                                                                           |
| Permisos nativos de captura         | `npm.cmd run test:capture-config` (`node --test scripts/capture-config.test.mjs`)                      | `0`    | **2 comprobaciones aprobadas (2/2)** Android e iOS en `993.8557 ms`                                                                                                                         |
| Contratos OpenAPI                   | `npm.cmd run test:contracts`                                                                           | `0`    | `contracts/openapi.json → src/types/api.generated.ts` y `contracts/scientific.proposal.openapi.json → src/types/scientific.proposal.generated.ts` en sincronía                              |
| Sonda de preview local              | `npm.cmd run test:smoke` (`node --test qa/preview-smoke.test.mjs`)                                     | `0`    | **3 pruebas aprobadas (3/3)** en `888.234 ms`                                                                                                                                               |
| Bundle JS Android (Expo)            | `npm.cmd run export:android` (`expo export --platform android --max-workers 2`)                        | `0`    | `1679` módulos empaquetados en `26669 ms`, `30` assets, bundle Hermes `_expo/static/js/android/entry-f9bfd3b5ec72c6f31aa02bc4b97e7ba6.hbc` (`4.9MB`) y `metadata.json` (`2.1KB`) en `dist/` |
| Script compuesto `check`            | `npm.cmd run check`                                                                                    | `1`    | Falla antes de iniciar (`"pnpm" no se reconoce como un comando interno o externo`)                                                                                                          |
| Verificación de parches Expo        | `.\node_modules\.bin\expo.cmd install --check`                                                         | `1`    | `Found outdated dependencies` (9 paquetes de SDK 57; detalle reproducible en § 4.3)                                                                                                         |

**Notas observadas en la salida de pruebas aprobadas:**

- En Jest (`npm.cmd test`), las pruebas negativas de renovación/expiración de token en [`sessionRecovery.integration.test.tsx`](../../src/features/auth/__tests__/sessionRecovery.integration.test.tsx) (`console.error` de `AuthApiError: Invalid Refresh Token: Refresh Token Not Found`, status `400`) y [`androidQaFetch.test.ts`](../../src/infrastructure/__tests__/androidQaFetch.test.ts) (`console.warn` de `AuthApiError: Invalid Refresh Token: Refresh Token Expired`, status `400`, `code: 'refresh_token_not_found'`) registran trazas esperadas por el cliente de Supabase antes de pasar sus aserciones.
- En `npm.cmd run test:offline` bajo Node `v26.13.0`, Node emite la advertencia `MODULE_TYPELESS_PACKAGE_JSON` al cargar `src/features/observations/data/draftStore.ts` y `src/features/offline/data/cache.ts` (reparseados como ESM sin `"type": "module"` en `package.json`); todas las pruebas aprueban.

## 4. Fallos reproducibles y problemas web identificados (sin ejecutar web)

### 4.1 Fallo reproducible 1: `npm.cmd run lint` y `npm.cmd run typecheck` en `e2e/accessibility.spec.ts`

- **Dónde falla:** [`e2e/accessibility.spec.ts`](../../e2e/accessibility.spec.ts) (únicamente la parte web/Playwright).
- **Causa raíz observable:** `node_modules\@axe-core\playwright` no está instalado en la copia local (aun cuando figura en `package.json` y `pnpm-lock.yaml`), mientras que `eslint.config.js` incluye `e2e/` y `package.json` encadena `tsconfig.e2e.json` dentro de `typecheck`.
- **Reproducción exacta desde la raíz del repo (`d1cc4c6`):**
  ```powershell
  npm.cmd run lint
  # Salida 1:
  # C:\Users\deimo\Documents\ChatGPT\aquabloom\Aquabloom-mobile\e2e\accessibility.spec.ts
  #   1:28  error  Unable to resolve path to module '@axe-core/playwright'  import/no-unresolved

  npm.cmd run typecheck
  # Salida 2 (tras aprobar tsc --noEmit):
  # e2e/accessibility.spec.ts(1,28): error TS2307: Cannot find module '@axe-core/playwright' or its corresponding type declarations.
  # e2e/accessibility.spec.ts(33,50): error TS7031: Binding element 'id' implicitly has an 'any' type.
  # e2e/accessibility.spec.ts(33,54): error TS7031: Binding element 'impact' implicitly has an 'any' type.
  # e2e/accessibility.spec.ts(33,62): error TS7031: Binding element 'nodes' implicitly has an 'any' type.
  # e2e/accessibility.spec.ts(36,27): error TS7006: Parameter 'node' implicitly has an 'any' type.
  ```
- **Aislamiento móvil verificado:** ejecutando `.\node_modules\.bin\eslint.cmd src scripts qa` y `.\node_modules\.bin\tsc.cmd --noEmit`, ambos comandos salen con `0`.

### 4.2 Fallo reproducible 2: invocación de `pnpm` en scripts compuestos (`check` / `qa`) en este entorno

- **Causa raíz observable:** `package.json` define `check`, `qa`, `api:setup` y `doctor` invocando `pnpm` literal, pero ni `pnpm` ni `corepack` están presentes en `PATH` en esta máquina (`where.exe pnpm` vacío, `Test-Path "$env:LOCALAPPDATA\pnpm\pnpm.exe"` = `False`).
- **Reproducción exacta:**
  ```powershell
  npm.cmd run check
  # Salida 1: "pnpm" no se reconoce como un comando interno o externo, programa o archivo por lotes ejecutable.
  ```
- **Equivalente verificado sin `pnpm`:** ejecutar cada paso por separado vía `npm.cmd run` / `node_modules\.bin` (distinguiendo `eslint src scripts qa` y `tsc --noEmit` para móvil).

### 4.3 Fallo reproducible 3: `expo install --check` reporta 9 dependencias desactualizadas de SDK 57

- **Dónde ocurre:** paso final de [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml#L45) (`pnpm exec expo install --check`), ya observado anteriormente en [`qa/README.md`](../../qa/README.md#L168-L171).
- **Reproducción exacta:**
  ```powershell
  .\node_modules\.bin\expo.cmd install --check
  ```
- **Salida observada (código de salida `1`, `Found outdated dependencies`):**
  - `@expo/metro-runtime@57.0.16` — esperado `~57.0.19`
  - `expo@57.0.28` — esperado `~57.0.34`
  - `expo-constants@57.0.21` — esperado `~57.0.25`
  - `expo-dev-client@57.0.20` — esperado `~57.0.22`
  - `expo-image-picker@57.0.20` — esperado `~57.0.22`
  - `expo-linking@57.0.12` — esperado `~57.0.14`
  - `expo-location@57.0.21` — esperado `~57.0.24`
  - `expo-router@57.0.26` — esperado `~57.0.32`
  - `expo-sqlite@57.0.4` — esperado `~57.0.7`

### 4.4 Problemas y exclusiones web / Playwright sin ejecutar pruebas web

1. **Bloqueo estático web previo en esta copia local:** la falta de `@axe-core/playwright` en `node_modules` impide compilar y hacer lint de `e2e/accessibility.spec.ts` en este entorno hasta reinstalar con el lockfile (`pnpm install --frozen-lockfile`).
2. **Exclusión deliberada de Playwright/E2E web en `demian/sprint-4`:** mediante el commit `383dc2a` (`ci: omitir Playwright y E2E web en rama demian/sprint-4`), tanto [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) como [`.github/workflows/ui-review.yml`](../../.github/workflows/ui-review.yml) desactivan la instalación de Chromium, la ejecución de `pnpm run test:e2e` y la subida del reporte Playwright cuando la rama es `demian/sprint-4`.
3. **Interacción entre `ci.yml` y `pnpm run check` en `demian/sprint-4`:** aunque `ci.yml` en `demian/sprint-4` omite `test:e2e`, el paso `Run mobile QA suite (without web E2E)` ejecuta `pnpm run check`, que a su vez corre `eslint .` y `tsc --noEmit -p tsconfig.e2e.json` (dependientes de que `@axe-core/playwright` esté instalado por `pnpm install --frozen-lockfile` en el runner). Además, el paso final `expo install --check` sigue fallando con salida `1` mientras se conserven las versiones actuales del lockfile.
4. **Cobertura web no re-evaluada aquí:** los recorridos web (`e2e/*.spec.ts`, servidor `expo start --web --port 8091` en `playwright.config.ts`) no se ejecutaron sobre `d1cc4c6`, por lo que no se certifica estado en navegador de los cambios recientes posteriores a la integración de `main` (`e341174` / `1141688`).

## 5. Verificaciones móviles previas ya registradas en `demian/sprint-4` (referencia)

Las verificaciones nativas en emulador Android y contra el gateway desplegado ya documentadas en la rama permanecen en sus respectivos informes (no se re-ejecutaron en emulador durante AQU-357):

| Tarea                              | Documento en repo                                                                                                                                                                                                                                        | Alcance y estado registrado                                                                                                                                                                                                               |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AQU-321                            | [`aqu-321-android-preview-2026-12-03.md`](./aqu-321-android-preview-2026-12-03.md)                                                                                                                                                                       | APK EAS `preview` (`d10341c9-...`, commit `d824e21`, SHA-256 `BA344AAE...`), inspección de bundle sin secretos y conexión HTTPS al gateway real.                                                                                          |
| AQU-322                            | [`aqu-322-panguipulli-real-2026-12-04.md`](./aqu-322-panguipulli-real-2026-12-04.md)                                                                                                                                                                     | Parsers reales y recorrido público de `Lago Panguipulli` en `emulator-5554` (API 37, APK `655698a`, SHA-256 `7b7c80bc...`); en ese punto pasaron 55 suites / 395 pruebas Jest.                                                            |
| AQU-323                            | [`aqu-323-panguipulli-mapa-encuadre-2026-12-04.md`](./aqu-323-panguipulli-mapa-encuadre-2026-12-04.md)                                                                                                                                                   | APK EAS `preview` (`5a973730-...`, commit `2c03bc9`, SHA-256 `59AAC925...`) en `emulator-5554`: polígono de Lago Panguipulli encuadrado con ficha abierta y cerrada; 56 suites / 408 pruebas Jest en ese punto.                           |
| AQU-324                            | [`aqu-324-contrato-cientifico-2026-12-04.md`](./aqu-324-contrato-cientifico-2026-12-04.md)                                                                                                                                                               | Contraste del contrato científico frente a OpenAPI y gateway `https://api-aquabloom-sur.inf.uct.cl` (`831e2cb`) sobre `8d1d9b5`.                                                                                                          |
| AQU-313 / AQU-314 / Barra inferior | [`barra-inferior-2026-12-03/README.md`](./barra-inferior-2026-12-03/README.md), [`integracion-main.md`](./barra-inferior-2026-12-03/integracion-main.md), [`AQU-314-android-session-expiry.json`](../../qa/evidence/AQU-314-android-session-expiry.json) | Evidencia Android previa (API 36 y API 37) de área segura de pestañas, ciclo de sesión y vencimiento con retorno de destino integrada desde `main` (`e341174`).                                                                           |
| AQU-333                            | [`aqu-333-posicion-capturada-2026-12-04.md`](./aqu-333-posicion-capturada-2026-12-04.md)                                                                                                                                                                 | Pruebas automatizadas añadidas en `d1cc4c6`; verificación parcial en `emulator-5554` sin credenciales sobre el APK previo (`2c03bc9`), con compilación/instalación de `android-qa` pendiente por falta de NDK/CMake y `EXPO_TOKEN` local. |

## 6. Estado de repositorio y limitaciones honestas

- **Sin secretos ni cambios de código:** este registro se limita a documentación y no modifica `src/`, `e2e/`, `package.json`, `pnpm-lock.yaml`, `eas.json` ni flujos de CI.
- **Preservación de estado local:** se conserva intacto el stash previo (`stash@{0}: On demian/sprint-2-cierre: backup-demian-sprint-2-cierre-before-aqu-322-20261204`) y no se realizó `merge`, `push` ni publicación de PR.
- **No sustituye prueba en dispositivo/emulador de `d1cc4c6` ni E2E web:** las suites Jest, Node, contratos y `export:android` validan código, pruebas con dobles de plataforma/red, SQLite real y empaquetado Hermes sobre `d1cc4c6`, pero no ejercitan un APK nuevo compilado desde `d1cc4c6` ni navegador web.
