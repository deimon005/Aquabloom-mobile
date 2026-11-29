import { File, Paths } from 'expo-file-system';
import { observationStore as store } from '../src/infrastructure/observations/observationStore';
import { nativePhotoStorage as photos } from '../src/infrastructure/observations/nativePhotoStorage';
import { saveObservation } from '../src/application/observations/saveObservation';
import { deleteObservation } from '../src/application/observations/deleteObservation';
import {
  catalogCache,
  setCatalogIdentity,
} from '../src/composition/catalogCache';
import { createScientificQueries } from '../src/application/scientific/scientificQueries';
import { ApiError } from '../src/domain/shared/errors';
import { createAquaBloomAuthClient } from '../src/infrastructure/auth/aquabloomAuthClient';
import { sessionStorage } from '../src/infrastructure/auth/sessionStorage';
import type { StoredObservation } from '../src/domain/observations/observationSchema';
import type { EstimateListResponse } from '../src/domain/scientific/estimates';

export const lakeId = '11111111-1111-4111-8111-111111111111';
export const otherLakeId = '22222222-2222-4222-8222-222222222222';
export const apiScope = 'https://qa.aquabloom.invalid/api/v1';
export const owner = 'qa-account-a';
const otherOwner = 'qa-account-b';
const stateFile = new File(Paths.document, 'jose-qa-state.json');
export type Check = {
  name: string;
  issues: string[];
  passed: boolean;
  detail?: string;
};
export type Report = {
  phase: string;
  at: string;
  synthetic: true;
  checks: Check[];
};
type State = {
  phase: 'seeded' | 'recovered' | 'upgraded';
  records: StoredObservation[];
  photoContents: string[];
};

function expect(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function equal(actual: unknown, expected: unknown, message: string) {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, item]) => [key, canonical(item)]),
      );
    return value;
  };
  expect(
    JSON.stringify(canonical(actual)) === JSON.stringify(canonical(expected)),
    message,
  );
}
export function sourcePhoto() {
  const file = new File(Paths.cache, 'jose-synthetic-photo.png');
  file.write(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1cAAAAASUVORK5CYII=',
    { encoding: 'base64' },
  );
  return file.uri;
}
function record(id: string, note: string): StoredObservation {
  return {
    version: 1,
    id,
    ownerId: owner,
    apiScope,
    values: {
      lakeId,
      observedAt: '2026-11-29T15:00:00.000Z',
      note,
      photoUri: sourcePhoto(),
      location: {
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-11-29T15:00:00.000Z',
      },
    },
    savedAt: '2026-11-29T15:01:00.000Z',
    status: 'pending_send',
  };
}
export async function runNativeSuite(
  onCheck: (check: Check) => void,
): Promise<Report> {
  const previous = stateFile.exists
    ? (JSON.parse(await stateFile.text()) as State)
    : null;
  const report: Report = {
    phase: previous
      ? previous.phase === 'seeded'
        ? 'restart-offline'
        : 'apk-upgrade'
      : 'seed',
    at: new Date().toISOString(),
    synthetic: true,
    checks: [],
  };
  async function check(
    name: string,
    issues: string[],
    action: () => Promise<void>,
  ) {
    const item: Check = { name, issues, passed: false };
    try {
      await action();
      item.passed = true;
    } catch (error) {
      item.detail = error instanceof Error ? error.message : 'Fallo de prueba';
    }
    report.checks.push(item);
    onCheck(item);
    new File(Paths.document, `jose-qa-${report.phase}.json`).write(
      JSON.stringify(report, null, 2),
    );
  }
  if (!previous) {
    const records: StoredObservation[] = [];
    await check(
      'Guardar dos veces conserva UUID y no duplica',
      ['AQU-315'],
      async () => {
        const first = await saveObservation(
          record(lakeId, 'QA primer borrador'),
          store,
          photos,
        );
        await saveObservation(first, store, photos);
        equal(
          (await store.list(apiScope, owner, lakeId)).length,
          1,
          'Se duplicó el UUID',
        );
        records.push(first);
      },
    );
    await check(
      'Guardar varios borradores con fotografía durable',
      ['AQU-316', 'AQU-325'],
      async () => {
        const second = await saveObservation(
          record(otherLakeId, 'QA segundo borrador'),
          store,
          photos,
        );
        records.push(second);
        equal(
          (await store.list(apiScope, owner, lakeId)).length,
          2,
          'No conserva ambos borradores',
        );
        for (const item of records)
          expect(
            new File(item.values.photoUri!).exists,
            'Falta foto persistente',
          );
      },
    );
    const state: State = {
      phase: 'seeded',
      records,
      photoContents: records.map((item) =>
        new File(item.values.photoUri!).base64Sync(),
      ),
    };
    stateFile.write(JSON.stringify(state));
  } else {
    await check(
      'Recuperación exacta de campos, foto, ubicación, UUID y estado',
      ['AQU-316', 'AQU-325', 'AQU-350'],
      async () => {
        const actual = await store.list(apiScope, owner, lakeId);
        equal(
          actual.length,
          previous.records.length,
          'Cantidad de borradores alterada',
        );
        for (let index = 0; index < previous.records.length; index++) {
          const expected = previous.records[index];
          equal(
            actual.find((item) => item.id === expected.id),
            expected,
            'Cambió el borrador al reiniciar o actualizar',
          );
          equal(
            new File(expected.values.photoUri!).base64Sync(),
            previous.photoContents[index],
            'Cambió la fotografía',
          );
        }
      },
    );
    await check(
      'Aislamiento por cuenta, lago y entorno, con recuperación del propietario',
      ['AQU-327', 'AQU-351'],
      async () => {
        equal(
          await store.list(apiScope, otherOwner, lakeId),
          [],
          'La otra cuenta ve borradores',
        );
        equal(
          await store.list(apiScope, owner, otherLakeId),
          [],
          'Se mezclaron lagos',
        );
        equal(
          await store.list('other-api', owner, lakeId),
          [],
          'Se mezclaron entornos',
        );
        await store.remove(apiScope, otherOwner, lakeId);
        equal(
          (await store.list(apiScope, owner, lakeId)).length,
          2,
          'Se borraron datos del propietario',
        );
      },
    );
    if (previous.phase === 'recovered' || previous.phase === 'upgraded') {
      await check(
        'Edición y eliminación selectivas con fotos reales en disco',
        ['AQU-328', 'AQU-349'],
        async () => {
          const disposable = await saveObservation(
            record('33333333-3333-4333-8333-333333333333', 'QA desechable'),
            store,
            photos,
          );
          const edited = await saveObservation(
            {
              ...disposable,
              values: { ...disposable.values, note: 'QA editado' },
            },
            store,
            photos,
          );
          equal(edited.id, disposable.id, 'Cambió UUID al editar');
          expect(
            (await store.list(apiScope, owner, lakeId)).some(
              (item) => item.values.note === 'QA editado',
            ),
            'No persiste edición',
          );
          await deleteObservation(
            { apiScope, ownerId: owner, draftId: edited.id },
            store,
            photos,
          );
          expect(
            !new File(edited.values.photoUri!).exists,
            'Foto eliminada no retirada',
          );
          equal(
            (await store.list(apiScope, owner, lakeId)).length,
            2,
            'Eliminación afectó otros borradores',
          );
        },
      );
      await check(
        'Foto faltante permite reemplazo y conserva campos y UUID',
        ['AQU-326', 'AQU-349'],
        async () => {
          const disposable = await saveObservation(
            record('44444444-4444-4444-8444-444444444444', 'QA foto faltante'),
            store,
            photos,
          );
          new File(disposable.values.photoUri!).delete();
          const recovered = (await store.list(apiScope, owner, lakeId)).find(
            (item) => item.id === disposable.id,
          )!;
          equal(
            recovered,
            disposable,
            'Se perdieron campos ante foto faltante',
          );
          const replaced = await saveObservation(
            {
              ...recovered,
              values: { ...recovered.values, photoUri: sourcePhoto() },
            },
            store,
            photos,
          );
          equal(replaced.id, disposable.id, 'Cambió UUID al reemplazar');
          expect(
            new File(replaced.values.photoUri!).exists,
            'No persiste foto reemplazada',
          );
          await deleteObservation(
            { apiScope, ownerId: owner, draftId: replaced.id },
            store,
            photos,
          );
        },
      );
    }
    const next: State = {
      ...previous,
      phase: previous.phase === 'seeded' ? 'recovered' : 'upgraded',
    };
    stateFile.write(JSON.stringify(next));
  }

  let online = true;
  let status = 200;
  let calls = 0;
  let payload: EstimateListResponse = {
    items: [
      {
        id: otherLakeId,
        lake_id: lakeId,
        point_id: 'QA-sintetico',
        value: 12,
        unit: 'mg/m3',
        variable: 'chlorophyll-a',
        observed_at: '2026-11-29T15:00:00Z',
        status: 'experimental',
        warnings: ['Dato sintético de prueba'],
      },
    ],
  };
  const queries = createScientificQueries(
    {
      loadEstimates: async () => {
        calls++;
        if (status !== 200) throw new ApiError(status, 'Rechazo sintético');
        return payload;
      },
      loadJob: async () => {
        throw new Error('No utilizado en esta prueba');
      },
    },
    catalogCache,
    apiScope,
    () => online,
  );
  await check(
    'Caché científico persiste al restaurar identidad y aísla cuenta/lago',
    ['AQU-338'],
    async () => {
      setCatalogIdentity(owner);
      if (previous) {
        online = false;
        equal(
          (await queries.estimates('proposal', lakeId, owner)).data.items[0]
            .value,
          24,
          'Se perdió el resultado científico entre procesos',
        );
      }
      online = true;
      await queries.estimates('proposal', lakeId, owner);
      setCatalogIdentity(null);
      setCatalogIdentity(owner);
      online = false;
      const snapshot = await queries.estimates('proposal', lakeId, owner);
      equal(snapshot.data, payload, 'Restauración borró caché propio');
      for (const [lake, account] of [
        [lakeId, otherOwner],
        [otherLakeId, owner],
      ]) {
        let rejected = false;
        try {
          await queries.estimates('proposal', lake, account);
        } catch {
          rejected = true;
        }
        expect(rejected, 'Se compartió caché con otra cuenta/lago');
      }
    },
  );
  await check(
    'Fecha de caché y actualización al reconectar',
    ['AQU-339'],
    async () => {
      const before = calls;
      const offline = await queries.estimates('proposal', lakeId, owner);
      expect(
        offline.source === 'cache' && typeof offline.savedAt === 'number',
        'Falta fecha de caché',
      );
      equal(calls, before, 'Se solicitó red estando offline');
      online = true;
      payload = {
        items: payload.items.map((item) => ({ ...item, value: 24 })),
      };
      equal(
        (await queries.estimates('proposal', lakeId, owner)).source,
        'network',
        'No se actualizó al reconectar',
      );
      online = false;
      equal(
        (await queries.estimates('proposal', lakeId, owner)).data.items[0]
          .value,
        24,
        'Caché no actualizado',
      );
    },
  );
  await check(
    '401/403 ocultan el resultado y lo retiran del caché nativo',
    ['AQU-340'],
    async () => {
      for (const rejection of [401, 403]) {
        online = true;
        status = 200;
        await queries.estimates('proposal', lakeId, owner);
        status = rejection;
        let rejected = false;
        try {
          await queries.estimates('proposal', lakeId, owner);
        } catch (error) {
          rejected = error instanceof ApiError && error.status === rejection;
        }
        expect(rejected, 'No propagó el rechazo');
        online = false;
        let miss = false;
        try {
          await queries.estimates('proposal', lakeId, owner);
        } catch {
          miss = true;
        }
        expect(miss, 'Reutilizó datos rechazados offline');
      }
    },
  );
  // Leave an authorized synthetic snapshot for the next process/upgrade phase.
  online = true;
  status = 200;
  await queries.estimates('proposal', lakeId, owner);
  await check(
    'Sesión: inicio, restauración SecureStore, renovación rechazada y cierre',
    ['AQU-313', 'AQU-314'],
    async () => {
      let rejectRefresh = false;
      let revoked = false;
      const response = {
        access_token: 'qa_synthetic_access_'.repeat(4),
        refresh_token: 'qa_synthetic_refresh_'.repeat(4),
        token_type: 'bearer',
        expires_in: 1200,
        mfa_required: false,
        user: {
          id: lakeId,
          email: 'qa@example.test',
          app_metadata: { role: 'usuario', auth_provider: 'aquabloom' },
        },
      };
      const options = {
        baseUrl: apiScope,
        storage: sessionStorage,
        fetcher: (async (url: string | URL | Request) => {
          const path = String(url);
          if (path.endsWith('/logout')) revoked = true;
          return new Response(JSON.stringify(response), {
            status: rejectRefresh && path.endsWith('/refresh') ? 401 : 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }) as typeof fetch,
      };
      const client = createAquaBloomAuthClient(options);
      if (previous) {
        equal(
          (await client.auth.getSession()).data.session?.user.id,
          lakeId,
          'La sesión nativa no sobrevivió al reinicio o actualización',
        );
      }
      expect(
        !(
          await client.auth.signInWithPassword({
            email: 'qa@example.test',
            password: 'synthetic-qa-password',
          })
        ).error,
        'Falló inicio de sesión sintético',
      );
      const reopened = createAquaBloomAuthClient(options);
      equal(
        (await reopened.auth.getSession()).data.session?.user.id,
        lakeId,
        'SecureStore no restauró sesión',
      );
      rejectRefresh = true;
      equal(
        (await createAquaBloomAuthClient(options).auth.getSession()).data
          .session,
        null,
        'Restauró sesión rechazada',
      );
      rejectRefresh = false;
      await client.auth.signInWithPassword({
        email: 'qa@example.test',
        password: 'synthetic-qa-password',
      });
      await client.auth.signOut({ scope: 'local' });
      expect(revoked, 'No solicitó revocación');
      equal(
        (await createAquaBloomAuthClient(options).auth.getSession()).data
          .session,
        null,
        'Restauró sesión tras cierre',
      );
      // Leave only a synthetic token in the isolated app for the next process.
      await client.auth.signInWithPassword({
        email: 'qa@example.test',
        password: 'synthetic-qa-password',
      });
    },
  );
  return report;
}
