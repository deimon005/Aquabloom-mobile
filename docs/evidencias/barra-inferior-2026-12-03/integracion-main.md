# Verificación tras integrar main

La primera integración se hizo sobre `3d20c74` de `main`. La resolución reúne el smoke
de sesión de AQU-313 y el de área segura del PR #12 en el mismo script.
Incluye el catálogo sintético como recorrido predeterminado. El diff conserva
el perfil Android de AQU-321 y la generación de reportes JSON de Playwright
que entraron en `main`.

La rama incorporó después `a03bd8a`, con la sesión vencida del perfil
de QA de AQU-314 y la evidencia de Panguipulli real de AQU-322.

Se verificó el flujo web con 13 pruebas Playwright, incluido el ciclo de
sesión de AQU-313. También pasaron 400 pruebas Jest, 29 pruebas de SQLite
y almacenamiento sin conexión, 2 de configuración nativa y 3 de la sonda
de preview. Se validaron formato, lint, TypeScript y los contratos OpenAPI.

Para comprobar la selección de modo, un ADB simulado registró el paquete
consultado por cada opción. También simuló una captura sin ventana antes de
entregar un XML válido. El script esperó otra captura y limpió el archivo
temporal al terminar.

## Android 16

Se usó un emulador x86_64 durante la primera integración. El APK local de
producto del PR #12 quedó identificado por su SHA-256. En gestos y tres
botones, las cuatro zonas táctiles
quedaron a 46 px de la barra del sistema y el toque de cada etiqueta abrió
la pantalla correspondiente. La flecha del login devolvió al Panel general.

Con el APK publicado de QA, el recorrido predeterminado abrió Catálogo y
mostró Panguipulli de los datos sintéticos. El recorrido AQU-313 confirmó
inicio de sesión, restauración después de reiniciar el proceso, cierre y
vuelta al login al iniciar otro proceso.

- [Salidas de Android y SHA-256 de los APK instalados](./integracion-main.json)
- [Instrucciones para repetir los recorridos](../../../qa/README.md#android-en-el-emulador)
