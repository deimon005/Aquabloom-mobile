# Flecha de regreso en inicio de sesión

La cabecera de inicio de sesión muestra siempre una flecha blanca sobre el azul
de AquaBloom. Si existe una pantalla anterior, vuelve a ella. Si el acceso
protegido reemplazó la única pantalla, regresa al inicio. Esto permite salir
desde Perfil sin cuenta y cancelar el acceso a observaciones para seguir
consultando la ficha pública del lago.

El botón tiene etiqueta «Volver atrás», área de 48 × 48, foco visible y acceso
por teclado. El cambio se limita a la presentación de la cabecera: no modifica
el formulario, los destinos después de autenticar, las sesiones ni la API.
Los contenidos privados siguen requiriendo autenticación.

## Repetir las pruebas

Usar Node 24.3.0, pnpm 11.5.0 y un checkout limpio de la rama de la PR. No
hacen falta cuentas personales, contraseñas ni claves del servidor. Dejar el
puerto 8091 libre para los E2E. Preparar y ejecutar toda la batería:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm run api:setup
corepack pnpm exec playwright install chromium
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm exec jest --runInBand --testTimeout=15000
corepack pnpm run test:offline
corepack pnpm run test:capture-config
corepack pnpm run test:contracts
corepack pnpm run test:smoke
corepack pnpm run test:e2e
```

Para ejecutar solo la regresión de esta flecha:

```sh
corepack pnpm exec jest --runInBand src/features/auth/__tests__/LoginBackButton.test.tsx
corepack pnpm exec playwright test e2e/navigation.spec.ts
```

Las dos pruebas unitarias comprueban las salidas con y sin historial. Los E2E
comprueban tres entradas consecutivas desde Perfil y regreso por la flecha,
el acceso directo a `/login` y el regreso con teclado, además del retorno a un
lago público después de cancelar el acceso a observaciones. Este último caso
verifica también que no se envíe ninguna solicitud de autenticación.

Los E2E usan servicios simulados, sin cuentas personales. El flujo `UI review`
de la PR ejecuta además la batería completa de QA, pruebas unitarias y E2E.
La evidencia Android y los resultados de esta revisión se conservan en
`docs/evidencias/regreso-2026-12-02/` y en la entrega de la PR #9.

Para QA manual con sesión anónima en Android: abrir Perfil, comprobar la flecha
en «Iniciar sesión», pulsarla y comprobar «Panel general». Repetir el recorrido
sin reiniciar la aplicación. Abrir también directamente la ruta de acceso y
comprobar que la flecha ofrece salida aunque no exista una pantalla previa.
No desinstalar ni borrar datos para verificar o actualizar la APK.

Para repetir la comprobación automática de estabilidad nativa, instalar la APK
de revisión como actualización (`adb install -r <archivo.apk>`), iniciar el
emulador, configurar `ANDROID_HOME` y ejecutar:

```powershell
$env:ANDROID_SERIAL='emulator-5580'
$env:PROFILE_SMOKE_CYCLES='12'
node qa/profile-navigation-smoke.mjs
```

El script verifica proceso y cierres durante 12 recorridos por enlaces internos;
no pulsa la flecha. El clic real de la flecha se verificó por separado en dos
recorridos manuales Perfil → acceso → Inicio, con capturas del resultado. La
comprobación local usó Android 17/API 37, arquitectura x86_64 y sesión anónima.
No acredita acceso nativo autenticado. Resultado de esta revisión: 55 suites y
395 unitarias, 11 E2E, 29 casos SQLite, dos de permisos y tres smoke aprobados;
ambos contratos sincronizados y controles de formato, código y tipos aprobados.

Las pruebas y sus servicios simulados están en el repositorio. Los resúmenes
y capturas quedan versionados en la carpeta de evidencia; los informes completos
de ejecución local se adjuntan a la entrega en borrador enlazada en la PR.
`UI review` vuelve a ejecutarlos en GitHub y conserva sus propios informes como
artefactos durante 14 días. La aprobación humana de la PR sigue pendiente.
