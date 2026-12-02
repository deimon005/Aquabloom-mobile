# Auth (AQU-17–28)

El cliente de autenticación en `src/infrastructure/auth/authClient.ts` usa el
gateway de AquaBloom Sur por defecto (`POST /auth/login`, `POST /auth/refresh`,
`POST /auth/logout`) a partir de `env.apiUrl` (retirando el sufijo `/api/v1` y
conservando cualquier prefijo de proxy). El cliente heredado de Supabase en
`src/infrastructure/auth/supabase.ts` se conserva solo para configuración
explícita heredada o el modo `androidQa`.

En ambos modos la sesión se persiste con SecureStore en Android/iOS (sin
fallback a almacenamiento en texto plano) y únicamente en memoria en web. El
formulario de login soporta el desafío de segundo factor (`MFA_REQUIRED` /
`INVALID_SECOND_FACTOR` con `second_factor` de 6 a 64 caracteres) y rechaza
sesiones incompletas con `mfa_required: true`. `AuthProvider` carga la sesión,
escucha sus eventos y expone `useCurrentUser`. Reinicia la app para aplicar
cambios de configuración.

`ProfileScreen` muestra los datos de perfil que devuelve el proveedor. El
gateway entrega el correo en la sesión. El nombre y el teléfono se muestran
cuando el proveedor los incluye.

El gateway revoca la sesión asociada al token de acceso. `signOutAndClearCache`
cancela las consultas y limpia las cachés antes y después del cierre. Durante
la operación el proveedor desmonta las pantallas. Si el cierre falla, se
conserva la sesión y se ofrece reintentar. Al cambiar de cuenta o recibir
`SIGNED_OUT` también se descartan consultas y estado de pantallas. Los
refrescos del mismo usuario conservan la caché.

Las pruebas de integración ejercitan formulario, cliente del gateway y SDK de
Supabase, `AuthProvider` y perfil con transporte HTTP simulado. No requieren
credenciales.

`SessionLifecycle` controla el refresco en primer plano por `AppState`.
`RequireSession` redirige al login al abrir una ruta privada. Los visitantes
pueden abrir el catálogo y el mapa. El cierre y los cambios
de usuario limpian la caché persistente. Ver `docs/demian-session.md` para la
persistencia y `docs/jose-auth-delivery.md` para la entrega previa.

## Rutas de código

- [domain/loginSchema.ts](domain/loginSchema.ts) contiene la validación de credenciales y segundo factor.
- [application](application) contiene `AuthProvider`, `SessionLifecycle`, el inicio y cierre de sesión, el destino de retorno y la lectura del usuario.
- [presentation](presentation) contiene `LoginForm`, `ProfileScreen`, `RequireSession` y mensajes de error.
- [infraestructura de autenticación](../../infrastructure/auth) contiene `authClient.ts`, `gatewayAuth.ts`, `supabase.ts`, `types.ts` y las variantes de almacenamiento.

[AppProviders](../../providers/AppProviders.tsx) conecta `QueryClient`, conectividad, el ciclo de vida de sesión y el estado del usuario. La [ruta de login](../../app/login.tsx) compone el formulario con el caso de inicio de sesión. Las rutas privadas conectan su pantalla a `RequireSession`.

Las [pruebas de autenticación](__tests__) comprueban sesión, segundo factor, navegación y limpieza de caché. Las [pruebas de infraestructura](../../infrastructure/__tests__) verifican el cliente del gateway, selección de modo, almacenamiento y cliente HTTP con transporte de prueba.
