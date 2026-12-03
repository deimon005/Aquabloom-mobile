# Recuperación de interfaz · 2 de diciembre de 2026

## Alcance corregido

La PR recupera únicamente la presentación de AquaBloom sobre `main`. El diseño
verificado estaba en `integrate/kubero-api`; `main` conservaba las pantallas
anteriores. Se recuperan azul oscuro, turquesa, formas decorativas, iconos,
tarjetas, sombras y bordes redondeados en la estructura actual por funcionalidades.

La integración con la nueva API se conserva exactamente como en `main`:
configuración, Gateway, autenticación y MFA, contratos, consultas, caché,
persistencia, reglas de dominio, filtros y paginación. También se conserva el
archivo de bloqueo y todas las versiones de dependencias de `main`.

Durante la primera verificación se añadieron un filtro del catálogo y ajustes
de compilación que excedían este alcance. Se retiraron. La PR final no filtra,
reemplaza ni transforma los datos del servidor. El E2E verifica expresamente que
se muestran todos los registros de la respuesta simulada, incluidas sus filas
marcadas como demostración, y que la navegación y el acceso del Gateway funcionan.

## Seguridad y arquitectura

Los cambios del producto se limitan a componentes visuales, pantallas, estilos y
layouts. Se conserva el foco visible, el tamaño de texto del sistema, las
etiquetas accesibles y el estado de reintento. Los iconos decorativos no añaden
controles al lector de pantalla. Los avisos científicos conservan su contenido.
No se añaden servicios, permisos, credenciales ni operaciones privadas.

La [flecha de regreso de inicio de sesión](regreso-inicio-sesion.md) permite
salir al inicio si no existe una pantalla anterior. Solo cambia la cabecera y
no modifica la protección de Perfil ni el destino después de autenticar.

La configuración efectiva de la API sigue siendo la de `main`:
`https://api-aquabloom-sur.inf.uct.cl/api/v1`. La verificación de alcance compara
los archivos de aplicación, dominio, infraestructura, datos, configuración y
contratos contra esa rama, además de las dependencias y el flujo de CI existente.

El flujo nuevo `UI review` ejecuta las comprobaciones de interfaz; el flujo
`ci.yml` existente queda intacto. Las comprobaciones generales de compatibilidad
y los avisos de dependencias heredados se mantienen como mantenimiento del
proyecto y no se dan por corregidos por este trabajo visual.

## Repetir

En un checkout limpio, con Node 24.3.0 y pnpm 11.5.0:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm exec playwright install chromium
corepack pnpm run format:check
corepack pnpm run lint
corepack pnpm run typecheck
corepack pnpm exec jest --runInBand --testTimeout=15000
corepack pnpm run test:e2e
```

El puerto 8091 debe estar libre. No hacen falta cuentas personales ni claves.
Las pruebas usan servicios simulados e identifican sus datos como pruebas. La
inspección Android se registra por separado; no acredita sensores físicos ni
precisión ambiental. Los archivos de las comprobaciones ampliadas anteriores se
retiraron de esta entrega y permanecen archivados localmente como históricos.

La actualización Android debe conservar datos y usar una firma compatible.
No desinstalar ni borrar almacenamiento. La recuperación en código consiste en
revertir esta PR de presentación; no sustituir archivos de la integración con
la API. La aprobación y fusión corresponden a otra persona.
