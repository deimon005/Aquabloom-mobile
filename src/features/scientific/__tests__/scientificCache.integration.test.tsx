import { act, cleanup, render, screen } from '@testing-library/react-native';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { api } from '../../../infrastructure/http/api';
import { ApiError } from '../../../infrastructure/http/http';
import type { CacheDatabase } from '../../offline/data/cache';
import {
  clearCatalogCache,
  setCatalogIdentity,
} from '../../offline/data/catalogCache';
import { EstimatesScreen } from '../presentation/EstimatesScreen';
import { EstimateScreen } from '../presentation/EstimateScreen';

type StoredRow = {
  scope: string;
  cache_key: string;
  payload: string;
  saved_at: number;
  expires_at: number;
};

let userVersion = 0;
const rows = new Map<string, StoredRow>();

function mockCreateMemoryCacheDatabase(): CacheDatabase {
  return {
    async execAsync(sql: string) {
      const match = /PRAGMA\s+user_version\s*=\s*(\d+)/i.exec(sql);
      if (match) userVersion = Number(match[1]);
    },
    async getFirstAsync<T>(sql: string, ...params: (string | number | null)[]) {
      if (sql.includes('PRAGMA user_version')) {
        return { user_version: userVersion } as T;
      }
      if (sql.includes('WHERE scope = ? AND cache_key = ?')) {
        const key = `${String(params[0])}::${String(params[1])}`;
        return (rows.get(key) ?? null) as T | null;
      }
      return null;
    },
    async runAsync(sql: string, ...params: (string | number | null)[]) {
      if (sql === 'DELETE FROM catalog_cache') {
        rows.clear();
        return;
      }
      if (
        sql.includes(
          'DELETE FROM catalog_cache WHERE scope = ? AND cache_key = ?',
        )
      ) {
        rows.delete(`${String(params[0])}::${String(params[1])}`);
        return;
      }
      if (sql.includes('DELETE FROM catalog_cache WHERE expires_at <= ?')) {
        const cutoff = Number(params[0]);
        for (const [key, row] of rows.entries()) {
          if (row.expires_at <= cutoff) rows.delete(key);
        }
        return;
      }
      if (sql.includes('INSERT INTO catalog_cache')) {
        const [scope, cacheKey, payload, savedAt, expiresAt] = params;
        const entry: StoredRow = {
          scope: String(scope),
          cache_key: String(cacheKey),
          payload: String(payload),
          saved_at: Number(savedAt),
          expires_at: Number(expiresAt),
        };
        rows.set(`${entry.scope}::${entry.cache_key}`, entry);
      }
    },
  };
}

let mockActiveUser: { id: string } | null = { id: 'account-a' };

jest.mock('../../../config/androidQa', () => ({ androidQa: false }));
jest.mock('../../../config/env', () => ({
  env: { apiUrl: 'https://api.example.test' },
}));
jest.mock('../../../infrastructure/http/api', () => ({ api: jest.fn() }));
jest.mock('../../auth/application/useCurrentUser', () => ({
  useCurrentUser: () => ({ user: mockActiveUser }),
}));
jest.mock('../../offline/data/database', () => ({
  openCacheDatabase: jest.fn(async () => mockCreateMemoryCacheDatabase()),
}));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  router: { push: jest.fn(), replace: jest.fn() },
}));

const request = jest.mocked(api!);
const lakeA = '11111111-1111-4111-8111-111111111111';
const lakeB = '22222222-2222-4222-8222-222222222222';
const estimateId = '55555555-5555-4555-8555-555555555555';
const clients: QueryClient[] = [];

function syntheticEstimates(lakeId: string, value: number) {
  return {
    items: [
      {
        id: estimateId,
        lake_id: lakeId,
        point_id: 'P-SYNTH-01',
        value,
        unit: 'mg/m³',
        variable: 'chlorophyll-a',
        observed_at: '2026-11-29T15:00:00Z',
        status: 'experimental',
        scene_id: 'scene-synth',
        model_id: 'model-synth',
        model_version: '1.0',
        dataset_id: null,
        dataset_version: null,
        warnings: ['Fixture sintético de prueba.'],
      },
    ],
    model_status: 'experimental' as const,
    scope: 'historical_dataset_points' as const,
  };
}

async function mount(element: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 60_000 } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>{element}</QueryClientProvider>,
  );
}

beforeEach(async () => {
  request.mockReset();
  mockActiveUser = { id: 'account-a' };
  onlineManager.setOnline(true);
  await clearCatalogCache();
  rows.clear();
  setCatalogIdentity('account-a');
});

afterEach(async () => {
  await cleanup();
  for (const client of clients.splice(0)) client.clear();
  jest.restoreAllMocks();
  setCatalogIdentity(null);
  onlineManager.setOnline(true);
});

describe('scientific cache isolation, reconnect and rejection (AQU-338, AQU-339, AQU-340)', () => {
  it('AQU-338: preserves scoped scientific cache across identity restore and isolates account, lake, satellite scope and logout', async () => {
    request.mockResolvedValueOnce(syntheticEstimates(lakeA, 4.2));

    const onlineView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(await screen.findByText('Valor: 4.2 mg/m³')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
    await onlineView.unmount();

    // Simulate app restart and session restoration for the same account offline.
    setCatalogIdentity(null);
    setCatalogIdentity('account-a');
    onlineManager.setOnline(false);

    const restoredView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(await screen.findByText('Valor: 4.2 mg/m³')).toBeTruthy();
    expect(
      screen.getByText(/Sin conexión. Mostrando datos guardados el /),
    ).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
    await restoredView.unmount();

    // Another account cannot read account-a's cached scientific result.
    mockActiveUser = { id: 'account-b' };
    setCatalogIdentity('account-b');
    const otherAccountView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(
      await screen.findByText(/No hay datos guardados vigentes/),
    ).toBeTruthy();
    expect(screen.queryByText('Valor: 4.2 mg/m³')).toBeNull();
    await otherAccountView.unmount();

    // Same account on a different lake cannot reuse lakeA's result.
    mockActiveUser = { id: 'account-a' };
    setCatalogIdentity('account-a');
    const otherLakeView = await mount(<EstimatesScreen lakeId={lakeB} />);
    expect(
      await screen.findByText(/No hay datos guardados vigentes/),
    ).toBeTruthy();
    expect(screen.queryByText('Valor: 4.2 mg/m³')).toBeNull();
    await otherLakeView.unmount();

    // Same account and lake with satellite opt-in uses a separate cache scope.
    const satelliteView = await mount(
      <EstimatesScreen lakeId={lakeA} includeSatellite />,
    );
    expect(
      await screen.findByText(/No hay datos guardados vigentes/),
    ).toBeTruthy();
    expect(screen.queryByText('Valor: 4.2 mg/m³')).toBeNull();
    await satelliteView.unmount();

    // Explicit sign-out purges persisted scientific snapshots.
    await clearCatalogCache();
    const afterLogoutView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(
      await screen.findByText(/No hay datos guardados vigentes/),
    ).toBeTruthy();
    expect(screen.queryByText('Valor: 4.2 mg/m³')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
    await afterLogoutView.unmount();
  });

  it('AQU-339: shows the dated scientific snapshot offline and refreshes automatically on reconnect in list and detail screens', async () => {
    request.mockResolvedValueOnce(syntheticEstimates(lakeA, 12));
    const seedView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(await screen.findByText('Valor: 12 mg/m³')).toBeTruthy();
    await seedView.unmount();

    const storedSnapshot = Array.from(rows.values())[0];
    expect(storedSnapshot).toBeDefined();
    const expectedDate = new Date(storedSnapshot.saved_at).toLocaleString(
      'es-CL',
    );

    onlineManager.setOnline(false);
    request.mockResolvedValueOnce(syntheticEstimates(lakeA, 24));
    const listView = await mount(<EstimatesScreen lakeId={lakeA} />);
    expect(await screen.findByText('Valor: 12 mg/m³')).toBeTruthy();
    expect(
      screen.getByText(
        `Sin conexión. Mostrando datos guardados el ${expectedDate}.`,
      ),
    ).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByText('Valor: 24 mg/m³')).toBeTruthy();
    expect(
      screen.queryByText(/Sin conexión. Mostrando datos guardados/),
    ).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
    await listView.unmount();

    // Reopen detail offline to confirm the updated snapshot persisted, then reconnect again.
    onlineManager.setOnline(false);
    request.mockResolvedValueOnce(syntheticEstimates(lakeA, 31));
    const detailView = await mount(
      <EstimateScreen lakeId={lakeA} estimateId={estimateId} />,
    );
    expect(await screen.findByText('Valor: 24')).toBeTruthy();
    expect(
      screen.getByText(/Sin conexión. Mostrando datos guardados el /),
    ).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);

    await act(async () => {
      onlineManager.setOnline(true);
    });
    expect(await screen.findByText('Valor: 31')).toBeTruthy();
    expect(
      screen.queryByText(/Sin conexión. Mostrando datos guardados/),
    ).toBeNull();
    expect(request).toHaveBeenCalledTimes(3);
    await detailView.unmount();
  });

  it.each([
    [401, 'Tu sesión venció. Inicia sesión nuevamente.'],
    [403, 'No tienes permiso para consultar estos datos científicos.'],
  ] as const)(
    'AQU-340: HTTP %s hides previous scientific estimates, evicts cached data, and blocks offline reuse',
    async (status, expectedMessage) => {
      request.mockResolvedValueOnce(syntheticEstimates(lakeA, 12));
      const view = await mount(<EstimatesScreen lakeId={lakeA} />);
      expect(await screen.findByText('Valor: 12 mg/m³')).toBeTruthy();

      // Simulate reconnect refetch rejected by the API with 401 or 403.
      request.mockRejectedValueOnce(new ApiError(status, 'private SQL detail'));
      await act(async () => {
        onlineManager.setOnline(false);
      });
      await act(async () => {
        onlineManager.setOnline(true);
      });

      expect(await screen.findByText(expectedMessage)).toBeTruthy();
      expect(screen.queryByText('Valor: 12 mg/m³')).toBeNull();
      expect(screen.queryByText('private SQL detail')).toBeNull();
      expect(
        screen.queryByText(/Sin conexión. Mostrando datos guardados/),
      ).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
      await view.unmount();

      // Going offline afterwards must not reuse the rejected estimate in list or detail views.
      onlineManager.setOnline(false);
      const offlineListView = await mount(<EstimatesScreen lakeId={lakeA} />);
      expect(
        await screen.findByText(/No hay datos guardados vigentes/),
      ).toBeTruthy();
      expect(screen.queryByText('Valor: 12 mg/m³')).toBeNull();
      await offlineListView.unmount();

      const offlineDetailView = await mount(
        <EstimateScreen lakeId={lakeA} estimateId={estimateId} />,
      );
      expect(
        await screen.findByText(/No hay datos guardados vigentes/),
      ).toBeTruthy();
      expect(screen.queryByText('Valor: 12')).toBeNull();
      await offlineDetailView.unmount();
    },
  );
});
