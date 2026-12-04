# Diagramas de AquaBloom Sur

Archivo de las láminas de arquitectura de **AquaBloom Sur** para revisión y presentación. Esta carpeta reúne los dos PDF y su índice. El detalle técnico se encuentra dentro de las cajas, los conectores y las leyendas de cada lámina.

## Archivos

| Lámina                                                               | Contenido                                                                                                            | Formato                 |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| [Componentes UML](./AquaBloom-Sur-Componentes-UML-Laminas.pdf)       | Vista general, cajas blancas de Core, Satellite y Scientific, procesamiento y trazabilidad.                          | 5 páginas A3 horizontal |
| [Arquitectura de software](./AquaBloom-Sur-Arquitectura-Laminas.pdf) | Conexiones entre clientes, servicios y proveedores. Topología de Compose, staging y Kubero con puertos y protocolos. | 2 páginas A3 horizontal |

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

## Revisión y alcance

- **Código de referencia.** Las láminas se contrastaron con `831e2cb` del repositorio Web/API y se archivaron en este repositorio móvil. [Código de AquaBloom Sur](https://github.com/AquaBloomSur2do/aquabloom-sur/tree/831e2cbfb6320eb0287b7ff4bb551d51fc91e206)
- **Configuración de despliegue.** Se usaron el Compose base, el override de staging y los workflows que construyen las imágenes públicas. [Compose base](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.yaml) · [Compose de staging](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/compose.staging.yaml)
- **Procesamiento.** `scientific:tasks` transporta resúmenes de mediciones al worker de staging. Las ejecuciones científicas usan `BackgroundTasks` de FastAPI. La adquisición satelital de Core usa trabajos persistidos en PostgreSQL. [Worker científico y alcance de Redis](https://github.com/AquaBloomSur2do/aquabloom-sur/blob/831e2cbfb6320eb0287b7ff4bb551d51fc91e206/docs/scientific-worker.md)
- **Comprobación pública del 3 de diciembre de 2026.** `GET /healthz` de la web respondió HTTP 200 y `GET /api/v1/version` de la API respondió HTTP 200 con `831e2cb`. La evidencia de despliegue de esta edición se limita a esas dos entradas públicas.

## Abrir o descargar

Los enlaces de la tabla abren cada PDF desde esta carpeta. Para guardar una copia, usar **Download raw file** en GitHub. La rama de archivo también se puede clonar por separado.

```sh
git clone --single-branch --branch docs/diagramas-aquabloom https://github.com/deimon005/Aquabloom-mobile.git aquabloom-diagramas
```

## Integridad de la edición

| Archivo                                     | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `AquaBloom-Sur-Componentes-UML-Laminas.pdf` | `c021432229adaf304bad1e4d867b47e7bd21d93386cf0a1c888d86559928fe2e` |
| `AquaBloom-Sur-Arquitectura-Laminas.pdf`    | `ba61850eef6d43ab92d43637b8b29eba555a3d75bb11f4abde1fea6e56cc5f4c` |

En PowerShell, ejecutar desde la raíz de `main` para comprobar las sumas.

```powershell
Get-FileHash -Algorithm SHA256 -Path docs/diagramas/*.pdf
```

## Conservación de la rama

La rama `docs/diagramas-aquabloom` es el archivo con historial propio del índice y los dos PDF. Para conservarla como referencia, preparar las revisiones futuras en una rama de documentación con la revisión de código consultada y las sumas actualizadas.
