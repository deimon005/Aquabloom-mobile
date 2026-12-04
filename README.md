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
5. **Procesamiento y trazabilidad.** Recorridos del resumen por Redis, del trabajo científico en segundo plano, de la adquisición satelital por Core y del linaje de una estimación.

El cuadrado indica un puerto de un componente. El círculo identifica una interfaz provista y el símbolo abierto una interfaz requerida. La flecha continua indica una ruta o delegación. La flecha discontinua apunta desde el consumidor hacia el proveedor.

## Arquitectura de software por página

1. **Arquitectura de software.** Recorrido desde el cliente hasta el Gateway y los servicios de dominio. Identifica el proxy por prefijo, la persistencia de Core, los clientes de Supabase, Redis, los procesos de trabajo y Copernicus.
2. **Despliegue y puertos.** Mapeos del host a los contenedores, red de Compose, rutas HTTP internas, worker de staging y entrada pública HTTPS de Kubero. Incluye la cadena de publicación GitHub Actions → GHCR → Kubero.

El HTTPS público usa el puerto `443`. Compose publica la web con `3000 → 5173`, el Gateway con `5000 → 8000` y los servicios Core, Satellite y Scientific con `8001`, `8002` y `8003`, respectivamente. Redis escucha en `6379` dentro de la red de Compose. Kubero configura Nginx para la web en `8080` y Uvicorn para la API con `PORT`, cuyo valor por defecto es `8000`.

Las láminas identifican **PostgreSQL** como motor de persistencia. Core usa SQL directo a través de `DATABASE_URL` y guarda archivos en el volumen `STORAGE_ROOT`. En la revisión de código indicada, Satellite y Scientific independientes acceden a su PostgreSQL gestionado mediante Supabase Data API. Supabase Storage corresponde a los artefactos de modelos y Supabase Auth a la consulta condicional de claves JWKS en los servicios independientes. [Migración de Core a PostgreSQL](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/CONTEXTO_MIGRACION_POSTGRES.md)

## Entidad–relación por página

1. **Vista general.** Índice navegable de las 39 tablas, agrupadas en seis láminas de dominio.
2. **Identidad y acceso.** Usuarios, perfiles, organizaciones, membresías, sesiones y MFA.
3. **Catálogo, ingesta y auditoría.** Lagos, estaciones, muestras, importaciones y auditoría.
4. **Versionado de datasets.** Datasets, versiones, candidatos, decisiones y manifiestos.
5. **Biblioteca y revisión.** Recursos, versiones, archivos, auditoría, revisiones y reportes.
6. **Escenas y adquisición satelital.** Escenas, observaciones espectrales, trabajos de adquisición y resultados.
7. **Trabajos, modelos e informes.** Trabajos científicos, artefactos, modelos, estimaciones e informes.

Cada entidad muestra las claves y una selección de atributos con su tipo. Cada relación usa una FK declarada en el esquema y expresa su cardinalidad a partir de la nulabilidad y las restricciones de unicidad. El PDF se generó a partir del DDL versionado en `831e2cb`. [Esquema PostgreSQL de referencia](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/apps/api/tests/schema_pg_real.sql)

## Revisión y alcance

- **Código de referencia.** Las láminas se contrastaron con `831e2cb` del repositorio Web/API. La rama actual las conserva junto al trabajo móvil. [Código de AquaBloom Sur](https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206)
- **Configuración de despliegue.** Se usaron el Compose base, el override de staging y los workflows que construyen las imágenes públicas. [Compose base](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.yaml) · [Compose de staging](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.staging.yaml)
- **Procesamiento.** `scientific:tasks` transporta resúmenes de mediciones al worker de staging. Las ejecuciones científicas usan `BackgroundTasks` de FastAPI. La adquisición satelital de Core usa trabajos persistidos en PostgreSQL. [Worker científico y alcance de Redis](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/docs/scientific-worker.md)
- **Comprobación pública del 3 de diciembre de 2026.** `GET /healthz` de la web respondió HTTP 200 y `GET /api/v1/version` de la API respondió HTTP 200 con `831e2cb`. La evidencia de despliegue de esta edición se limita a esas dos entradas públicas.

## Abrir o descargar

Los enlaces de la tabla abren cada PDF desde esta rama. Para guardar una copia, usar **Download raw file** en GitHub. También se puede obtener solo esta rama con Git.

```sh
git clone --single-branch --branch docs/diagramas-aquabloom https://github.com/deimon005/Aquabloom-mobile.git aquabloom-diagramas
```

## Integridad de la edición

| Archivo                                      | SHA-256                                                            |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `AquaBloom-Sur-Componentes-UML-Laminas.pdf`  | `c021432229adaf304bad1e4d867b47e7bd21d93386cf0a1c888d86559928fe2e` |
| `AquaBloom-Sur-Arquitectura-Laminas.pdf`     | `ba61850eef6d43ab92d43637b8b29eba555a3d75bb11f4abde1fea6e56cc5f4c` |
| `AquaBloom-Sur-Entidad-Relacion-Laminas.pdf` | `a00da71205a361c3318daeaa87a9e72205271b0d4cddababbd9695fa66b3e6ea` |

En PowerShell, ejecutar desde la raíz de la rama para comprobar las sumas de los PDF descargados.

```powershell
Get-FileHash -Algorithm SHA256 -Path diagramas/*.pdf
```

## Conservación de la rama

Esta rama conserva el índice y los tres PDF de esta edición. Publicar aquí las revisiones de los diagramas e indicar la revisión de código consultada y las sumas SHA-256 actualizadas.
