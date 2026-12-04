import {
  fetchLakes,
  parseLakeList,
  type LakesRequester,
} from '../data/lakesApi';
import { InvalidLakeFilterError } from '../application/lakeFilters';
import type { LakeListResponse } from '../domain/types';
import { lakeId } from './fixtures';

const response: LakeListResponse = {
  items: [],
  page: 1,
  page_size: 20,
  total: 0,
};

describe('cliente del catálogo de lagos', () => {
  it('envía filtros normalizados y la señal de cancelación', async () => {
    const controller = new AbortController();
    const request = jest.fn(async () => response) as LakesRequester;

    await expect(
      fetchLakes(
        { search: '  Villarrica ', region: ' Araucanía ' },
        controller.signal,
        request,
      ),
    ).resolves.toEqual(response);

    expect(request).toHaveBeenCalledWith(
      '/lakes?text=Villarrica&region=Araucan%C3%ADa&page=1&limit=20',
      { signal: controller.signal },
    );
  });

  it('valida el contrato publicado del listado de Panguipulli incluyendo stations_count', async () => {
    const publishedPanguipulliList: LakeListResponse = {
      items: [
        {
          id: lakeId,
          name: 'Lago Panguipulli',
          region: 'Los Ríos',
          status: 'active',
          description: 'Fixture sintético de contrato publicado',
          stations_count: 2,
        },
      ],
      page: 1,
      page_size: 20,
      total: 1,
    };
    const request = jest.fn(async () => publishedPanguipulliList);

    await expect(
      fetchLakes({ search: 'Panguipulli' }, undefined, request),
    ).resolves.toEqual(publishedPanguipulliList);
    expect(request).toHaveBeenCalledWith(
      '/lakes?text=Panguipulli&page=1&limit=20',
      { signal: undefined },
    );
  });

  it('conserva stations_count del backend y acepta entradas heredadas sin ese campo', async () => {
    const livePayload = {
      items: [
        {
          id: lakeId,
          name: 'Demo APK - Laguna Centro',
          region: 'La Araucanía',
          status: 'active',
          description: null,
          stations_count: 2,
        },
      ],
      page: 1,
      page_size: 10,
      total: 41,
    };
    const legacyPayload = {
      items: [
        {
          id: lakeId,
          name: 'Lago Ranco',
          region: 'Los Ríos',
          status: 'active',
          description: 'Dato heredado en caché',
        },
      ],
      page: 1,
      page_size: 10,
      total: 41,
    };

    await expect(
      fetchLakes({}, undefined, async () => livePayload),
    ).resolves.toEqual(livePayload);
    expect(parseLakeList(legacyPayload)).toEqual(legacyPayload);
  });

  it('rechaza búsquedas menores a 3 caracteres antes de consultar HTTP', async () => {
    const request = jest.fn(async () => response);
    await expect(
      fetchLakes({ search: ' La ' }, undefined, request),
    ).rejects.toBeInstanceOf(InvalidLakeFilterError);
    expect(request).not.toHaveBeenCalled();
  });

  it('rechaza respuestas de listado incompatibles con el contrato', async () => {
    await expect(
      fetchLakes({}, undefined, async () => ({ items: null })),
    ).rejects.toThrow();
    await expect(
      fetchLakes({}, undefined, async () => ({
        items: [{ id: 'no-es-uuid', name: 'Lago Panguipulli' }],
        page: 1,
        page_size: 20,
        total: 1,
      })),
    ).rejects.toThrow();
  });

  it('falla de forma accionable cuando la API no está configurada', async () => {
    await expect(fetchLakes({}, undefined, null)).rejects.toThrow(
      'EXPO_PUBLIC_API_URL',
    );
  });
});
