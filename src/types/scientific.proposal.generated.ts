// Este archivo es generado. No editar manualmente.
// Fuente: ./contracts/scientific.proposal.openapi.json

export interface paths {
  '/executions/{job_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['getScientificJob'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/lakes/{lake_id}/estimates': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations['listLakeEstimates'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    EstimateListResponse: {
      items: components['schemas']['EstimatePoint'][];
      measurements?:
        | {
            [key: string]: unknown;
          }[]
        | null;
      /** @enum {string} */
      model_status: 'experimental';
      /** @enum {string} */
      scope: 'historical_dataset_points' | 'historical_and_satellite_points';
    };
    EstimatePoint: {
      dataset_id?: string | null;
      dataset_version?: string | null;
      /** Format: uuid */
      id: string;
      /** Format: uuid */
      lake_id: string;
      latitude?: number | null;
      longitude?: number | null;
      model_id?: string | null;
      model_version?: string | null;
      /** Format: date-time */
      observed_at: string;
      point_id: string;
      processing_version?: string | null;
      scene_id?: string | null;
      /** @enum {string|null} */
      source?: 'satellite_acquisition' | null;
      status: string;
      unit: string;
      value: number;
      variable: string;
      warnings: string[];
    };
    JobStatus: {
      /** Format: date-time */
      completed_at?: string | null;
      config: {
        [key: string]: unknown;
      };
      /** Format: date-time */
      created_at: string;
      /** Format: uuid */
      dataset_version_id?: string | null;
      error_message?: string | null;
      /** Format: uuid */
      job_id: string;
      job_type: components['schemas']['ScientificJobType'];
      /** Format: uuid */
      model_version_id?: string | null;
      /** Format: uuid */
      requested_by?: string | null;
      result?: {
        [key: string]: unknown;
      } | null;
      /** Format: uuid */
      scene_id?: string | null;
      /** Format: date-time */
      started_at?: string | null;
      status: components['schemas']['ScientificJobStatusEnum'];
      traceability_evidence?: {
        [key: string]: unknown;
      } | null;
      /** Format: date-time */
      updated_at?: string | null;
    };
    /** @enum {string} */
    ScientificJobStatusEnum:
      'pending' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
    /** @enum {string} */
    ScientificJobType: 'training' | 'modeling' | 'estimation';
  };
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  getScientificJob: {
    parameters: {
      query?: never;
      header: {
        'X-Organization-ID': string;
      };
      path: {
        job_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Estado y resultado de un trabajo científico */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['JobStatus'];
        };
      };
      /** @description Usuario no autenticado o token inválido */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Sin membresía activa en la organización solicitada */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Trabajo no encontrado en la organización indicada */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Error de validación */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Servicio de base de datos no disponible */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  listLakeEstimates: {
    parameters: {
      query?: {
        include_satellite?: boolean;
      };
      header?: never;
      path: {
        lake_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Resultados por punto del lago */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['EstimateListResponse'];
        };
      };
      /** @description Sesión no válida */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Sin permiso de consulta */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Lago inexistente o inactivo */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Error de validación */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Servicio no disponible */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
}
