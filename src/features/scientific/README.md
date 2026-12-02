# Consulta científica móvil

| Pieza anterior                                  | Ubicación actual                                                                                              | Responsabilidad                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `estimatesApi.ts` con HTTP, esquema y tipos     | [estimatesApi](data/estimatesApi.ts), [estimateDto](data/dto/estimateDto.ts) y [estimate](domain/estimate.ts) | GET, validación de respuesta y modelo de estimación             |
| `jobsApi.ts` con HTTP, esquema, tipos y estados | [jobsApi](data/jobsApi.ts), [jobDto](data/dto/jobDto.ts) y [job](domain/job.ts)                               | GET, validación de identidad y progreso y estados del trabajo   |
| `scientificSource.ts`, `useScientific.ts`       | [application](application)                                                                                    | Selección de fuente, consultas, caché y seguimiento de trabajos |
| Lista, ficha, trabajo y avisos                  | [presentation](presentation)                                                                                  | Unidades, procedencia, resultados vacíos y limitaciones         |

Las pantallas y el mapa validan los datos del gateway con los tipos generados. La consulta a `GET /api/v1/lakes/{lake_id}/estimates` está habilitada por defecto, salvo en Android QA o con `EXPO_PUBLIC_SCIENTIFIC_API_ENABLED=false`. La app solicita `include_satellite=true` cuando el usuario activa las estimaciones satelitales. Los trabajos científicos se consultan en la demostración local. [Tipos del contrato científico](../../types/scientific.proposal.generated.ts)

La aplicación mantiene separadas la consulta deshabilitada, el ejemplo sintético explícito y la consulta en vivo. El ejemplo se resuelve localmente. En modo en vivo, la caché de estimaciones se separa por API, cuenta, lago y alcance satelital y vuelve a validar la respuesta antes de mostrarla.

Las pruebas del módulo cubren esquemas, estados de trabajo, procedencia, permisos de consulta y estimaciones guardadas. Playwright simula una consulta autenticada al gateway y después comprueba el flujo de demostración. [Pruebas del módulo](__tests__) · [Prueba de Playwright](../../../e2e/scientific.spec.ts)
