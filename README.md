# Diagramas de AquaBloom Sur

Archivo de las láminas de **AquaBloom Sur** para revisión y presentación. La rama `docs/diagramas-aquabloom` reúne los diagramas de componentes UML, arquitectura de software y entidad–relación. El detalle técnico está dentro de las cajas, los conectores y las leyendas de cada lámina.

## Archivos

| Lámina                                                                       | Contenido                                                                                                            | Formato                 |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| [Componentes UML](diagramas/AquaBloom-Sur-Componentes-UML-Laminas.pdf)       | Vista general, cajas blancas de Core, Satellite y Scientific, procesamiento y trazabilidad.                          | 5 páginas A3 horizontal |
| [Arquitectura de software](diagramas/AquaBloom-Sur-Arquitectura-Laminas.pdf) | Conexiones entre clientes, servicios y proveedores. Topología de Compose, staging y Kubero con puertos y protocolos. | 2 páginas A3 horizontal |
| [Entidad–relación](diagramas/AquaBloom-Sur-Entidad-Relacion-Laminas.pdf)     | Modelo físico de PostgreSQL 17.12, con 39 tablas, 54 claves foráneas, cardinalidades y relaciones entre esquemas.    | 7 páginas A3 horizontal |

## Componentes UML por página

1. **Vista general.** Aplicaciones web y móvil, API Gateway, límites de los tres microservicios, dependencias internas de Scientific e infraestructura de apoyo.
2. **Core Service.** Identidad y acceso, catálogo, ingesta, observaciones, muestras, gobierno de datasets, biblioteca, informes y adquisición. Incluye los contratos públicos e internos y los adaptadores de SQL, archivos y Copernicus.
3. **Satellite Service.** Catálogo de escenas, consulta interna por UUID, observaciones espectrales, validación, autorización y resumen de mediciones. Muestra el cliente de datos y el publicador Redis.
4. **Scientific Service.** Ejecuciones, entrenamiento, evaluación, artefactos, inferencia, alcance de modelos, predicciones y trazabilidad. Identifica los DTO y las dependencias con Core, Satellite y el almacenamiento.
5. **Procesamiento y trazabilidad.** Resumen por Redis, registro de trabajos en Core, ejecución en segundo plano en el Scientific independiente, adquisición satelital y linaje de una estimación.

Las cajas blancas muestran los controladores, módulos y adaptadores dentro del límite de cada servicio. El puerto se dibuja como un cuadrado en el borde. El círculo identifica una interfaz provista y el semicírculo una interfaz requerida. La delegación hacia un controlador es una línea continua. La flecha discontinua expresa una dependencia del consumidor hacia el proveedor. [Caja blanca en Visual Paradigm](https://online.visual-paradigm.com/id/diagrams/tutorials/component-diagram-tutorial/) · [Componentes UML en Microsoft Visio](https://support.microsoft.com/es-es/visio/create-a-uml-component-diagram)

## Arquitectura de software por página

1. **Arquitectura de software.** Recorrido desde el cliente hasta el Gateway y los servicios de dominio. Identifica el proxy por prefijo, la persistencia de Core, los clientes de Supabase, Redis, los procesos de trabajo y Copernicus.
2. **Despliegue y puertos.** Mapeos del host a los contenedores, red de Compose, rutas HTTP internas, worker de staging y entrada pública HTTPS de Kubero. Incluye la cadena de publicación GitHub Actions → GHCR → Kubero.

El HTTPS público usa el puerto `443`. Compose publica la web con `3000 → 5173`, el Gateway con `5000 → 8000` y los servicios Core, Satellite y Scientific con `8001`, `8002` y `8003`, respectivamente. Redis escucha en `6379` dentro de la red de Compose. Kubero configura Nginx para la web en `8080` y Uvicorn para la API con `PORT`, cuyo valor por defecto es `8000`.

Core accede a **PostgreSQL** mediante `DATABASE_URL`. Los archivos de biblioteca se guardan como `bytea` en `library.files.content`. Core usa `STORAGE_ROOT` para archivos de ingesta y artefactos de ejecuciones. Satellite y Scientific independientes usan acceso a PostgreSQL mediante Supabase Data API. Supabase Storage corresponde a los artefactos de modelos de Scientific y Supabase Auth a la consulta condicional de claves JWKS en los servicios independientes. [Migración de Core a PostgreSQL](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/CONTEXTO_MIGRACION_POSTGRES.md)

La vista lógica indica qué llamadas se resuelven dentro del proceso del Gateway. La lámina de despliegue muestra instancias y puertos de Compose, el worker de staging y la entrada pública de Kubero. Cada vista usa una leyenda breve para sus propias conexiones. [Criterios de diagramación de Microsoft](https://learn.microsoft.com/azure/well-architected/architect-role/design-diagrams)

## Entidad–relación por página

1. **Vista general.** Índice navegable de las 39 tablas, agrupadas en seis láminas de dominio.
2. **Identidad y acceso.** Usuarios, perfiles, organizaciones, membresías, sesiones y MFA.
3. **Catálogo, ingesta y auditoría.** Lagos, estaciones, muestras, importaciones y auditoría.
4. **Versionado de datasets.** Datasets, versiones, candidatos, decisiones y manifiestos.
5. **Biblioteca y revisión.** Recursos, versiones, archivos, auditoría, revisiones y reportes.
6. **Escenas y adquisición satelital.** Escenas, observaciones espectrales, trabajos de adquisición y resultados.
7. **Trabajos, modelos e informes.** Trabajos científicos, artefactos, modelos, estimaciones e informes.

Cada entidad muestra las claves y una selección de atributos con su tipo. La pata de cuervo y las etiquetas numéricas indican la cardinalidad de cada FK a partir de la nulabilidad y las restricciones de unicidad. El PDF se generó a partir del DDL versionado en `831e2cb`. [Esquema PostgreSQL de referencia](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/tests/schema_pg_real.sql)

## Revisión y alcance

- **Código de referencia.** Las láminas se contrastaron con `831e2cb` del repositorio Web/API. La rama actual las conserva junto al trabajo móvil. [Código de AquaBloom Sur](https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206)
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
| `AquaBloom-Sur-Componentes-UML-Laminas.pdf`  | `076fad6d24d8b3e02378a939b6baa4aa4f8e10eda22d557b7813e806588cf52c` |
| `AquaBloom-Sur-Arquitectura-Laminas.pdf`     | `84140f57ec5249f21d1958b4fa6fdcc90f82b0738854a40347e482d109b19555` |
| `AquaBloom-Sur-Entidad-Relacion-Laminas.pdf` | `ec31edda7775f80f8e681b7e4aa141e7600e9f29bb8f96c60bba8e02bf061c00` |

En PowerShell, ejecutar desde la raíz de la rama para comprobar las sumas de los PDF descargados.

```powershell
Get-FileHash -Algorithm SHA256 -Path diagramas/*.pdf
```

## Conservación de la rama

Esta rama conserva el índice y los tres PDF de esta edición. Publicar aquí las revisiones de los diagramas e indicar la revisión de código consultada y las sumas SHA-256 actualizadas.
