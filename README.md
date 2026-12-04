# Diagramas de AquaBloom Sur

Archivo de las láminas de **AquaBloom Sur** para revisión y presentación. La rama `docs/diagramas-aquabloom` reúne los diagramas de componentes UML, arquitectura de software y entidad–relación. El detalle técnico está dentro de las cajas, los conectores y las leyendas de cada lámina.

## Archivos

| Lámina                                                                       | Contenido                                                                                                            | Formato                 |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| [Componentes UML](diagramas/AquaBloom-Sur-Componentes-UML-Laminas.pdf)         | Vista general con puertos, cajas blancas de Core, Satellite y Scientific, procesamiento y trazabilidad.             | 5 páginas A3 horizontal  |
| [Arquitectura de software](diagramas/AquaBloom-Sur-Arquitectura-Laminas.pdf)   | Conexiones de red, puertos en los extremos y topología de Docker Compose, staging y Kubero.                         | 2 páginas A3 horizontal  |
| [Entidad–relación](diagramas/AquaBloom-Sur-Entidad-Relacion-Laminas.pdf)       | 39 tablas y 54 relaciones físicas de PostgreSQL. Cada conector une una FK con su PK o UQ de destino.                 | 1 plano A1 y 6 láminas A3 |

## Burndown del repositorio

El informe cubre del 3 de noviembre al 4 de diciembre de 2026. Incluye una lámina del equipo y una por integrante, con el burndown combinado de commits y PR y el desglose diario de actividad en GitHub.

- [Burndown del sprint en PDF](burndown/AquaBloom-Mobile-Burndown-03nov-04dic-2026.pdf)
- [Datos diarios en CSV](burndown/Burndown-diario-GitHub.csv)

## Componentes UML por página

1. **Vista general.** Ensamblajes por puerto entre los clientes y el API Gateway, y entre el Gateway y los tres servicios. Los puertos de entrada delegan hacia sus controladores. La llamada a Core se ejecuta dentro del mismo proceso FastAPI. Las flechas discontinuas muestran dependencias entre servicios y con su infraestructura.
2. **Core Service.** Identidad y acceso, catálogo, ingesta, observaciones, muestras, datasets, biblioteca, informes y adquisición. Se conservan los puertos de entrada públicos e internos y las interfaces requeridas por los adaptadores.
3. **Satellite Service.** Catálogo de escenas, consulta interna por UUID, observaciones espectrales, validación, autorización y resumen de mediciones. Muestra el cliente de datos y el publicador Redis.
4. **Scientific Service.** Ejecuciones, entrenamiento, evaluación, artefactos, inferencia, alcance de modelos, predicciones y trazabilidad. Identifica los DTO y las dependencias con Core, Satellite y el almacenamiento.
5. **Procesamiento y trazabilidad.** Resumen por Redis, registro de trabajos en Core, ejecución en segundo plano en el Scientific independiente, adquisición satelital y linaje de una estimación.

Las cajas blancas muestran los controladores, módulos y adaptadores dentro del límite de cada servicio. El puerto se dibuja como un cuadrado en el borde. El círculo identifica una interfaz provista y el semicírculo una interfaz requerida. El ensamblaje une el semicírculo requerido con el círculo provisto. La delegación hacia un controlador es una línea continua. La flecha discontinua expresa una dependencia del consumidor hacia el proveedor. [Tutorial de componentes de Visual Paradigm](https://online.visual-paradigm.com/diagrams/tutorials/component-diagram-tutorial/) · [Conectores de delegación en Visual Paradigm](https://knowhow.visual-paradigm.com/diagramming/delegation-connector/) · [Componentes UML en Microsoft Visio](https://support.microsoft.com/es-es/visio/create-a-uml-component-diagram)

## Arquitectura de software por página

1. **Arquitectura de software.** Recorrido desde los clientes al Gateway y los servicios, contratos internos HTTP, PostgreSQL, Redis y Copernicus. Los cuadrados marcan ambos extremos de las comunicaciones de red. El Gateway muestra conexiones separadas para Satellite y Scientific.
2. **Despliegue y puertos.** Mapeos del host a los contenedores, red de Docker Compose, rutas HTTP internas, acceso a Redis en staging y entrada pública de Kubero. La publicación y descarga de imágenes se representan como conexiones HTTPS hacia GHCR.

El HTTPS público usa el puerto `443`. Compose publica la web con `3000 → 5173`, el Gateway con `5000 → 8000` y los servicios Core, Satellite y Scientific con `8001`, `8002` y `8003`, respectivamente. Redis escucha en `6379` dentro de la red de Compose. Kubero configura Nginx para la web en `8080` y Uvicorn para la API con `PORT`, cuyo valor por defecto es `8000`.

Core accede a **PostgreSQL** mediante `DATABASE_URL`. Los archivos de biblioteca se guardan como `bytea` en `library.files.content`. Core usa `STORAGE_ROOT` para archivos de ingesta y artefactos de ejecuciones. Satellite y Scientific independientes acceden a PostgreSQL gestionado mediante una Data API por HTTPS. El diagrama de arquitectura omite los bloques de autenticación externa y almacenamiento de objetos por solicitud de revisión. [Migración de Core a PostgreSQL](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/CONTEXTO_MIGRACION_POSTGRES.md)

La vista lógica indica qué llamadas se resuelven dentro del proceso del Gateway. La lámina de despliegue muestra instancias y puertos de Compose, el worker de staging y la entrada pública de Kubero. Cada vista usa una leyenda breve para sus propias conexiones. [Criterios de diagramación de Microsoft](https://learn.microsoft.com/azure/well-architected/architect-role/design-diagrams)

## Entidad–relación por página

1. **Vista general.** Plano vectorial A1 horizontal con seis áreas, una caja por cada una de las 39 tablas y los 54 conectores FK del esquema. Las líneas ortogonales anclan las claves fila a fila. Los cruces con interrupción permiten seguir cada relación y el encabezado de cada área enlaza a su lámina de detalle.
2. **Identidad y acceso.** Usuarios, perfiles, organizaciones, sesiones, MFA y la relación N:M de usuarios y organizaciones mediante membresías.
3. **Catálogo, ingesta y auditoría.** Lagos, estaciones, muestras, importaciones y auditoría.
4. **Versionado de datasets.** Datasets, versiones, candidatos, decisiones y manifiestos.
5. **Biblioteca y revisión.** Recursos, versiones, archivos, auditoría, revisiones y reportes.
6. **Escenas y adquisición satelital.** Escenas, observaciones espectrales, trabajos de adquisición y resultados.
7. **Trabajos, modelos e informes.** Trabajos científicos, artefactos, modelos, estimaciones e informes.

Cada conector sale de la fila FK y llega a la fila PK o UQ que referencia. Una clave compuesta se muestra en una sola fila con todas sus columnas. Los símbolos de pata de cuervo, barra y círculo detallan el mínimo y el máximo en ambos extremos según la nulabilidad y la unicidad. Las láminas A3 incluyen las tablas del dominio y las tablas externas que reciben sus FK, con una caja por tabla en cada lámina. Las tablas independientes se ubican al pie del dominio. [DDL de PostgreSQL en `831e2cb`](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/tests/schema_pg_real.sql) · [Diagrama entidad–relación físico en Visual Paradigm](https://www.visual-paradigm.com/guide/data-modeling/what-is-entity-relationship-diagram/) · [Notación de pata de cuervo en Microsoft Visio](https://support.microsoft.com/en-us/visio/create-a-diagram-with-crow-s-foot-database-notation)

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
| `AquaBloom-Sur-Componentes-UML-Laminas.pdf`  | `b51309c3dc6d6903a194ad8f45e0161ccd92e687720ee28b758db313a9a8bd3d` |
| `AquaBloom-Sur-Arquitectura-Laminas.pdf`     | `ba31b211153acbc1134691dd2280400cddaee32de38bb9b824a8eb4d4485e9da` |
| `AquaBloom-Sur-Entidad-Relacion-Laminas.pdf` | `8c1bf5c37093800b8fd42d22d223170a9f07459cad9c378b87a5651ba835af4a` |

En PowerShell, ejecutar desde la raíz de la rama para comprobar las sumas de los PDF descargados.

```powershell
Get-FileHash -Algorithm SHA256 -Path diagramas/*.pdf
```

## Conservación de la rama

Esta rama conserva el índice, las láminas de `diagramas/` y el análisis del sprint en `burndown/`. Publicar aquí las revisiones de los diagramas e indicar la revisión de código consultada y las sumas SHA-256 actualizadas.
