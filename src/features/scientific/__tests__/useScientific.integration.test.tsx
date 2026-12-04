import { Text } from 'react-native';
import { useIsFocused } from 'expo-router';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { ApiError, NetworkError } from '../../../infrastructure/http/http';
import { createAppQueryClient } from '../../../providers/AppProviders';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { catalogCache } from '../../offline/data/catalogCache';
import { loadEstimates, loadJob } from '../application/scientificSource';
import {
  SCIENTIFIC_JOB_POLL_INTERVAL_MS,
  useEstimates,
} from '../application/useScientific';
import { ScientificJobScreen } from '../presentation/ScientificJobScreen';

jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn(), replace: jest.fn() },
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../auth/application/useCurrentUser', () => ({
  useCurrentUser: jest.fn(),
}));
jest.mock('../../../providers/ConnectivityProvider', () => ({
  useConnectivity: jest.fn(() => 'online'),
}));
jest.mock('../../offline/data/catalogCache', () => ({
  catalogCache: {
    version: () => 0,
    now: () => 100,
    read: jest.fn(),
    write: jest.fn(async () => undefined),
    remove: jest.fn(async () => undefined),
  },
}));
jest.mock('../application/scientificSource', () => {
  const actual = jest.requireActual<
    typeof import('../application/scientificSource')
  >('../application/scientificSource');
  return {
    ...actual,
    loadEstimates: jest.fn(),
    loadJob: jest.fn(),
  };
});
jest.mock('../../../config/env', () => ({
  env: { apiUrl: 'https://api.example.test' },
}));

const jobId = '44444444-4444-4444-8444-444444444441';
const lakeId = '11111111-1111-4111-8111-111111111111';
const organizationId = '33333333-3333-4333-8333-333333333333';

function EstimatesProbe() {
  const query = useEstimates(lakeId, 'live');
  return (
    <Text testID="estimates-state">
      {query.data
        ? `${query.data.items.length}:${query.savedAt ?? 'live'}`
        : query.isError
          ? 'error'
          : 'loading'}
    </Text>
  );
}

describe('Integración científica con QueryClient real', () => {
  const clients: ReturnType<typeof createAppQueryClient>[] = [];

  function createMountedClient() {
    const client = createAppQueryClient();
    client.mount();
    clients.push(client);
    return client;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    onlineManager.setOnline(true);
    jest.mocked(useIsFocused).mockReturnValue(true);
    jest.mocked(useCurrentUser).mockReturnValue({
      user: { id: 'franco', email: 'franco@example.test' },
    } as ReturnType<typeof useCurrentUser>);
    jest.mocked(catalogCache.read).mockResolvedValue(null);
    jest.mocked(catalogCache.write).mockResolvedValue(undefined);
    jest.mocked(catalogCache.remove).mockResolvedValue(undefined);
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
    for (const client of clients.splice(0)) {
      client.clear();
      client.unmount();
    }
    onlineManager.setOnline(true);
  });

  it('falla rápido tras NetworkError y recupera el trabajo al reconectar con QueryClient real', async () => {
    const client = createMountedClient();
    jest
      .mocked(loadJob)
      .mockRejectedValueOnce(new NetworkError())
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'completed',
        updated_at: '2026-10-21T12:35:00Z',
      });

    await render(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/No pudimos consultar los datos científicos/),
    ).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(2);
  });

  it.each([
    new ApiError(401, 'Sesión vencida'),
    new ApiError(403, 'Sin permiso'),
    new ApiError(404, 'No encontrado'),
    new ApiError(422, 'Parámetros inválidos'),
    new ApiError(503, 'Servicio no disponible'),
    new Error('ZodError: invalid schema'),
  ])(
    'no reintenta ni reconsulta trabajos al reconectar ante %p',
    async (error) => {
      const client = createMountedClient();
      jest.mocked(loadJob).mockRejectedValue(error);

      await render(
        <QueryClientProvider client={client}>
          <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
        </QueryClientProvider>,
      );

      await waitFor(() => expect(loadJob).toHaveBeenCalledTimes(1));

      await act(async () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      });

      await waitFor(() => expect(loadJob).toHaveBeenCalledTimes(1));
    },
  );

  it('pausa la consulta inicial del trabajo sin conexión y la ejecuta una vez al volver internet', async () => {
    onlineManager.setOnline(false);
    const client = createMountedClient();
    jest.mocked(loadJob).mockResolvedValueOnce({
      id: jobId,
      job_type: 'estimation',
      status: 'completed',
      updated_at: '2026-10-21T12:35:00Z',
    });

    await render(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(
        'Sin conexión. La consulta del trabajo continuará al recuperar internet.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Cargando trabajo…')).toBeNull();
    expect(loadJob).not.toHaveBeenCalled();

    await act(async () => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(1);
  });

  it('muestra estado pausado al reintentar un error de red sin conexión y completa al reconectar', async () => {
    const client = createMountedClient();
    jest
      .mocked(loadJob)
      .mockRejectedValueOnce(new NetworkError())
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'completed',
        updated_at: null,
      });

    await render(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    await act(async () => {
      onlineManager.setOnline(false);
    });
    await fireEvent.press(retry);

    expect(
      await screen.findByText(
        'Sin conexión. La consulta del trabajo continuará al recuperar internet.',
      ),
    ).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(2);
  });

  it('conserva el último estado cuando se pausa offline, refresca trabajos activos al reconectar y omite terminales', async () => {
    const client = createMountedClient();
    jest
      .mocked(loadJob)
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'running',
        updated_at: '2026-10-21T12:35:00Z',
      })
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'completed',
        updated_at: '2026-10-21T12:36:00Z',
      });

    await render(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Estado: En ejecución')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      onlineManager.setOnline(false);
    });
    await fireEvent.press(
      screen.getByRole('button', { name: 'Actualizar estado del trabajo' }),
    );

    expect(
      await screen.findByText(
        'Sin conexión. El estado mostrado corresponde a la última consulta.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Estado: En ejecución')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Actualizar estado del trabajo' })
        .props.accessibilityState?.disabled,
    ).toBe(true);
    expect(loadJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(2);

    // Una vez en estado terminal, una reconexión no vuelve a consultar automáticamente.
    await act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(loadJob).toHaveBeenCalledTimes(2));
  });

  it('usa la instantánea autorizada de estimaciones offline y refresca al reconectar con QueryClient real', async () => {
    onlineManager.setOnline(false);
    const client = createMountedClient();
    const cachedResponse = {
      items: [],
      model_status: 'experimental' as const,
      scope: 'historical_dataset_points' as const,
    };
    const networkResponse = {
      items: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          lake_id: lakeId,
          point_id: 'P-API-01',
          value: 4.2,
          unit: 'mg/m³',
          variable: 'chlorophyll-a',
          observed_at: '2026-10-21T12:30:00Z',
          status: 'experimental',
          warnings: [],
        },
      ],
      model_status: 'experimental' as const,
      scope: 'historical_dataset_points' as const,
    };
    jest
      .mocked(catalogCache.read)
      .mockResolvedValueOnce({ data: cachedResponse, savedAt: 100 });
    jest.mocked(loadEstimates).mockResolvedValueOnce(networkResponse);

    await render(
      <QueryClientProvider client={client}>
        <EstimatesProbe />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('0:100')).toBeTruthy();
    expect(loadEstimates).not.toHaveBeenCalled();

    await act(async () => {
      onlineManager.setOnline(true);
    });

    expect(await screen.findByText('1:live')).toBeTruthy();
    expect(loadEstimates).toHaveBeenCalledTimes(1);
  });

  it('actualiza seguimiento por polling mientras está activo y se detiene al pasar a terminal o perder foco sin desmontar', async () => {
    jest.useFakeTimers();
    const client = createMountedClient();
    jest
      .mocked(loadJob)
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'pending',
        updated_at: '2026-10-21T12:30:00Z',
      })
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'running',
        updated_at: '2026-10-21T12:30:05Z',
      })
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'running',
        updated_at: '2026-10-21T12:30:10Z',
      })
      .mockResolvedValueOnce({
        id: jobId,
        job_type: 'estimation',
        status: 'completed',
        updated_at: '2026-10-21T12:30:15Z',
      });

    const view = await render(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Estado: Pendiente')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
    });
    expect(await screen.findByText('Estado: En ejecución')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(2);

    // Simula salir de la pantalla sin desmontar (blur de navegación).
    jest.mocked(useIsFocused).mockReturnValue(false);
    await view.rerender(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 4);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(loadJob).toHaveBeenCalledTimes(2);

    // Al volver a enfocar, refresca de inmediato y luego retoma polling hasta completar.
    jest.mocked(useIsFocused).mockReturnValue(true);
    await view.rerender(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(loadJob).toHaveBeenCalledTimes(3));
    expect(screen.getByText('Estado: En ejecución')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS);
    });
    expect(await screen.findByText('Estado: Completado')).toBeTruthy();
    expect(loadJob).toHaveBeenCalledTimes(4);

    // En estado terminal, no vuelve a consultar aunque avance el tiempo o cambie el foco.
    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 4);
    });
    jest.mocked(useIsFocused).mockReturnValue(false);
    await view.rerender(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );
    jest.mocked(useIsFocused).mockReturnValue(true);
    await view.rerender(
      <QueryClientProvider client={client}>
        <ScientificJobScreen jobId={jobId} organizationId={organizationId} />
      </QueryClientProvider>,
    );
    await act(async () => {
      jest.advanceTimersByTime(SCIENTIFIC_JOB_POLL_INTERVAL_MS * 2);
    });
    expect(loadJob).toHaveBeenCalledTimes(4);
  });
});
