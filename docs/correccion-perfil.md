# Cierre al abrir Perfil · 2 de diciembre de 2026

## Falla y corrección

La APK `f09c0727…` cerraba el proceso Android al alternar Inicio y Perfil. Se
reprodujo el cierre en el segundo ciclo: Fabric intentaba insertar una vista
que aún pertenecía a otro contenedor (`addViewAt`, `already has a parent`).

El contenedor predeterminado de iconos de Expo Router monta dos copias de cada
icono, activa e inactiva, y alterna su opacidad al enfocar una pestaña. La traza
nativa identificó esas vistas durante el cambio de pestaña y la redirección a
inicio de sesión. Los iconos hechos con vistas se reubicaban mientras Android
retiraba la pantalla anterior.

La presentación mantiene un solo icono por pestaña, junto a su etiqueta, en un
contenedor nativo estable. Se conserva el botón de navegación original con sus
eventos, enlace, estado de selección y etiqueta accesible. La cabecera y los
colores del diseño se conservan.

No se modifican API, Gateway, autenticación/MFA, reglas de sesión, consultas,
contratos, almacenamiento ni dependencias. Perfil sigue requiriendo sesión;
el arreglo no evita ese control ni inicia sesión automáticamente.

## Verificación

- QA Android: 12 ciclos de navegación cálida Inicio → Perfil → Inicio, mismo
  proceso durante toda la ejecución y cero cierres fatales. Se verificó además
  que el acceso de Perfil mostrara el formulario de inicio de sesión en esta
  sesión anónima, conservando el mismo proceso.
- 54 suites y 393 pruebas unitarias aprobadas.
- Nueve E2E aprobados: incluye visitas anónimas repetidas a Perfil, además de
  los recorridos del Gateway, MFA, perfil autenticado con servicios simulados,
  catálogo, borradores y ciencia.
- QA local: formato, ESLint, TypeScript, 29 casos SQLite, dos de permisos,
  sincronización de ambos contratos y tres casos smoke aprobados.
- `UI review` repite las comprobaciones de QA y E2E en GitHub y conserva los
  informes durante 14 días. El resultado remoto se enlaza en la PR #9.

Las [evidencias](evidencias/perfil-2026-12-02/) distinguen el cierre anterior,
la inspección Android y las pruebas simuladas. No se introdujeron credenciales
ni se borraron datos. La inspección Android no valida contenido privado de una
cuenta autenticada, sensores físicos ni precisión ambiental.

## Repetir el caso Android

Con el emulador iniciado y la APK normal instalada:

```powershell
$env:ANDROID_SERIAL='emulator-5580'
$env:PROFILE_SMOKE_CYCLES='12'
node qa/profile-navigation-smoke.mjs
```

Configurar `ANDROID_HOME` o `ADB_PATH` si `adb` no está en el entorno. El script
falla si cambia o desaparece el proceso o si encuentra un cierre fatal de esa
ejecución. No instala, desinstala, borra almacenamiento ni introduce claves.
Para reproducir la comprobación web, usar los comandos de la guía de interfaz
y `corepack pnpm exec playwright test e2e/navigation.spec.ts`.

La APK anterior se conserva como referencia local. La nueva APK usa la misma
firma y se instala como actualización para preservar los datos. La revisión y
aprobación humanas siguen pendientes en la PR.
