# Cierre de Android al cambiar de lago

## Causa y reproducción

El 29 de noviembre de 2026 se reprodujo en el APK normal el cierre al pulsar
Lago Neltume después de cargar Lago Budi. El registro nativo identifica
`JSApplicationIllegalArgumentException` al actualizar `afterId` de `MLRNLayer`,
causada por `NullPointerException` en `MLRNLayer.setAboveLayerID`, línea 81.

La versión efectiva instalada de MapLibre React Native es 11.3.10. Su setter
Android acepta una referencia nullable, pero al retirar la referencia de una
capa ya montada ejecuta `addAbove(mAboveLayerID!!)`. La consulta del nuevo lago
retira temporalmente el polígono mientras carga; el marcador de estaciones
cambiaba entonces de `afterId="lake-outline"` a `undefined`. El cierre ocurre
en el hilo nativo y no puede recuperarse con un aviso de error de React.

El contrato de orden relativo se describe en la
[documentación de Layer](https://maplibre.org/maplibre-react-native/docs/components/layer/).
La causa concreta se comprobó contra el código Kotlin de la dependencia local
y el registro del dispositivo, no se dedujo solo de la captura del diálogo.

## Corrección

Código del APK: `8eed15ba76b399689f5e31f908ca686d2be557f1`.

Las fuentes y las capas nativas mantienen una cadena de orden constante:
relleno, predicciones, máscara, contorno, estaciones, estimaciones, mediciones
y posición capturada. Durante las cargas, los datos ausentes se representan
con colecciones GeoJSON vacías. El orden relativo de las capas permanece fijo
al cargar otro lago. Una colección vacía no añade resultados
ni polígonos inventados. Se conserva el orden de superposición de resultados.

El cambio se limita al adaptador visual Android/iOS y sus pruebas. Conserva
las reglas de filtrado del catálogo, autorización científica, separación por
cuenta y controles offline. No cambia dependencias, credenciales ni esquemas.

## Verificación

La prueba de regresión reprodujo el fallo antes de corregirlo. Simula la
restricción real del setter nativo y recorre lago cargado, detalle ausente,
otro lago y desaparición de resultados con posición GPS presente. También
comprueba que se retiran los datos del lago anterior. Las pruebas específicas
de mapa pasaron tras la corrección.

`pnpm check` aprobó 57 suites/383 pruebas Jest, 32 pruebas SQLite, dos de permisos
y cinco de arquitectura, además de formato, ESLint y TypeScript. Las pruebas web
no sustituyen la regresión nativa de este cierre específico de Android.

Se compiló e instaló el APK normal `AquaBloom-cambio-lagos-8eed15b.apk`, en modo
release y sin ejecutable de QA, sin borrar datos. SHA-256 del artefacto y del APK
instalado: `9af2051e05c08bf9b80066c8aef46a67044340ddf5e34bf077eb0aa0d6885739`.

La prueba visual en Android 17/API 37 recorrió Budi → Neltume → Riñihue → Budi →
Neltume → Riñihue, tres cambios rápidos entre esos lagos y finalmente Panguipulli:
nueve cambios, cuatro lagos distintos. Incluyó estados de carga, resultados ya
consultados y un lago sin estimaciones. El proceso mantuvo el PID 8557 y el
registro de cierres quedó vacío durante el ensayo. El registro anterior se
archivó antes de reiniciar el búfer de diagnóstico.

La sesión personal se conservó al actualizar y se comprobaron en pantalla los
resultados autenticados: Budi con cuatro estimaciones/mediciones, Neltume con una
y Panguipulli con una, además de sus cuatro estaciones. Esto completa la
comprobación visual autenticada pendiente en la entrega de datos reales. Son
resultados históricos y estimaciones experimentales, no condiciones actuales.

- [Verificación del APK instalado](evidencias/jose-sprint3-2026-11-29/cambio-lagos/verification.json).
- [Secuencia y comprobación del proceso](evidencias/jose-sprint3-2026-11-29/cambio-lagos/native-regression.json).
- [Registro del cierre anterior](evidencias/jose-sprint3-2026-11-29/cambio-lagos/crash-before.log).
- [Registro posterior al ensayo](evidencias/jose-sprint3-2026-11-29/cambio-lagos/crash-after.log).
- Video local: `D:\Integracion\entregas\jose-sprint3-2026-11-29\cambio-lagos\cambio-lagos-8eed15b.mp4`.

![Panguipulli después de los cambios de lago](evidencias/jose-sprint3-2026-11-29/cambio-lagos/panguipulli-after.png)

## Recuperación y límites

La actualización se instala con `adb install -r`, con el identificador y la firma
existentes. No borrar almacenamiento, observaciones, fotos o sesión para actualizar.
Se conserva el APK anterior como recuperación técnica; contiene el defecto descrito
y reinstalarlo no constituye una solución al cierre.

La comprobación del emulador no sustituye la revisión de otro integrante ni
las pruebas en dispositivos físicos. Siguen vigentes los avisos de dependencias
del [registro de seguridad y arquitectura](seguridad-arquitectura-jose-sprint3.md).
