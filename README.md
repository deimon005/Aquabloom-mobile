# Diagramas de AquaBloom Sur

Archivo de las láminas de **AquaBloom Sur** para revisión y presentación. La rama `docs/diagramas-aquabloom` reúne los diagramas de componentes UML, arquitectura de software y entidad–relación. El detalle técnico está dentro de las cajas, los conectores y las leyendas de cada lámina.

## Archivos

| Lámina                                                                       | Contenido                                                                                                            | Formato                 |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| [Componentes UML](diagramas/AquaBloom-Sur-Componentes-UML-Laminas.pdf)         | Vista general con puertos, cajas blancas de Core, Satellite y Scientific, procesamiento y trazabilidad.             | 5 páginas A3 horizontal  |
| [Arquitectura de software](diagramas/AquaBloom-Sur-Arquitectura-Laminas.pdf)   | Conexiones de red, puertos en los extremos y topología de Docker Compose, staging y Kubero.                         | 2 páginas A3 horizontal  |
| [Entidad–relación](diagramas/AquaBloom-Sur-Entidad-Relacion-Laminas.pdf)       | 39 tablas y 54 relaciones de PostgreSQL, con cajas conectadas, cardinalidades en ambos extremos y claves PK/FK/UQ.  | 13 páginas A3 horizontal |

## Componentes UML por página

1. **Vista general.** Puertos entre los clientes, el API Gateway, los proxies HTTP, los servicios y su infraestructura. La delegación Gateway–Core se ejecuta dentro de FastAPI.
2. **Core Service.** Identidad y acceso, catálogo, ingesta, observaciones, muestras, datasets, biblioteca, informes y adquisición. Se conservan los puertos de entrada públicos e internos y las interfaces requeridas por los adaptadores.
3. **Satellite Service.** Catálogo de escenas, consulta interna por UUID, observaciones espectrales, validación, autorización y resumen de mediciones. Muestra el cliente de datos y el publicador Redis.
4. **Scientific Service.** Ejecuciones, entrenamiento, evaluación, artefactos, inferencia, alcance de modelos, predicciones y trazabilidad. Identifica los DTO y las dependencias con Core, Satellite y el almacenamiento.
5. **Procesamiento y trazabilidad.** Resumen por Redis, registro de trabajos en Core, ejecución en segundo plano en el Scientific independiente, adquisición satelital y linaje de una estimación.

Las cajas blancas muestran los controladores, módulos y adaptadores dentro del límite de cada servicio. El puerto se dibuja como un cuadrado en el borde. El círculo identifica una interfaz provista y el semicírculo una interfaz requerida. La delegación hacia un controlador es una línea continua. La flecha discontinua expresa una dependencia del consumidor hacia el proveedor. [Caja blanca en Visual Paradigm](https://online.visual-paradigm.com/id/diagrams/tutorials/component-diagram-tutorial/) · [Componentes UML en Microsoft Visio](https://support.microsoft.com/es-es/visio/create-a-uml-component-diagram)

## Arquitectura de software por página

1. **Arquitectura de software.** Recorrido desde los clientes al Gateway y los servicios, contratos internos HTTP, PostgreSQL, Redis y Copernicus. Los cuadrados marcan ambos extremos de las comunicaciones de red.
2. **Despliegue y puertos.** Mapeos del host a los contenedores, red de Docker Compose, rutas HTTP internas, acceso a Redis en staging y entrada pública de Kubero. Incluye la cadena de publicación GitHub Actions → GHCR → Kubero.

El HTTPS público usa el puerto `443`. Compose publica la web con `3000 → 5173`, el Gateway con `5000 → 8000` y los servicios Core, Satellite y Scientific con `8001`, `8002` y `8003`, respectivamente. Redis escucha en `6379` dentro de la red de Compose. Kubero configura Nginx para la web en `8080` y Uvicorn para la API con `PORT`, cuyo valor por defecto es `8000`.

Core accede a **PostgreSQL** mediante `DATABASE_URL`. Los archivos de biblioteca se guardan como `bytea` en `library.files.content`. Core usa `STORAGE_ROOT` para archivos de ingesta y artefactos de ejecuciones. Satellite y Scientific independientes acceden a PostgreSQL gestionado mediante una Data API por HTTPS. El diagrama de arquitectura omite los bloques de autenticación externa y almacenamiento de objetos por solicitud de revisión. [Migración de Core a PostgreSQL](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/CONTEXTO_MIGRACION_POSTGRES.md)

La vista lógica indica qué llamadas se resuelven dentro del proceso del Gateway. La lámina de despliegue muestra instancias y puertos de Compose, el worker de staging y la entrada pública de Kubero. Cada vista usa una leyenda breve para sus propias conexiones. [Criterios de diagramación de Microsoft](https://learn.microsoft.com/azure/well-architected/architect-role/design-diagrams)

## Entidad–relación por página

1. **Vista general.** Índice navegable de las 39 tablas, agrupadas en seis láminas de dominio.
2. **Identidad y acceso.** Usuarios, perfiles, organizaciones, membresías, sesiones y MFA.
3. **Catálogo, ingesta y auditoría.** Lagos, estaciones, muestras, importaciones y auditoría.
4. **Versionado de datasets.** Datasets, versiones, candidatos, decisiones y manifiestos.
5. **Biblioteca y revisión.** Recursos, versiones, archivos, auditoría, revisiones y reportes.
6. **Escenas y adquisición satelital.** Escenas, observaciones espectrales, trabajos de adquisición y resultados.
7. **Trabajos, modelos e informes.** Trabajos científicos, artefactos, modelos, estimaciones e informes.
8. **Relaciones de identidad.** Incluye perfiles y MFA con PK compartida, y la asociación N:M entre usuarios y organizaciones mediante membresías.
9. **Relaciones de catálogo.** Enlaces de lago, estación, muestra, organización, importación y auditoría.
10. **Relaciones de datasets.** Enlaces de versiones, membresías, decisiones y manifiestos.
11. **Relaciones de biblioteca.** Incluye las claves compuestas de la versión seleccionada y publicada.
12. **Relaciones satelitales.** Enlaces de escenas, observaciones espectrales, adquisición y resultados.
13. **Relaciones científicas.** Enlaces de trabajos, artefactos, modelos, estimaciones e informes.

Cada entidad muestra sus PK, FK y una selección de atributos con su tipo. `UQ` identifica las restricciones únicas, incluidas las que sirven como destino de una FK compuesta. Las láminas 8–13 conectan cada FK con la clave referenciada mediante un identificador estable de esta edición (`R01` a `R54`). La pata de cuervo y las etiquetas `1`, `0..1` y `0..N` expresan mínimos y máximos en ambos extremos según la nulabilidad y la unicidad. Las tablas independientes están identificadas en sus fichas. El PDF se generó a partir del DDL versionado en `831e2cb`. [Esquema PostgreSQL de referencia](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/tests/schema_pg_real.sql) · [Notación de pata de cuervo en Microsoft Visio](https://support.microsoft.com/en-us/visio/create-a-diagram-with-crow-s-foot-database-notation)

## Revisión y alcance

- **Código de referencia.** Las láminas se contrastaron con `831e2cb` de `main` del repositorio Web/API de segundo año. [Código de AquaBloom Sur](https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206)
- **Configuración de despliegue.** Se usaron el Compose base, el override de staging y los workflows que construyen las imágenes públicas. [Compose base](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.yaml) · [Compose de staging](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.staging.yaml)
- **Procesamiento.** `scientific:tasks` transporta resúmenes al worker de staging. Core registra ejecuciones en `scientific.jobs`. El Scientific independiente ejecuta sus trabajos mediante `BackgroundTasks`. La adquisición satelital usa su propia cola PostgreSQL y un proceso separado. [Worker de resúmenes y alcance de Redis](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/docs/scientific-worker.md)
- **Comprobación pública del 4 de diciembre de 2026 a las 07:39 de Chile.** La web y la API pública devolvieron HTTP 200 y la API informó `831e2cb`. PostgreSQL figuró `ok`. La salud agregada figuró `degraded` y los proxies de Satellite y Scientific devolvieron HTTP 503. [Salud agregada de la API](https://api-aquabloom-sur.inf.uct.cl/api/v1/health/dependencies)

## Abrir o descargar

Los enlaces de la tabla abren cada PDF desde esta rama. Para guardar una copia, usar **Download raw file** en GitHub. También se puede obtener solo esta rama con Git.

```sh
git clone --single-branch --branch docs/diagramas-aquabloom https://github.com/deimon005/Aquabloom-mobile.git aquabloom-diagramas
```

## Integridad de la edición

| Archivo                                      | SHA-256                                                            |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `AquaBloom-Sur-Componentes-UML-Laminas.pdf`  | `070fcd7b51d218c851d718f5944d7db2e6771c99d13ce77a7eeb6684c7297dd0` |
| `AquaBloom-Sur-Arquitectura-Laminas.pdf`     | `d9bcca189d94e9cb25479ad764803c76fc6f536611e23ed7328a1b23c29d0713` |
| `AquaBloom-Sur-Entidad-Relacion-Laminas.pdf` | `2c3998c49ffc7e96c601e982424125b2ac7f1d6a3dc494cf4ca296367665dbfd` |

En PowerShell, ejecutar desde la raíz de la rama para comprobar las sumas de los PDF descargados.

```powershell
Get-FileHash -Algorithm SHA256 -Path diagramas/*.pdf
```

## Conservación de la rama

Esta rama conserva el índice y los tres PDF de esta edición. Publicar aquí las revisiones de los diagramas e indicar la revisión de código consultada y las sumas SHA-256 actualizadas.
