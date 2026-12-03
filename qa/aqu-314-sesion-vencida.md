# AQU-314 · Recuperar el destino tras vencer la sesión

El criterio de aceptación es volver a autenticar y retomar exactamente la
pantalla privada solicitada. Las pruebas usan cuentas y respuestas del Gateway
sintéticas.

| Comprobación                                                 | Evidencia esperada                                                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| La sesión vence con una observación abierta o al solicitarla | Playwright adelanta el reloj del navegador y comprueba que el Gateway recibe `POST /auth/refresh` y responde `401`.   |
| Protección de la observación mientras la sesión está cerrada | El formulario privado desaparece y `/login` conserva en `returnTo` la ruta completa de la observación.                |
| Volver a autenticar                                          | La app vuelve al formulario del mismo lago y usa el token de la segunda sesión.                                       |
| Sesión persistida                                            | Jest ejerce el cliente Gateway con almacenamiento simulado y comprueba que el rechazo de renovación retira la sesión. |

## Repetir

Desde la raíz, con Node 24 y pnpm 11.5.0:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm exec jest --runInBand --testTimeout=15000 src/features/auth/__tests__/ src/infrastructure/__tests__/gatewayAuth.test.ts
pnpm run test:e2e e2e/session-expiry-destination.spec.ts
```

El flujo [UI review](../.github/workflows/ui-review.yml) ejecuta Jest y
Playwright y guarda los informes JSON y HTML en el artefacto `ui-review`.

## Alcance de la prueba

En web, una nueva consulta comprueba la sesión antes de enviar su token. La
prueba usa esa consulta para provocar el intento de renovación mientras la
pantalla está abierta, o al entrar desde el detalle del lago. La comprobación
usa la misma página del navegador durante todo el recorrido.

El APK actual de QA usa el [transporte Supabase simulado](../src/infrastructure/http/androidQaFetch.ts),
que siempre renueva la sesión. La verificación de rechazo de renovación en
Android con SecureStore real requiere un entorno de QA que pueda controlar esa
respuesta. Los escenarios de este PR comprueban el rechazo de `/auth/refresh`.
