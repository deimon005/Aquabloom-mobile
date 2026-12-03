# AQU-321 · Evidencia de integración Android

**Fecha de verificación** 3 de diciembre de 2026

**Resultado** El APK identificado en este registro cumple el criterio de aceptación de M3-09.

> El APK usa URLs HTTPS y claves públicas, sin credenciales de servidor.

[Criterio de aceptación en Linear](https://linear.app/aquabloom/issue/AQU-321/m3-09-configurar-el-perfil-android-de-integracion)

## Artefacto

| Dato                        | Valor                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Nombre                      | `AquaBloom-Mobile-Sprint4-preview-d824e21.apk`                                                                                              |
| Tamaño                      | 151.077.196 bytes                                                                                                                           |
| Proyecto EAS                | `deimon005/aquabloom-mobile`                                                                                                                |
| Plataforma y perfil         | Android `preview`                                                                                                                           |
| Versión y código de versión | `1.0.0` / `1`                                                                                                                               |
| Rama de origen              | `demian/sprint-4`                                                                                                                           |
| Commit del código compilado | [`d824e2143b6075ac35ec2ff58695e8f094ea35f1`](https://github.com/deimon005/Aquabloom-mobile/commit/d824e2143b6075ac35ec2ff58695e8f094ea35f1) |
| ID del build                | `d10341c9-cdef-4148-a7bb-048025b21aee`                                                                                                      |
| SHA-256                     | `BA344AAE3B87CE239E070101334A03E636AA777A3E3DCE465E9699FC74D7B3C3`                                                                          |

[Build de Expo y descarga del APK](https://expo.dev/accounts/deimon005/projects/aquabloom-mobile/builds/d10341c9-cdef-4148-a7bb-048025b21aee)

El binario se descargó a Descargas. Git conserva este registro y la huella del archivo. La disponibilidad de la descarga en línea depende de la retención de Expo.

## Archivo ajustado para compilar

El único archivo versionado que se editó para preparar el build fue `eas.json`, dentro de una copia temporal del commit indicado. El perfil base de ese commit carecía de un bloque `build.preview.env`. Se añadió este bloque a `build.preview` en la copia de compilación:

```json
{
  "env": {
    "EXPO_PUBLIC_API_URL": "https://api-aquabloom-sur.inf.uct.cl/api/v1",
    "EXPO_PUBLIC_SUPABASE_URL": " ",
    "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY": " ",
    "EXPO_PUBLIC_AQUABLOOM_QA": "0"
  }
}
```

EAS CLI validó valores de texto de un espacio para las variables de Supabase. El cliente recorta esos espacios y los interpreta como valores ausentes. El registro del build confirmó que las variables de su perfil tenían prioridad sobre los valores compartidos de `preview`. Después de inspeccionar el APK, se incorporó el mismo perfil al [eas.json de la rama](../../eas.json) para que el equipo pueda revisar el cambio y usarlo en futuras compilaciones.

La compilación se solicitó con EAS CLI 24.8.0 desde la copia temporal.

```powershell
npx eas-cli@24.8.0 build --platform android --profile preview --non-interactive --no-wait --json
```

## Comprobaciones realizadas

| Comprobación             | Evidencia observada                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identidad del APK        | Se recalculó el SHA-256 y coincidió con el archivo descargado de EAS.                                                                                                                                |
| Endpoint del cliente     | El bundle contiene `https://api-aquabloom-sur.inf.uct.cl/api/v1`.                                                                                                                                    |
| URLs heredadas           | No se detectaron la URL anterior de Render, una URL de Supabase ni una variante HTTP del Gateway.                                                                                                    |
| Claves del cliente       | No se detectó una clave pública de Supabase configurada. Este perfil usa el Gateway para la autenticación.                                                                                           |
| Credenciales de servidor | En el contenido revisado no se detectaron URL de PostgreSQL con contraseña, claves privadas PEM, asignaciones de tokens privados de Expo, claves privadas de Supabase ni JWT con rol `service_role`. |
| Instalación y conexión   | El responsable de la tarea instaló este APK y confirmó que la app se conectó a la API de AquaBloom Sur desplegada en Kubero.                                                                         |

La inspección estática extrajo `assets/index.android.bundle` del APK. Se revisaron 10.429 cadenas de la tabla de Hermes y 774 recursos de texto del paquete. La búsqueda inspeccionó patrones conocidos de credenciales y se cotejó con las variables públicas aplicadas por EAS. La instalación y conexión son una comprobación manual reportada por el responsable. Para este APK no se ejecutaron pruebas unitarias, E2E ni flujos de CI.

## Cómo repetir la inspección del artefacto

1. Descarga el APK del build enlazado y calcula `Get-FileHash -LiteralPath <ruta-del-apk> -Algorithm SHA256`. El hash debe coincidir con el de la tabla.
2. Extrae `assets/index.android.bundle` del APK. Ejecuta `hermesc -b -dump-bytecode <ruta-del-bundle>` con la herramienta del proyecto y consulta la tabla de cadenas.
3. Verifica la URL HTTPS exacta y revisa el bundle y los recursos de texto en busca de los indicadores de credenciales listados en la tabla. Registra los resultados sin copiar valores sensibles al informe.
