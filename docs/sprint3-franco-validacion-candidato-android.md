# Aceptación Android del PR #19

Revisión de aplicación solicitada por Pamtom21. El código evaluado corresponde
a `8ea8463e057c8ed01e952e96b31554e0633171af`. Para cada resultado, identificar
el perfil, el build, el SHA-256 del APK instalado, la versión del sistema y la
fecha. Si se modifica el código o la configuración de compilación, construir
un APK nuevo para la revisión siguiente.

| Perfil       | Paquete                   | Fuente de datos                                                                           | Ejecución                                                                                  |
| ------------ | ------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `preview`    | `com.aquabloom.mobile`    | Gateway institucional y cuenta de prueba autorizada para las pantallas privadas           | [Build Android](https://github.com/deimon005/Aquabloom-mobile/actions/runs/47320714112)    |
| `android-qa` | `com.aquabloom.mobile.qa` | Cuenta, catálogo y respuestas de prueba. Android gestiona los permisos, TalkBack y SQLite | [Build Android QA](https://github.com/deimon005/Aquabloom-mobile/actions/runs/47320903312) |

## Montaje y registro

1. Abrir la ejecución del perfil, ir al enlace de EAS y confirmar el commit
   que indica el build. Descargar el APK asociado.
2. Elegir un emulador Android x86_64 o dispositivo de prueba. Esperar que
   aparezca Inicio de Android antes de correr la sonda. Usar el serial de
   `adb devices -l` y una cuenta de prueba del perfil correspondiente.
3. Instalar el archivo y comprobar que el hash del APK instalado coincide
   con el descargado. Guardar la salida JSON junto a las capturas.

```powershell
$apk = 'C:\ruta\AquaBloom-preview.apk'
$serial = 'emulator-5584'
adb -s $serial install -r $apk
./qa/android-apk-evidence.ps1 -Adb adb -Serial $serial -Apk $apk -Profile preview `
  -Commit '8ea8463e057c8ed01e952e96b31554e0633171af' `
  -BuildUrl 'https://github.com/deimon005/Aquabloom-mobile/actions/runs/47320714112'
./qa/android-smoke.ps1 -Adb adb -Serial $serial -ProductTabs
```

Repetir el smoke del producto con la fuente al 150 % en gestos y tres
botones. Guardar la salida del smoke con el modo de navegación y la
separación de cada control respecto de la barra del sistema. Ante un
bloqueo de System UI, registrar el incidente y repetir en un emulador
estable. Restaurar la fuente, los permisos y la red al terminar.

Con el paquete `android-qa` instalado y verificado, ejecutar
`./qa/android-smoke.ps1 -Adb adb -Serial $serial -RequireCatalogRetry`.
La salida JSON registra si apareció **Reintentar**, el lago visible
después de pulsarlo y los PID que verifican la recuperación en el mismo
proceso.

## Casos por tarjeta

Registrar `Aprobado`, `Falló` o `Bloqueado` por perfil y citar la
captura o el log. Ocultar datos de cuenta. Un caso controlado en Android
QA acredita la interacción nativa con esos datos de prueba. El resultado
de producto requiere su APK y su ambiente.

| Tarjeta | Pasos en Android y condición esperada                                                                                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AQU-317 | Abrir Catálogo, observar carga y lista, aplicar un filtro sin coincidencias y limpiarlo. Provocar una falla controlada o quitar la red con caché fría. Comprobar mensaje, acceso a filtros y reintento.           |
| AQU-318 | En Android QA recién instalado, abrir Catálogo, dejar que el fixture responda 503 y pulsar **Reintentar**. Confirmar que aparece Panguipulli en el mismo proceso.                                                 |
| AQU-319 | En preview buscar **Lago Panguipulli** por coincidencia exacta. Abrir ficha y mapa, confirmar región, polígono y estaciones. En el fixture repetir el caso sin estaciones y distinguirlo de un error de consulta. |
| AQU-320 | Con fuente al 150 % y TalkBack, recorrer Inicio, pestañas y Catálogo. Registrar etiquetas, orden de foco, lectura de estados y posibles recortes.                                                                 |
| AQU-329 | En Observaciones escribir una nota, pulsar **Tomar fotografía** y denegar el permiso nativo. Confirmar nota conservada, aviso visible y reintento disponible.                                                     |
| AQU-330 | Denegar ubicación hasta que aparezca **Abrir Ajustes**. Conceder permiso en primer plano. Volver, comprobar que la ubicación sigue vacía y solicitar la captura de forma explícita.                               |
| AQU-331 | Abrir una observación, desconectar la red y guardar el borrador incompleto. Forzar cierre, volver al lago con la misma sesión y recuperar el contenido. Reconectar y comprobar que sigue pendiente de envío.      |
| AQU-332 | Con TalkBack y fuente al 150 %, introducir una fecha inválida. Comprobar el anuncio y el retorno de foco. Corregir la fecha, avanzar a Nota y guardar.                                                            |
| AQU-341 | Abrir lista y ficha científica. Registrar valor, unidad, fecha UTC, procedencia y tratamiento de un campo ausente. Identificar el origen real o sintético que se está viendo.                                     |
| AQU-342 | Probar lista vacía, ficha sin coordenadas, error temporal y permiso denegado con respuestas controladas. Verificar que el 503 permite reintentar y que el 403 se distingue de vacío.                              |
| AQU-343 | Abrir la demostración explícita. Confirmar etiqueta sintética, estado experimental y límites indicados en la ficha.                                                                                               |
| AQU-344 | Con TalkBack recorrer lista, ficha y trabajo de la demostración. Cortar la red y comprobar el anuncio de desconexión.                                                                                             |
| AQU-353 | Repetir los casos críticos con TalkBack y fuente ampliada. Registrar cuáles controles se pueden activar, el foco, permisos y borrador tras cerrar y abrir el proceso.                                             |
| AQU-354 | Ejecutar el [guion](./sprint3-guion-demo-franco.md) con el perfil y APK anotados. Registrar los tramos realmente mostrados.                                                                                       |
| AQU-355 | Comprobar la [guía Android](./sprint3-guia-android-franco.md) con una instalación nueva, el SHA-256 instalado y el procedimiento de recuperación.                                                                 |
| AQU-356 | Registrar decisión y evidencia por tarjeta en la [matriz](./sprint3-franco-matriz.md), distinguiendo producto, QA controlada, pruebas automatizadas y antecedentes históricos.                                    |

La [evidencia del Sprint 3](./sprint3-evidencia-android-franco.md) documenta
los mismos flujos sobre APK archivados. Las pruebas Jest, Playwright y
smoke HTTP figuran en la sección de cobertura automatizada de la matriz.
