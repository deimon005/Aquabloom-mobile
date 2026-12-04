# Regresión Android · APK `e3404c4a` (`demian/sprint-4` @ `dfabc4d`)

**Fecha de documentación:** 2026-12-04  
**Repositorio:** `Aquabloom-mobile` (`demian/sprint-4`)  
**Commit compilado:** `dfabc4d`  
**Build EAS:** `e3404c4a`  
**SHA-256 del APK:** `831db03e2af7b14f087754b653b6732de7e1bdd952f90d250d96b6b9e79894f0`  
**Entorno de ejecución:** Emulador Android API 37 (ubicación GPS simulada; sin dispositivo físico)  
**Carpeta de evidencias locales:** [`./regresion-android-e3404c4a-2026-12-04/`](./regresion-android-e3404c4a-2026-12-04/)

> **Nota de alcance e integridad:** Este informe documenta únicamente los resultados observados en la corrida de regresión sobre el emulador Android API 37 para el APK `e3404c4a` (`dfabc4d`). Durante la redacción no se ejecutaron pruebas adicionales contra backend, emulador ni web, ni se modificaron archivos de otras tareas o estado de Git.

---

## 1. Resumen de resultados por flujo

| Flujo / Pantalla                                               | Estado observado                              | Evidencia visual                                                                                                                                                                                                             | Observaciones honestas                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inicio y salud de API**                                      | **Aprobado**                                  | [`01-inicio-salud.png`](./regresion-android-e3404c4a-2026-12-04/01-inicio-salud.png)                                                                                                                                         | `Panel general` muestra tarjeta `API disponible`, accesos rápidos y barra inferior de 4 pestañas (`Inicio`, `Catálogo`, `Mapa`, `Perfil`).                                                                                                                              |
| **Sesión restaurada**                                          | **Verificado parcialmente (solo restaurada)** | [`06-estimaciones-cientificas.png`](./regresion-android-e3404c4a-2026-12-04/06-estimaciones-cientificas.png), [`10-estimaciones-laguna-norte.png`](./regresion-android-e3404c4a-2026-12-04/10-estimaciones-laguna-norte.png) | La sesión ya estaba restaurada al iniciar la prueba, permitiendo consultas autenticadas a estimaciones sin redirección a `/login`. **No** se probó flujo de `login` nuevo ni `logout`.                                                                                  |
| **Catálogo de lagos**                                          | **Aprobado**                                  | [`02-catalogo.png`](./regresion-android-e3404c4a-2026-12-04/02-catalogo.png)                                                                                                                                                 | Listado cargado con `40 lagos`, controles de búsqueda/filtro y tarjetas visibles (`Demo APK - Laguna Norte`, `Demo APK - Laguna Sur`).                                                                                                                                  |
| **Detalle de lago (`Lago Panguipulli`)**                       | **Aprobado**                                  | [`03-detalle-lago.png`](./regresion-android-e3404c4a-2026-12-04/03-detalle-lago.png)                                                                                                                                         | Muestra región `Los Ríos`, `Estado: active`, descripción DGA/MOP, acciones (`Estimaciones científicas`, `Observaciones de terreno`) y estaciones reales (`10108003-K`, `10108002-1`).                                                                                   |
| **Mapa principal**                                             | **Aprobado**                                  | [`09-mapa-principal.png`](./regresion-android-e3404c4a-2026-12-04/09-mapa-principal.png)                                                                                                                                     | Selector de lagos (`Demo APK - Laguna Norte`), `2 estaciones con ubicación disponible` (`Estación DEMO-N-02 (demo)`), polígono y marcadores en MapLibre con ficha inferior abierta.                                                                                     |
| **Formulario de observación**                                  | **Aprobado (parcial)**                        | [`04-observaciones.png`](./regresion-android-e3404c4a-2026-12-04/04-observaciones.png)                                                                                                                                       | Abre en `Lago Panguipulli` con estado `En edición · Cambios sin guardar`, fecha `2026-12-04 06:48` y campo de nota. **No** se adjuntó foto ni se envió al servidor.                                                                                                     |
| **Marcador de ubicación simulada**                             | **Aprobado tras timeout previo**              | [`05-captura-ubicacion.png`](./regresion-android-e3404c4a-2026-12-04/05-captura-ubicacion.png)                                                                                                                               | Hubo un **timeout previo de GPS** antes de obtener lectura. Luego capturó `Latitud: -39.710000 · Longitud: -72.230000 · Precisión: 50.0 m` y dibujó el punto azul dentro del contorno de `Lago Panguipulli` en MapLibre.                                                |
| **Estimaciones reales autenticadas (vacío — Panguipulli)**     | **Aprobado**                                  | [`06-estimaciones-cientificas.png`](./regresion-android-e3404c4a-2026-12-04/06-estimaciones-cientificas.png)                                                                                                                 | Consulta autenticada real sobre `e8ed7889-d7f1-587a-84d0-ee1710418947` (`experimental`, `Puntos históricos del dataset`) renderiza estado vacío honesto: `No hay estimaciones disponibles para este lago.`                                                              |
| **Estimaciones reales autenticadas (no vacío — Laguna Norte)** | **Aprobado**                                  | [`10-estimaciones-laguna-norte.png`](./regresion-android-e3404c4a-2026-12-04/10-estimaciones-laguna-norte.png), [`11-detalle-estimacion.png`](./regresion-android-e3404c4a-2026-12-04/11-detalle-estimacion.png)             | Consulta autenticada real sobre `083fa46b-b996-5dbc-9a31-57cbabe64835` devuelve `DEMO-N-02` y `DEMO-N-01` (`15-11-2026, 2:00:00 p. m. UTC`, `11.8 ug/L`, `experimental`) y navega a `Detalle trazable de estimación` (`0a4bd6d3-425b-581f-9c3e-6217f9b26032`, `chl_a`). |
| **Demostración científica local**                              | **Aprobado (demo separada)**                  | [`07-trabajo-cientifico-demo.png`](./regresion-android-e3404c4a-2026-12-04/07-trabajo-cientifico-demo.png)                                                                                                                   | Claramente separada con aviso `DEMOSTRACIÓN LOCAL · Datos sintéticos. Sin consulta al servidor; no son resultados ambientales reales.` (`44444444-4444-4444-8444-444444444441`, `En ejecución`, `30%`).                                                                 |
| **Trabajos científicos reales (`executions`)**                 | **No probado (bloqueado en build)**           | [`08-trabajo-sin-organizacion.png`](./regresion-android-e3404c4a-2026-12-04/08-trabajo-sin-organizacion.png)                                                                                                                 | Sin contexto de organización configurado en el build `e3404c4a`, la app evita solicitudes remotas y muestra: `Consulta remota de trabajos científicos sin organización configurada · No se realizan solicitudes al servidor.`                                           |

---

## 2. Inspección de privacidad y limpieza de capturas

Todas las capturas incluidas en [`./regresion-android-e3404c4a-2026-12-04/`](./regresion-android-e3404c4a-2026-12-04/) fueron revisadas visualmente y en sus metadatos binarios PNG antes de copiarse desde el almacenamiento temporal de origen:

- **Dimensiones y estructura PNG:** `1080x2400` px; todas contienen únicamente chunks estándar (`IHDR`, `sBIT`, `sRGB`, `IDAT`, `IEND`), sin chunks de texto (`tEXt`/`iTXt`/`zTXt`) ni metadatos EXIF.
- **Ausencia de secretos y datos personales:** no muestran correos electrónicos, nombres de usuario, tokens JWT, claves privadas, notificaciones personales ni variables sensibles.
- **Coordenadas visibles:** corresponden únicamente al catálogo público de prueba (`Demo APK - Laguna Norte`, `-38.695, -72.59`) y a la ubicación GPS simulada en el emulador sobre `Lago Panguipulli` (`-39.710000, -72.230000`).

---

## 3. Evidencia visual seleccionada

### 3.1 Flujo general, catálogo, detalle y mapa

|                               Inicio (`API disponible`)                               |                             Catálogo (`40 lagos`)                             |                                Detalle (`Lago Panguipulli`)                                 |                                       Mapa (`Laguna Norte`)                                       |
| :-----------------------------------------------------------------------------------: | :---------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------: |
| ![Inicio y salud de API](./regresion-android-e3404c4a-2026-12-04/01-inicio-salud.png) | ![Catálogo de lagos](./regresion-android-e3404c4a-2026-12-04/02-catalogo.png) | ![Detalle de Lago Panguipulli](./regresion-android-e3404c4a-2026-12-04/03-detalle-lago.png) | ![Mapa principal con Laguna Norte](./regresion-android-e3404c4a-2026-12-04/09-mapa-principal.png) |

### 3.2 Observaciones de terreno y ubicación GPS simulada

|                                 Formulario de observación (`Lago Panguipulli`)                                 |                                      Marcador de ubicación simulada (`-39.710000, -72.230000`)                                      |
| :------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------: |
| ![Formulario de observación en Lago Panguipulli](./regresion-android-e3404c4a-2026-12-04/04-observaciones.png) | ![Marcador azul de ubicación simulada dentro de Lago Panguipulli](./regresion-android-e3404c4a-2026-12-04/05-captura-ubicacion.png) |

### 3.3 Estimaciones científicas reales autenticadas (vacío y no vacío)

|                                           Vacío real (`Lago Panguipulli`)                                           |                                          No vacío real (`Demo APK - Laguna Norte`)                                          |                                    Detalle trazable (`DEMO-N-02`, `chl_a`)                                     |
| :-----------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------: |
| ![Estimaciones vacías en Lago Panguipulli](./regresion-android-e3404c4a-2026-12-04/06-estimaciones-cientificas.png) | ![Estimaciones reales en Demo APK - Laguna Norte](./regresion-android-e3404c4a-2026-12-04/10-estimaciones-laguna-norte.png) | ![Detalle trazable de estimación DEMO-N-02](./regresion-android-e3404c4a-2026-12-04/11-detalle-estimacion.png) |

### 3.4 Trabajos científicos: demo local separada vs bloqueo real sin organización

|                                        Demostración local separada (`demo`)                                         |                                            Ruta real bloqueada sin organización en build                                             |
| :-----------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------: |
| ![Demostración local de trabajo científico](./regresion-android-e3404c4a-2026-12-04/07-trabajo-cientifico-demo.png) | ![Aviso de trabajo científico sin organización configurada](./regresion-android-e3404c4a-2026-12-04/08-trabajo-sin-organizacion.png) |

---

## 4. Limitaciones, incidencias y cobertura pendiente

1. **Trabajos científicos reales no probados:** la consulta remota a `GET /api/v1/executions/{job_id}` con `X-Organization-ID` no pudo ejercitarse en vivo porque el build `e3404c4a` carece de organización configurada; la pantalla de trabajo real muestra correctamente el bloqueo preventivo sin emitir peticiones al servidor.
2. **Timeout previo de GPS en emulador:** antes de obtener la lectura mostrada en [`05-captura-ubicacion.png`](./regresion-android-e3404c4a-2026-12-04/05-captura-ubicacion.png), se registró un timeout de GPS en el emulador; la captura exitosa posterior utilizó ubicación simulada (`50.0 m` de precisión).
3. **Sin prueba de `logout` ni flujo de `login` desde cero:** la corrida se apoyó en una sesión ya restaurada en el emulador; no cubre cierre de sesión, renovación manual tras expiración ni ingreso de credenciales en `/login`.
4. **Sin captura de fotografía ni envío de observación:** no se probó adjuntar una fotografía con la cámara ni guardar/sincronizar una observación completa hacia el servidor (`Sin envío al servidor · No validado`).
5. **Sin dispositivo físico:** toda la regresión se ejecutó exclusivamente en emulador Android API 37 (`1080x2400`), por lo que no cubre hardware GNSS/cámara real en teléfono físico ni iOS.
6. **Línea base del build:** el APK `e3404c4a` fue compilado desde `demian/sprint-4` en `dfabc4d` y no incorpora cambios locales posteriores no integrados en dicho commit.
