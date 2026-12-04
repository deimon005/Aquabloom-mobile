# Regresión de la barra inferior en Android

Prueba del 3 de diciembre de 2026 en un emulador x86_64 con Android 16
(API 36), resolución de 1080 × 2400 y sin sesión de usuario.

## Reproducción y resultado

El APK del PR #9 fija la altura total de la barra en 76 dp y su padding
inferior en 8 dp. Con tres botones, Android comienza su barra en el píxel
2274 y la zona táctil de Catálogo llega hasta el 2354. Tocar su etiqueta
puede activar Inicio de Android. El smoke ADB detectó 80 px de superposición
al ejecutar la prueba con el APK original.

| APK probado                | Modo de Android | Separación de las pestañas                    |
| -------------------------- | --------------- | --------------------------------------------- |
| Original del PR #9         | Tres botones    | Catálogo invade el área del sistema por 80 px |
| QA local con la corrección | Tres botones    | 46 px en las cuatro pestañas                  |
| QA local con la corrección | Gestos          | 46 px en las cuatro pestañas                  |

En ambos modos, el smoke tocó el texto de Catálogo, Mapa, Inicio y Perfil
para abrir las pantallas esperadas. La flecha del formulario de inicio de
sesión devolvió la app al Panel general. El registro de Android mostró cero
cierres fatales de AquaBloom durante esta ejecución.

- [Antes, con tres botones](./antes-tres-botones.png)
- [Después, con tres botones](./despues-tres-botones.png)
- [Después, con gestos](./despues-gestos.png)
- [Mediciones y resultados del smoke](./resultado.json)
- [Pasos para repetir la comprobación](../../../qa/README.md#área-segura-de-las-pestañas-en-android-16)

## Trazabilidad del binario

| Artefacto                                          | SHA-256                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| `AquaBloom-interfaz-flecha-regreso-2026-12-02.apk` | `bf6b3929f63fe95410bbf0d4162e6bcc78dac2ceb7898fef10dffdd15d2f8743` |
| `AquaBloom-tabs-area-segura-QA.apk`                | `05aa76ee75e49977598e310fb7f306c172eed44c47071c8534155193c6605ab6` |

El APK local de QA incorpora el bundle Hermes exportado con Expo desde la
corrección del commit `62b3042`. Se conservó el contenido de los demás
archivos del APK base, se alineó el paquete y se aplicó una firma local de
prueba. Se verificaron las firmas v2 y v3 y la huella del APK instalado.
La validación se limita a este binario local y al emulador indicado.
