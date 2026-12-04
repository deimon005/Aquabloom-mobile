import type { MultiPolygon, Polygon, Position } from 'geojson';
import {
  lakeDetailSchema,
  lakeListSchema,
} from '../lakes/data/dto/catalogSchemas';
import type { Lake, LakeDetail, LakeListResponse } from '../lakes/domain/types';
import {
  LAKE_MAP_CAMERA_DURATION_MS,
  LAKE_MAP_CAMERA_PADDING,
  lakeCameraBounds,
  lakeFeature,
  type LakeFeature,
} from './domain/geometry';

export const PANGUIPULLI_NAME_PATTERN = /panguipulli/i;

export type PublishedCatalogVerification = {
  list: LakeListResponse;
  summary: Lake;
  detail: LakeDetail;
};

export type MapLibrePolygonVerification = {
  feature: LakeFeature;
  geometryType: Polygon['type'] | MultiPolygon['type'];
  ringCount: number;
  vertexCount: number;
  bounds: [number, number, number, number];
  cameraPadding: typeof LAKE_MAP_CAMERA_PADDING;
  cameraDurationMs: number;
};

export type PublishedCatalogAndPolygonVerification =
  PublishedCatalogVerification & MapLibrePolygonVerification;

function coordinatesEqual(left: unknown, right: unknown): boolean {
  if (typeof left === 'number' && typeof right === 'number') {
    return Object.is(left, right);
  }
  if (!Array.isArray(left) || !Array.isArray(right)) return false;
  if (left.length !== right.length) return false;
  return left.every((item, index) => coordinatesEqual(item, right[index]));
}

function polygonRings(feature: LakeFeature): Position[][] {
  return feature.geometry.type === 'Polygon'
    ? feature.geometry.coordinates
    : feature.geometry.coordinates.flat();
}

export function selectUniqueLakeFromCatalog(
  listPayload: unknown,
  namePattern: RegExp = PANGUIPULLI_NAME_PATTERN,
): { list: LakeListResponse; summary: Lake } {
  const list = lakeListSchema.parse(listPayload);
  const matches = list.items.filter((lake) => namePattern.test(lake.name));
  if (matches.length === 0) {
    throw new Error(
      'No se encontró el lago esperado en el listado del catálogo.',
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `Se encontraron ${matches.length} coincidencias ambiguas en el listado del catálogo.`,
    );
  }
  return { list, summary: matches[0] };
}

export function verifyPublishedCatalogForLake(
  listPayload: unknown,
  detailPayload: unknown,
  namePattern: RegExp = PANGUIPULLI_NAME_PATTERN,
): PublishedCatalogVerification {
  const { list, summary } = selectUniqueLakeFromCatalog(
    listPayload,
    namePattern,
  );
  const detail = lakeDetailSchema.parse(detailPayload);
  if (detail.id.toLowerCase() !== summary.id.toLowerCase()) {
    throw new Error('La respuesta corresponde a otro lago.');
  }
  if (!namePattern.test(detail.name)) {
    throw new Error(
      'El detalle devuelto por el catálogo no coincide con el lago esperado.',
    );
  }
  if (!detail.region.trim()) {
    throw new Error('El detalle del lago no incluye una región válida.');
  }
  return { list, summary, detail };
}

export function verifyLakePolygonForMapLibre(
  detail: LakeDetail,
): MapLibrePolygonVerification {
  const feature = lakeFeature(detail);
  if (!feature) {
    throw new Error(
      'La geometría del lago no es un GeoJSON Polygon/MultiPolygon válido para MapLibre.',
    );
  }
  if (
    feature.id !== detail.id ||
    feature.properties.id !== detail.id ||
    feature.properties.name !== detail.name
  ) {
    throw new Error(
      'El GeoJSON generado para MapLibre no conserva la identidad del lago.',
    );
  }
  if (
    detail.geom.type !== feature.geometry.type ||
    !coordinatesEqual(feature.geometry.coordinates, detail.geom.coordinates)
  ) {
    throw new Error(
      'Las coordenadas convertidas para MapLibre no coinciden con las de la API.',
    );
  }

  const bounds = lakeCameraBounds(feature);
  if (!bounds || !bounds.every((value) => Number.isFinite(value))) {
    throw new Error(
      'No se pudieron calcular límites geográficos finitos para encuadrar el lago.',
    );
  }
  const [west, south, east, north] = bounds;
  if (west > east || south > north) {
    throw new Error('Los límites calculados para MapLibre están invertidos.');
  }

  const rings = polygonRings(feature);
  let vertexCount = 0;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) {
    for (const [lng, lat] of ring) {
      vertexCount += 1;
      if (lng < west || lng > east || lat < south || lat > north) {
        throw new Error(
          'Los límites de cámara de MapLibre no contienen todos los vértices del polígono.',
        );
      }
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }
  if (
    minLng !== west ||
    maxLng !== east ||
    minLat !== south ||
    maxLat !== north
  ) {
    throw new Error(
      'Los límites de cámara de MapLibre no coinciden con la envolvente exacta del polígono.',
    );
  }

  return {
    feature,
    geometryType: feature.geometry.type,
    ringCount: rings.length,
    vertexCount,
    bounds,
    cameraPadding: LAKE_MAP_CAMERA_PADDING,
    cameraDurationMs: LAKE_MAP_CAMERA_DURATION_MS,
  };
}

export function verifyPublishedCatalogAndPolygon(
  listPayload: unknown,
  detailPayload: unknown,
  namePattern: RegExp = PANGUIPULLI_NAME_PATTERN,
): PublishedCatalogAndPolygonVerification {
  const catalog = verifyPublishedCatalogForLake(
    listPayload,
    detailPayload,
    namePattern,
  );
  const polygon = verifyLakePolygonForMapLibre(catalog.detail);
  return { ...catalog, ...polygon };
}
