# Regresión Android de José · Sprint 3

Este ejecutable de pruebas usa los casos de uso, SQLite, archivos y SecureStore
del proyecto sobre Android. Las fotos, coordenadas, cuentas y respuestas de red
son **sintéticas**. No utiliza cuentas reales ni envía solicitudes a un servidor.

El punto de entrada `native-entry.tsx` se compila solo con `android.init.gradle`.
Su identificador es `com.aquabloom.mobile.joseqa`, con almacenamiento separado.
El APK es depurable para extraer los informes; **no se distribuye como producto**.
La entrada habitual `expo-router/entry` no importa este directorio.

## Procedimiento

1. Iniciar un emulador de pruebas. No usar datos de terreno ni cuentas reales.
2. Compilar `assembleRelease` con los dos scripts de inicialización y
   `JOSE_QA_VERSION=1`. Guardar el APK como `jose-qa-v1.apk`.
3. Ejecutar `run-android.ps1 -Phase Seed -EvidenceDirectory ... -Apk ...`.
   Esta fase limpia exclusivamente la aplicación aislada de QA para repetir el
   ensayo con sus registros desechables. Las fases siguientes conservan datos.
4. Ejecutar `-Phase RecoverOffline`: detiene el proceso, activa modo avión,
   reabre y compara campos, propiedad, UUID, estado y contenido exacto de fotos.
5. Compilar con `JOSE_QA_VERSION=2`, conservando el mismo código e identificador.
6. Ejecutar `-Phase Upgrade -Apk ...`: instala con `adb install -r`, sin borrar
   datos, y repite recuperación, aislamiento, edición, eliminación y foto faltante.

La compilación en Windows usa JDK 21 y el ajuste de rutas ya existente:

```powershell
cd android
.\gradlew.bat assembleRelease --init-script ..\scripts\android-windows.init.gradle --init-script ..\qa\android.init.gradle --no-daemon --max-workers=2 '-PreactNativeArchitectures=arm64-v8a,x86_64'
```

Se guardan informes JSON por fase, capturas, versión Android, modo avión,
identidad del paquete, hashes SHA-256 y resultado de instalación. Los informes
no incluyen tokens, contraseñas ni semillas MFA. La sesión se comprueba con
el adaptador real y SecureStore, inyectando respuestas de red sintéticas.

Este ensayo comprueba persistencia y límites del cliente. No acredita sensores
físicos, permisos del Gateway científico real ni una migración entre cualquier
par de versiones históricas. El retorno al destino privado, el formulario,
reconexión y visibilidad ante errores se complementan con Jest y Playwright.
