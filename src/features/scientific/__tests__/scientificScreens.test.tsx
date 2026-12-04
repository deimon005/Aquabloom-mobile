import { render, screen, fireEvent } from '@testing-library/react-native';
import { router, useIsFocused } from 'expo-router';
import { EstimatesScreen } from '../presentation/EstimatesScreen';
import { EstimateScreen } from '../presentation/EstimateScreen';
import { ScientificJobScreen } from '../presentation/ScientificJobScreen';
import { JobState } from '../presentation/JobState';
import { useEstimates, useScientificJob } from '../application/useScientific';
import * as scientificSourceModule from '../application/scientificSource';
import {
  demoJobIds,
  loadEstimates,
  demoEstimateId,
} from '../application/scientificSource';
import { scientificJobStatuses } from '../domain/job';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import type { EstimatePoint } from '../domain/estimate';

jest.mock('../application/useScientific');
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn(), replace: jest.fn() },
  useIsFocused: jest.fn(() => true),
}));

const estimates = useEstimates as jest.Mock;
const jobs = useScientificJob as jest.Mock;
const lakeId = '11111111-1111-4111-8111-111111111111';
let estimate: EstimatePoint;
const refetch = jest.fn();

beforeEach(async () => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  jest.mocked(useIsFocused).mockReturnValue(true);
  estimate = (await loadEstimates('demo', lakeId)).items[0];
  estimates.mockReturnValue({
    data: {
      items: [estimate],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isPending: false,
    isError: false,
    refetch,
  });
  jobs.mockReturnValue({
    data: {
      id: demoJobIds[1],
      status: 'running',
      updated_at: '2026-10-21T12:35:00Z',
    },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch,
  });
});

it('requires explicit opt-in to demo and shows no synthetic result in disabled mode', async () => {
  jest
    .spyOn(scientificSourceModule, 'scientificSource')
    .mockReturnValue('disabled');
  await render(<EstimatesScreen lakeId={lakeId} />);
  expect(screen.queryByText('Punto o estación: P-DEMO-01')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Abrir demostración local' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/lakes/[id]/estimates',
    params: { id: lakeId, demo: '1' },
  });
});

it('supports live estimates with include_satellite opt-in and safe job context notice without leaking env names', async () => {
  estimates.mockReturnValue({
    data: {
      items: [
        {
          ...estimate,
          source: 'satellite_acquisition',
          processing_version: 'proc-2.1',
        },
      ],
      model_status: 'experimental',
      scope: 'historical_and_satellite_points',
    },
    refetch,
  });
  await render(<EstimatesScreen lakeId={lakeId} />);
  expect(estimates).toHaveBeenLastCalledWith(lakeId, 'live', {
    includeSatellite: false,
  });
  expect(screen.getByText('Estado del modelo: experimental')).toBeTruthy();
  expect(
    screen.getByText(
      'Alcance informado: Puntos históricos y adquisición satelital',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Fuente: Adquisición satelital')).toBeTruthy();
  expect(
    screen.getByText(/requiere un contexto de organización autorizado/),
  ).toBeTruthy();
  expect(
    screen.queryByText(/EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID/),
  ).toBeNull();
  expect(
    screen.queryByLabelText('Identificador UUID del trabajo científico'),
  ).toBeNull();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Incluir estimaciones satelitales' }),
  );
  expect(estimates).toHaveBeenLastCalledWith(lakeId, 'live', {
    includeSatellite: true,
  });
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver estimación P-DEMO-01' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/lakes/[id]/estimates/[estimateId]',
    params: { id: lakeId, estimateId: demoEstimateId, include_satellite: '1' },
  });
});

it('lists date, point, zero-safe value/unit and status then routes to the same scoped detail', async () => {
  estimates.mockReturnValue({
    data: {
      items: [{ ...estimate, value: 0 }],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    refetch,
  });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(screen.getByText('Valor: 0 mg/m³')).toBeTruthy();
  expect(screen.getByText(`Identificador: ${demoEstimateId}`)).toBeTruthy();
  expect(
    screen.getByText('Sin coordenadas para mostrar en el mapa.'),
  ).toBeTruthy();
  expect(screen.getByText(/Fecha: .*UTC/)).toBeTruthy();
  expect(screen.getByText('Estado informado: experimental')).toBeTruthy();
  expect(screen.getByText(/DEMOSTRACIÓN LOCAL/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver estimación P-DEMO-01' }),
  );
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/lakes/[id]/estimates/[estimateId]',
    params: { id: lakeId, estimateId: demoEstimateId, demo: '1' },
  });
});

it('renders UUID, zero-safe coordinates, value and unit on EstimatesScreen when coordinates exist (AQU-346)', async () => {
  estimates.mockReturnValue({
    data: {
      items: [
        {
          ...estimate,
          id: '0a4bd6d3-425b-581f-9c3e-6217f9b26032',
          point_id: 'DEMO-N-02',
          latitude: 0,
          longitude: 0,
          value: 0,
          unit: 'ug/L',
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    refetch,
  });
  await render(<EstimatesScreen lakeId={lakeId} />);
  expect(
    screen.getByText('Identificador: 0a4bd6d3-425b-581f-9c3e-6217f9b26032'),
  ).toBeTruthy();
  expect(screen.getByText('Coordenadas: 0, 0')).toBeTruthy();
  expect(screen.getByText('Valor: 0 ug/L')).toBeTruthy();
  expect(
    screen.queryByText('Sin coordenadas para mostrar en el mapa.'),
  ).toBeNull();
});

it('shows loading instead of an empty-state claim while estimates are pending', async () => {
  estimates.mockReturnValue({ isPending: true });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(screen.getByText('Cargando estimaciones…')).toBeTruthy();
  expect(
    screen.queryByText('No hay estimaciones disponibles para este lago.'),
  ).toBeNull();
});

it('shows a genuine empty result', async () => {
  estimates.mockReturnValue({
    data: {
      items: [],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
  });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(
    screen.getByText('No hay estimaciones disponibles para este lago.'),
  ).toBeTruthy();
});

it('hides stale results on failure, reports permission safely and omits retry', async () => {
  estimates.mockReturnValue({
    data: {
      items: [estimate],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    isError: true,
    error: new ApiError(403, 'private SQL'),
    refetch,
  });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(
    screen.getByText(
      'No tienes permiso para consultar estos datos científicos.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('private SQL')).toBeNull();
  expect(screen.queryByText('Valor: 4.2 mg/m³')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  expect(refetch).not.toHaveBeenCalled();
});

it('reports 422 validation rejection without retry and keeps schema errors retryable without raw details', async () => {
  estimates.mockReturnValue({
    isError: true,
    error: new ApiError(422, 'raw pydantic detail'),
    refetch,
  });
  const view = await render(<EstimatesScreen lakeId={lakeId} />);
  expect(screen.getByText(/La solicitud científica no es válida/)).toBeTruthy();
  expect(screen.queryByText('raw pydantic detail')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();

  estimates.mockReturnValue({
    isError: true,
    error: new Error('ZodError: invalid_type at items'),
    refetch,
  });
  await view.rerender(<EstimatesScreen lakeId={lakeId} />);
  expect(
    screen.getByText(
      'No pudimos consultar los datos científicos. Reintenta; no se muestran resultados inventados.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/ZodError/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('separates a temporary failure from an empty list and allows retry', async () => {
  estimates.mockReturnValue({
    isError: true,
    error: new ApiError(503, 'private server error'),
    refetch,
  });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(screen.getByText(/temporalmente no disponible/)).toBeTruthy();
  expect(screen.queryByText(/No hay estimaciones/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('renders lineage, missing versions, uncertainty warning and no-toxicity qualification', async () => {
  await render(
    <EstimateScreen lakeId={lakeId} estimateId={demoEstimateId} demo="1" />,
  );
  expect(screen.getByRole('header', { name: 'Procedencia' })).toBeTruthy();
  expect(screen.getByText('Valor: 4.2')).toBeTruthy();
  expect(screen.getByText('Unidad: mg/m³')).toBeTruthy();
  expect(screen.getByText('Escena de origen: scene-demo')).toBeTruthy();
  expect(screen.getByText('Versión de modelo: 0.0-demo')).toBeTruthy();
  expect(screen.getByText('Dataset: No informado')).toBeTruthy();
  expect(screen.getByText('Versión de dataset: No informado')).toBeTruthy();
  expect(screen.getByText('Fuente de adquisición: No informada')).toBeTruthy();
  expect(
    screen.getByText('Versión de procesamiento: No informado'),
  ).toBeTruthy();
  expect(
    screen.getByText(/Incertidumbre calibrada: no informada/),
  ).toBeTruthy();
  expect(screen.getByText(/Clorofila-a no equivale a toxicidad/)).toBeTruthy();
  expect(screen.getByText(estimate.warnings[0])).toBeTruthy();
});

it('renders satellite provenance and preserves include_satellite on back link', async () => {
  estimates.mockReturnValue({
    data: {
      items: [
        {
          ...estimate,
          source: 'satellite_acquisition',
          processing_version: 'proc-2.1',
        },
      ],
      model_status: 'experimental',
      scope: 'historical_and_satellite_points',
    },
  });
  await render(
    <EstimateScreen
      lakeId={lakeId}
      estimateId={demoEstimateId}
      includeSatellite
    />,
  );
  expect(estimates).toHaveBeenLastCalledWith(lakeId, 'live', {
    includeSatellite: true,
  });
  expect(
    screen.getByText('Fuente de adquisición: Adquisición satelital'),
  ).toBeTruthy();
  expect(screen.getByText('Versión de procesamiento: proc-2.1')).toBeTruthy();
  expect(
    screen.getByText('Volver a estimaciones del lago').props.href.params,
  ).toEqual({ id: lakeId, include_satellite: '1' });
});

it('does not infer missing origin or imply that missing warnings validate a result', async () => {
  estimates.mockReturnValue({
    data: {
      items: [
        {
          ...estimate,
          scene_id: null,
          model_id: ' ',
          model_version: null,
          warnings: ['  '],
        },
      ],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
  });
  await render(
    <EstimateScreen lakeId={lakeId} estimateId={demoEstimateId} demo="1" />,
  );
  expect(
    screen.getByText('Origen: No informado; falta escena de origen.'),
  ).toBeTruthy();
  expect(screen.getByText('Modelo: No informado')).toBeTruthy();
  expect(
    screen.getByText(/Esto no acredita validación científica/),
  ).toBeTruthy();
});

it('rejects a result missing from the selected lake and preserves the demo return route', async () => {
  await render(
    <EstimateScreen lakeId={lakeId} estimateId={demoJobIds[0]} demo="1" />,
  );
  expect(
    screen.getByText(
      'La estimación no pertenece a este lago o ya no está disponible.',
    ),
  ).toBeTruthy();
  expect(
    screen.getByText('Volver a estimaciones del lago').props.href.params,
  ).toEqual({ id: lakeId, demo: '1' });
});

it('shows accurate disabled status on ScientificJobScreen without organizationId and renders live job when organizationId is provided', async () => {
  jobs.mockReturnValue({ isPending: true });
  const view = await render(<ScientificJobScreen jobId={demoJobIds[1]} />);
  expect(screen.getByText(/sin organización configurada/)).toBeTruthy();
  expect(
    screen.getByText(/requiere un contexto de organización autorizado/),
  ).toBeTruthy();
  expect(screen.queryByText(/deshabilitada en esta configuración/i)).toBeNull();
  expect(
    screen.queryByText(/EXPO_PUBLIC_SCIENTIFIC_JOB_ORGANIZATION_ID/),
  ).toBeNull();
  expect(screen.queryByText('Cargando trabajo…')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver trabajo de demostración' }),
  );
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/scientific/jobs/[jobId]',
    params: { jobId: demoJobIds[1], demo: '1' },
  });

  jobs.mockReturnValue({
    data: {
      id: demoJobIds[1],
      job_type: 'estimation',
      status: 'running',
      updated_at: null,
    },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch,
  });
  await view.rerender(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId="33333333-3333-4333-8333-333333333333"
    />,
  );
  expect(screen.getByText('Tipo: Estimación')).toBeTruthy();
  expect(screen.getByText('Estado: En ejecución')).toBeTruthy();
  expect(screen.getByText('Actualizado: No informado')).toBeTruthy();
});

it('shows config-disabled status on ScientificJobScreen without claiming organization is required when API is disabled', async () => {
  jest.replaceProperty(scientificSourceModule, 'scientificApiEnabled', false);
  jest
    .spyOn(scientificSourceModule, 'scientificJobSource')
    .mockReturnValue('disabled');
  await render(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId="33333333-3333-4333-8333-333333333333"
    />,
  );
  expect(
    screen.getByText(
      'Consulta científica remota deshabilitada en esta configuración.',
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'La consulta científica remota está deshabilitada en esta configuración.',
    ),
  ).toBeTruthy();
  expect(
    screen.queryByText(/requiere un contexto de organización autorizado/),
  ).toBeNull();
});

it.each(scientificJobStatuses)(
  'renders job status %s without leaking error_message or guessing progress',
  async (status) => {
    await render(
      <JobState
        job={{
          id: demoJobIds[0],
          status,
          updated_at: '2026-10-21T12:35:00Z',
          error_message: 'private SQL token',
        }}
      />,
    );
    expect(screen.getByText(/^Estado:/)).toBeTruthy();
    expect(screen.queryByText('private SQL token')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Progreso no informado por la API.')).toBeTruthy();
  },
);

it.each([0, 30, 100])(
  'only renders accessible progress when API supplies %s',
  async (progress) => {
    await render(
      <JobState
        job={{
          id: demoJobIds[0],
          status: 'running',
          updated_at: '2026-10-21T12:35:00Z',
          progress,
        }}
      />,
    );
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(
      progress,
    );
    expect(screen.getByText(`Progreso informado: ${progress}%`)).toBeTruthy();
  },
);

it('refreshes an existing job and permits explicit synthetic status examples', async () => {
  await render(<ScientificJobScreen jobId={demoJobIds[1]} demo="1" />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Actualizar estado del trabajo' }),
  );
  expect(refetch).toHaveBeenCalledTimes(1);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ejemplo: Cancelado' }),
  );
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/scientific/jobs/[jobId]',
    params: { jobId: demoJobIds[4], demo: '1' },
  });
});

it('supports job pending/error states and never renders a stale job after an authorization error', async () => {
  jobs.mockReturnValue({ isPending: true });
  const view = await render(
    <ScientificJobScreen jobId={demoJobIds[1]} demo="1" />,
  );
  expect(screen.getByText('Cargando trabajo…')).toBeTruthy();
  jobs.mockReturnValue({
    isError: true,
    error: new ApiError(401, 'private'),
    refetch,
  });
  await view.rerender(<ScientificJobScreen jobId={demoJobIds[1]} demo="1" />);
  expect(
    screen.getByText('Tu sesión venció. Inicia sesión nuevamente.'),
  ).toBeTruthy();
  expect(screen.queryByText('Estado: En ejecución')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
});

it('shows paused states on ScientificJobScreen without data, on offline retry, and with last-known data', async () => {
  const organizationId = '33333333-3333-4333-8333-333333333333';
  jobs.mockReturnValue({
    isPending: true,
    isPaused: true,
    isError: false,
    isFetching: false,
    refetch,
  });
  const view = await render(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId={organizationId}
    />,
  );
  expect(
    screen.getByText(
      'Sin conexión. La consulta del trabajo continuará al recuperar internet.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('Cargando trabajo…')).toBeNull();

  // Paused retry after a retryable NetworkError should show waiting-for-connection instead of error retry.
  jobs.mockReturnValue({
    isPending: false,
    isPaused: true,
    isError: true,
    error: new NetworkError(),
    isFetching: false,
    refetch,
  });
  await view.rerender(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId={organizationId}
    />,
  );
  expect(
    screen.getByText(
      'Sin conexión. La consulta del trabajo continuará al recuperar internet.',
    ),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();

  // Non-retryable client rejections must stay in error even if paused is reported.
  jobs.mockReturnValue({
    isPending: false,
    isPaused: true,
    isError: true,
    error: new ApiError(403, 'forbidden'),
    isFetching: false,
    refetch,
  });
  await view.rerender(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId={organizationId}
    />,
  );
  expect(
    screen.getByText(
      'No tienes permiso para consultar estos datos científicos.',
    ),
  ).toBeTruthy();

  // Paused with previously fetched data keeps rendering the last job state and disables refresh.
  jobs.mockReturnValue({
    data: {
      id: demoJobIds[1],
      job_type: 'estimation',
      status: 'running',
      updated_at: '2026-10-21T12:35:00Z',
    },
    isPending: false,
    isPaused: true,
    isError: false,
    isFetching: false,
    refetch,
  });
  await view.rerender(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId={organizationId}
    />,
  );
  expect(
    screen.getByText(
      'Sin conexión. El estado mostrado corresponde a la última consulta.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Estado: En ejecución')).toBeTruthy();
  const refreshButton = screen.getByRole('button', {
    name: 'Actualizar estado del trabajo',
  });
  expect(refreshButton.props.accessibilityState?.disabled).toBe(true);
  await fireEvent.press(refreshButton);
  expect(refetch).not.toHaveBeenCalled();
});

it('rejects malformed detail/job links before rendering data', async () => {
  const view = await render(
    <EstimateScreen lakeId={lakeId} estimateId="../bad" demo="1" />,
  );
  expect(
    screen.getByText('El enlace de estimación no es válido.'),
  ).toBeTruthy();
  await view.unmount();
  await render(<ScientificJobScreen jobId="../bad" demo="1" />);
  expect(
    screen.getByText('El identificador del trabajo no es válido.'),
  ).toBeTruthy();
});

it('labels cached estimates and includes the snapshot date', async () => {
  const savedAt = Date.UTC(2026, 10, 3, 12);
  estimates.mockReturnValue({
    data: {
      items: [estimate],
      model_status: 'experimental',
      scope: 'historical_dataset_points',
    },
    savedAt,
  });
  await render(<EstimatesScreen lakeId={lakeId} demo="1" />);
  expect(
    screen.getByText(
      'Sin conexión. Mostrando datos guardados el ' +
        new Date(savedAt).toLocaleString('es-CL') +
        '.',
    ),
  ).toBeTruthy();
});

it('forwards screen navigation focus state to useScientificJob', async () => {
  jest.mocked(useIsFocused).mockReturnValue(false);
  await render(
    <ScientificJobScreen
      jobId={demoJobIds[1]}
      organizationId="33333333-3333-4333-8333-333333333333"
    />,
  );
  expect(jobs).toHaveBeenLastCalledWith(
    demoJobIds[1],
    'live',
    '33333333-3333-4333-8333-333333333333',
    { focused: false },
  );
});
