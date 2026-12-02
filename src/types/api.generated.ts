// Este archivo es generado. No editar manualmente.
// Fuente: ./contracts/openapi.json

export interface paths {
    "/lakes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Listar lagos
         * @description Recupera el catálogo de lagos con soporte para filtros combinados y paginación.
         */
        get: operations["listLakes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lakes/{lake_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Obtener detalle de lago */
        get: operations["getLakeDetail"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/lakes/{lake_id}/stations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Listar estaciones de un lago */
        get: operations["listLakeStations"];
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
        GeoJsonPoint: {
            /** @description Coordenadas en formato [longitud, latitud] */
            coordinates: number[] | [
                number,
                number
            ];
            /** @constant */
            type?: "Point";
        };
        Lake: {
            description?: string | null;
            /** Format: uuid */
            id: string;
            name: string;
            region: string;
            stations_count?: number;
            status: string;
        };
        LakeDetail: {
            /** Format: date-time */
            created_at: string;
            description?: string | null;
            geom: {
                [key: string]: unknown;
            };
            /** Format: uuid */
            id: string;
            name: string;
            region: string;
            stations_count?: number;
            status: string;
            /** Format: date-time */
            updated_at: string;
        };
        LakeListResponse: {
            items: components["schemas"]["Lake"][];
            page: number;
            page_size: number;
            total: number;
        };
        Station: {
            code: string;
            /** Format: date-time */
            created_at: string;
            description?: string | null;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            lake_id: string;
            name: string;
            point: components["schemas"]["GeoJsonPoint"];
            status: string;
            /** Format: date-time */
            updated_at: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listLakes: {
        parameters: {
            query?: {
                /** @description Límite máximo de ítems por página */
                limit?: number;
                /** @description Número de página actual */
                page?: number;
                /** @description Filtro exacto por región */
                region?: string | null;
                /** @description Filtro exacto por estado */
                status?: string | null;
                /** @description Filtro de búsqueda por nombre */
                text?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Página de lagos */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LakeListResponse"];
                };
            };
            /** @description No autenticado */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Permiso insuficiente */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Recurso no encontrado */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Conflicto */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Filtros inválidos */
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
    getLakeDetail: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lake_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Respuesta del catálogo */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LakeDetail"];
                };
            };
            /** @description No autenticado */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Permiso insuficiente */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Lago inexistente */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Conflicto */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Parámetros inválidos */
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
    listLakeStations: {
        parameters: {
            query?: {
                /** @description Filtrar por estado */
                status_filter?: string | null;
            };
            header?: never;
            path: {
                lake_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Respuesta del catálogo */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Station"][];
                };
            };
            /** @description No autenticado */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Permiso insuficiente */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Lago inexistente */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Conflicto */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Parámetros inválidos */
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
