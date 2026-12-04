import { ApiError, createHttpClient } from '../../../infrastructure/http/http';
import { fetchLakeEstimates } from '../data/estimatesApi';
import { parseLakeEstimates } from '../data/dto/estimateDto';

const lakeId = '11111111-1111-4111-8111-111111111111';
const estimate = {
  id: '22222222-2222-4222-8222-222222222222',
  lake_id: lakeId,
  point_id: 'P-01',
  latitude: -39.274,
  longitude: -72.104,
  value: 4.2,
  unit: 'mg/m³',
  variable: 'chlorophyll-a',
  observed_at: '2026-10-06T12:30:00+00:00',
  status: 'experimental',
  scene_id: 'scene-demo',
  model_id: 'model-demo',
  model_version: '1.0',
  dataset_id: 'dataset-demo',
  dataset_version: '1.0',
  warnings: ['Resultado experimental'],
  source: null,
  processing_version: 'proc-1.0',
};

it('maps the published response conservatively, strips unmapped fields, and supports include_satellite opt-in', async () => {
  const response = {
    items: [{ ...estimate, unmapped_extra: 'ignored' }],
    measurements: [{ raw_band: 0.42 }],
    model_status: 'experimental' as const,
    scope: 'historical_dataset_points' as const,
  };
  const request = jest.fn<Promise<unknown>, [string, RequestInit?]>(
    async () => response,
  );
  const controller = new AbortController();

  await expect(
    fetchLakeEstimates(lakeId, controller.signal, request),
  ).resolves.toEqual({
    items: [estimate],
    model_status: 'experimental',
    scope: 'historical_dataset_points',
  });
  expect(request).toHaveBeenCalledWith(`/lakes/${lakeId}/estimates`, {
    signal: controller.signal,
  });

  const satelliteResponse = {
    items: [{ ...estimate, source: 'satellite_acquisition' as const }],
    measurements: null,
    model_status: 'experimental' as const,
    scope: 'historical_and_satellite_points' as const,
  };
  request.mockResolvedValueOnce(satelliteResponse);

  await expect(
    fetchLakeEstimates(lakeId, controller.signal, request, {
      includeSatellite: true,
    }),
  ).resolves.toEqual({
    items: [{ ...estimate, source: 'satellite_acquisition' }],
    model_status: 'experimental',
    scope: 'historical_and_satellite_points',
  });
  expect(request).toHaveBeenLastCalledWith(
    `/lakes/${lakeId}/estimates?include_satellite=true`,
    { signal: controller.signal },
  );
});

it('accepts an empty estimate list as a valid Gateway response', async () => {
  const empty = {
    items: [],
    model_status: 'experimental' as const,
    scope: 'historical_dataset_points' as const,
  };
  await expect(
    fetchLakeEstimates(lakeId, undefined, async () => empty),
  ).resolves.toEqual(empty);
});

it('acepta un resultado sin coordenadas sin inventarlas', () => {
  const response = parseLakeEstimates(lakeId, {
    items: [{ ...estimate, latitude: null, longitude: null }],
    model_status: 'experimental',
    scope: 'historical_dataset_points',
  });
  expect(response.items[0].latitude).toBeNull();
  expect(response.items[0].longitude).toBeNull();
});

it('rechaza respuestas inválidas, vacías sin esquema, sin alcance/estado o de otro lago', () => {
  expect(() => parseLakeEstimates(lakeId, {})).toThrow();
  expect(() => parseLakeEstimates(lakeId, null)).toThrow();
  expect(() => parseLakeEstimates(lakeId, [])).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [{ ...estimate, unit: '' }],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    }),
  ).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [{ ...estimate, observed_at: '2026-10-06T12:30:00' }],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    }),
  ).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [estimate],
      model_status: 'validated',
      scope: 'historical_dataset_points',
    }),
  ).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [estimate],
      model_status: 'experimental',
      scope: 'unknown_scope',
    }),
  ).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [{ ...estimate, source: 'other_source' }],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    }),
  ).toThrow();
  expect(() =>
    parseLakeEstimates(lakeId, {
      items: [{ ...estimate, lake_id: '33333333-3333-4333-8333-333333333333' }],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    }),
  ).toThrow('otro lago');
});

it('rejects non-JSON Gateway payloads through createHttpClient', async () => {
  const client = createHttpClient(
    'https://api.example.test/api/v1',
    async () => 'token',
    async () =>
      ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      }) as unknown as Response,
  );
  await expect(
    fetchLakeEstimates(lakeId, undefined, client),
  ).rejects.toMatchObject({
    status: 200,
    message: 'La API devolvió una respuesta JSON inválida.',
  });
});

it.each([401, 403, 404, 422, 503])(
  'preserves HTTP %s rejections from the estimates endpoint',
  async (status) => {
    await expect(
      fetchLakeEstimates(lakeId, undefined, async () => {
        throw new ApiError(status, 'rechazo');
      }),
    ).rejects.toMatchObject({ status });

    const client = createHttpClient(
      'https://api.example.test/api/v1',
      async () => 'token',
      async () =>
        ({
          ok: false,
          status,
          json: async () => ({
            error: 'HTTP Error',
            message: 'SENSITIVE_BACKEND_TRACE',
            correlation_id: 'corr-1',
          }),
        }) as unknown as Response,
    );
    await expect(
      fetchLakeEstimates(lakeId, undefined, client),
    ).rejects.toMatchObject({ status });
  },
);

it('rechaza identificadores inválidos antes de solicitar datos', async () => {
  const request = jest.fn();
  await expect(
    fetchLakeEstimates('../other', undefined, request),
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
