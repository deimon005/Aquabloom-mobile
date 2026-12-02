import type {
  LakeFilters,
  NormalizedLakeFilters,
  StationFilters,
} from '../domain/types';

export const minLakeSearchLength = 3;

export class InvalidLakeFilterError extends Error {
  constructor() {
    super(
      `Ingresa al menos ${minLakeSearchLength} caracteres para buscar por nombre.`,
    );
    this.name = 'InvalidLakeFilterError';
  }
}

export const defaultLakeFilters = {
  page: 1,
  page_size: 20,
} satisfies NormalizedLakeFilters;

function normalizedText(value: string | undefined) {
  const normalized = value?.trim();
  return normalized || undefined;
}

function positiveInteger(value: number | undefined, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1, Math.trunc(value ?? fallback));
}

export function hasValidLakeSearch(search: string | undefined) {
  const normalized = normalizedText(search);
  return !normalized || normalized.length >= minLakeSearchLength;
}

export function normalizeLakeFilters(
  filters: LakeFilters = {},
): NormalizedLakeFilters {
  const status = normalizedText(filters.status);
  return {
    search: normalizedText(filters.search),
    region: normalizedText(filters.region),
    ...(status ? { status } : {}),
    page: positiveInteger(filters.page, defaultLakeFilters.page),
    page_size: Math.min(
      100,
      positiveInteger(filters.page_size, defaultLakeFilters.page_size),
    ),
  };
}

export function serializeLakeFilters(filters: NormalizedLakeFilters) {
  const params = new URLSearchParams();
  if (filters.search) params.set('text', filters.search);
  if (filters.region) params.set('region', filters.region);
  if (filters.status) params.set('status', filters.status);
  params.set('page', String(filters.page));
  params.set('limit', String(filters.page_size));
  return params.toString();
}

export function serializeStationFilters(filters: StationFilters = {}) {
  const params = new URLSearchParams();
  const status = normalizedText(filters.status);
  if (status) params.set('status_filter', status);
  return params.toString();
}
