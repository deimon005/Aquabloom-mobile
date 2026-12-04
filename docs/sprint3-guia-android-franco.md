# Instalación y recuperación en Android

AQU-355. Usar un emulador Android o un dispositivo de prueba con depuración
habilitada. El recorrido documentado usó Android 16 x86_64 y TalkBack 16.0.
Registrar la versión de Android, el perfil del build, el commit de origen y
el SHA-256 del APK. El commit identifica el código y el SHA-256 identifica
el archivo exacto que se instaló.

| Perfil       | Paquete                   | Entorno                                                         |
| ------------ | ------------------------- | --------------------------------------------------------------- |
| `preview`    | `com.aquabloom.mobile`    | Gateway configurado para el build y cuenta de prueba del equipo |
| `android-qa` | `com.aquabloom.mobile.qa` | Catálogo y cuenta sintéticos con permisos nativos               |

En la ejecución de **Android Preview (Expo)**, comprobar que el perfil y
el commit correspondan a la prueba. Descargar el artefacto asociado desde
el enlace de Expo que informa el job.

## Instalación y arranque

Desde la carpeta de Platform Tools y con el emulador abierto, ejecutar:

```powershell
.\adb.exe devices -l
$serial = 'emulator-5554'
$apk = 'C:\ruta\al\AquaBloom.apk'
$package = 'com.aquabloom.mobile'
Get-FileHash -LiteralPath $apk -Algorithm SHA256
.\adb.exe -s $serial install -r $apk
.\adb.exe -s $serial shell am start -W -n "$package/.MainActivity"
```

Ajustar `$serial` según ADB y `$package` según el perfil. Usar `install -r`
para conservar datos durante una actualización compatible. Ante un error
de firma, usar un emulador de prueba aparte para preservar los borradores
de la instalación existente.

Confirmar que Inicio se ve y que abre el catálogo. En el preview conectado
al Gateway institucional, buscar **Panguipulli** y abrir **Lago
Panguipulli** por coincidencia exacta. **EVAL - Lago Panguipulli** es otro
registro. Si aparece el estado de error, pulsar **Reintentar**. Si
persiste, registrar hora, SHA-256 y respuesta de `/health` y `/lakes` en
el entorno configurado para ese APK.

Desde la raíz del repositorio se puede comprobar el Gateway institucional
en paralelo al recorrido Android.

```powershell
pnpm run qa:preview https://api-aquabloom-sur.inf.uct.cl/api/v1
```

## Permisos y recuperación

1. Iniciar sesión con una cuenta de prueba, elegir un lago y abrir
   **Observaciones de terreno**. Escribir una fecha y nota sintéticas.
2. Pulsar la acción de cámara o ubicación. Si se rechaza, volver a la
   acción o pulsar **Abrir Ajustes** si el sistema ya agotó los avisos.
   Habilitar el permiso para AquaBloom mientras se usa la aplicación.
   Volver, comprobar fecha y nota y solicitar la captura de nuevo.
3. En el formulario, pulsar **Guardar borrador local** aun si faltan
   foto o posición. Esperar **Guardado local · Pendiente de envío**.
4. Detener la app con `adb shell am force-stop` usando el serial y paquete
   de prueba. Tras reabrirla, volver al mismo lago con la misma cuenta y tocar
   **Ver borradores guardados**. Elegir el borrador y comprobar los campos.
   Si el guardado falla, conservar la edición y reintentar antes de salir.
   Si falla la lectura, pulsar **Reintentar** en el aviso del borrador antes
   de crear uno nuevo.

La primera instalación y el arranque se comprobaron con el APK normal
`f4b4b9f`. El reintento, los permisos y la reapertura de borradores se
comprobaron en Android con el perfil de QA del repositorio. La integración
pública del Gateway institucional también tiene un recorrido con el
catálogo real. Consultar la [evidencia Android](./sprint3-evidencia-android-franco.md),
la [integración con Panguipulli](./evidencias/aqu-322-panguipulli-real-2026-12-04.md)
y la [matriz de cierre](./sprint3-franco-matriz.md).

## Repetir el recorrido cuando el catálogo de preview falla

Ejecutar **Android Preview (Expo)** en la rama que se está probando con el
perfil **android-qa**. Usar el enlace de Expo del job y registrar el SHA.
El paquete de QA se instala como `com.aquabloom.mobile.qa` y usa el nombre
**AquaBloom QA**. En las instrucciones de ADB, cambiar el nombre del paquete
por el de QA. La cuenta de prueba es `franco@example.test` con la contraseña
sintética `fixture-password`.

El catálogo de QA provoca tres respuestas 503 al consultar la lista por
primera vez. Esperar el mensaje de error, pulsar **Reintentar** y abrir
**Panguipulli (prueba QA)**. Los permisos, preferencias de accesibilidad
y SQLite pertenecen al sistema Android del emulador. La cuenta, el
catálogo, la escena de cámara y la posición del emulador son de prueba.

1. Anotar la fecha y la nota antes y después de denegar cámara. Capturar
   el diálogo del sistema, el aviso de AquaBloom y la nota conservada.
2. Denegar ubicación hasta que la app ofrezca Ajustes. Habilitar ubicación
   en primer plano y volver. Comprobar que la posición sigue vacía hasta
   pulsar **Capturar ubicación**. Usar una posición simulada conocida.
3. Activar TalkBack y texto al 150 %. Recorrer fecha, nota, error de fecha
   y acción de guardar. Comprobar el texto anunciado y el foco cuando
   aparece el error. Corregirlo, guardar y salir de la app. Al reabrirla,
   recuperar el mismo borrador y verificar la nota.
4. Con TalkBack, recorrer la lista, ficha y trabajo científico del ejemplo.
   Cortar la red en la app virtual y comprobar la lectura del aviso.
5. Registrar los resultados por criterio y restaurar red, fuente y
   TalkBack del emulador. Distinguir cualquier falla de preview o del
   servicio real de la evidencia obtenida en QA.
