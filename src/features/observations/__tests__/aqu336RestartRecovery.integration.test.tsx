import { fireEvent, render, screen } from '@testing-library/react-native';
import { ObservationScreen } from '../presentation/ObservationScreen';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { captureServices } from '../data/captureServices';
import { observationStore } from '../data/observationStore';
import { photoPersistence } from '../data/photoPersistence';
import {
  storedObservationSchema,
  type StoredObservation,
} from '../domain/observationSchema';
import type { PhotoScope } from '../application/photoStorage';

jest.mock('../../map/presentation/LakeMap', () => ({ LakeMap: () => null }));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
}));
jest.mock('../../auth/application/useCurrentUser');
jest.mock('../../lakes/application/useLakeDetail');
jest.mock('../data/captureServices', () => ({
  captureServices: {
    cameraPermission: jest.fn(),
    takePhoto: jest.fn(),
    captureLocation: jest.fn(),
    openSettings: jest.fn(),
  },
}));
jest.mock('../data/photoPersistence', () => ({
  photoPersistence: {
    prepare: jest.fn(),
    removeCreated: jest.fn(),
    removeDraft: jest.fn(),
  },
}));
jest.mock('../data/observationStore', () => ({
  observationStore: {
    durability: 'device',
    latest: jest.fn(),
    save: jest.fn(),
    list: jest.fn(),
    remove: jest.fn(),
  },
}));

const lakeId = '11111111-1111-4111-8111-111111111111';

function createStatefulPersistence() {
  const rows = new Map<string, { order: number; record: StoredObservation }>();
  const managedPhotos = new Map<string, string>();
  let sequence = 0;
  let photoCounter = 0;

  const rowKey = (apiScope: string, ownerId: string, id: string) =>
    JSON.stringify([apiScope, ownerId, id]);
  const managedPrefix = (scope: PhotoScope) =>
    `file:///documents/${scope.ownerId}/${scope.draftId}/`;

  return {
    rows,
    managedPhotos,
    install() {
      jest
        .mocked(observationStore.save)
        .mockImplementation(async (input: StoredObservation) => {
          const parsed = storedObservationSchema.parse(input);
          const key = rowKey(parsed.apiScope, parsed.ownerId, parsed.id);
          const existing = rows.get(key);
          rows.set(key, {
            order: existing?.order ?? ++sequence,
            record: parsed,
          });
        });

      jest
        .mocked(observationStore.list)
        .mockImplementation(async (apiScope, ownerId, targetLakeId) =>
          [...rows.values()]
            .filter(
              ({ record }) =>
                record.apiScope === apiScope &&
                record.ownerId === ownerId &&
                record.values.lakeId === targetLakeId,
            )
            .sort(
              (a, b) =>
                b.record.savedAt.localeCompare(a.record.savedAt) ||
                b.order - a.order,
            )
            .map(({ record }) => record),
        );

      jest
        .mocked(observationStore.latest)
        .mockImplementation(async (apiScope, ownerId, targetLakeId) => {
          const list = await observationStore.list(
            apiScope,
            ownerId,
            targetLakeId,
          );
          return list[0] ?? null;
        });

      jest
        .mocked(observationStore.remove)
        .mockImplementation(async (apiScope, ownerId, id) => {
          rows.delete(rowKey(apiScope, ownerId, id));
        });

      jest
        .mocked(photoPersistence.prepare)
        .mockImplementation(async (uri, scope) => {
          const prefix = managedPrefix(scope);
          if (uri.startsWith(prefix)) {
            return { uri, created: false };
          }
          const target = `${prefix}photo-${++photoCounter}.jpg`;
          managedPhotos.set(target, scope.draftId);
          return { uri: target, created: true };
        });

      jest
        .mocked(photoPersistence.removeCreated)
        .mockImplementation(async (uri) => {
          managedPhotos.delete(uri);
        });

      jest
        .mocked(photoPersistence.removeDraft)
        .mockImplementation(async (scope) => {
          const prefix = managedPrefix(scope);
          for (const uri of [...managedPhotos.keys()]) {
            if (uri.startsWith(prefix)) {
              managedPhotos.delete(uri);
            }
          }
        });
    },
  };
}

describe('AQU-336 / M3-13 offline capture, cold restart recovery, edit, and selective delete', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(useCurrentUser).mockReturnValue({
      user: { id: 'franco' },
      status: 'ready',
    } as ReturnType<typeof useCurrentUser>);
    jest.mocked(useLakeDetail).mockReturnValue({
      data: { id: lakeId, name: 'Panguipulli' },
      isPending: false,
      isError: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useLakeDetail>);
    jest
      .mocked(captureServices.cameraPermission)
      .mockResolvedValue({ granted: true, canAskAgain: true });
    jest.mocked(captureServices.captureLocation).mockResolvedValue({
      latitude: -39.64,
      longitude: -72.33,
      accuracy: 5,
      capturedAt: '2026-12-04T12:00:00Z',
    });
  });

  it('persists complete offline capture across simulated cold restart, updates without duplicating, preserves cancelled photo replacement, and deletes selectively', async () => {
    const persistence = createStatefulPersistence();
    persistence.install();

    jest
      .mocked(captureServices.takePhoto)
      .mockResolvedValueOnce({
        uri: 'file:///camera/capture-1.jpg',
        width: 800,
        height: 600,
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        uri: 'file:///camera/capture-2.jpg',
        width: 800,
        height: 600,
      });

    // 1. Open lake with catalog available/cached, then drop offline before capturing & saving
    const firstSession = await render(<ObservationScreen lakeId={lakeId} />);
    await screen.findByLabelText('Lago seleccionado: Panguipulli');

    jest.mocked(useLakeDetail).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('offline'),
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useLakeDetail>);
    await firstSession.rerender(<ObservationScreen lakeId={lakeId} />);
    expect(
      screen.getByText(
        'El catálogo del lago no está disponible. Puedes continuar editando tu borrador.',
      ),
    ).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText('Fecha y hora de la observación'),
      '2026-12-04 09:15',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Nota de terreno'),
      'QA336-VALIDADO',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Capturar ubicación' }),
    );
    await screen.findByText(
      'Latitud: -39.640000 · Longitud: -72.330000 · Precisión: 5.0 m',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tomar fotografía' }),
    );
    await screen.findByLabelText('Vista previa de la fotografía de terreno');

    await fireEvent.press(
      screen.getByRole('button', { name: 'Finalizar observación' }),
    );
    await screen.findByText('Guardado local · Pendiente de envío');
    expect(persistence.rows.size).toBe(1);
    const createdRecord = [...persistence.rows.values()][0]!.record;
    const firstPhotoUri = createdRecord.values.photoUri!;
    expect(firstPhotoUri).toMatch(
      new RegExp(
        `^file:///documents/franco/${createdRecord.id}/photo-1\\.jpg$`,
      ),
    );

    // 2. Cold restart simulation (unmount and fresh mount while still offline)
    await firstSession.unmount();

    await render(<ObservationScreen lakeId={lakeId} />);
    expect(await screen.findByDisplayValue('QA336-VALIDADO')).toBeTruthy();
    expect(screen.getByDisplayValue('2026-12-04 09:15')).toBeTruthy();
    expect(
      screen.getByLabelText('Lago seleccionado: Panguipulli'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Latitud: -39.640000 · Longitud: -72.330000 · Precisión: 5.0 m',
      ),
    ).toBeTruthy();
    expect(
      screen.getByLabelText('Vista previa de la fotografía de terreno').props
        .source.uri,
    ).toBe(firstPhotoUri);
    expect(
      screen.getByText('Guardado local · Pendiente de envío'),
    ).toBeTruthy();

    // 3. Cancel photo replacement (preserves original photo), then replace and edit without duplicating UUID
    await fireEvent.press(
      screen.getByRole('button', { name: 'Reemplazar fotografía' }),
    );
    await screen.findByText(
      'Captura cancelada. Conservamos la fotografía anterior y los demás campos.',
    );
    expect(
      screen.getByLabelText('Vista previa de la fotografía de terreno').props
        .source.uri,
    ).toBe(firstPhotoUri);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Reemplazar fotografía' }),
    );
    const replacedPhotoUri = screen.getByLabelText(
      'Vista previa de la fotografía de terreno',
    ).props.source.uri;
    expect(replacedPhotoUri).toBe('file:///camera/capture-2.jpg');

    await fireEvent.changeText(
      screen.getByLabelText('Nota de terreno'),
      'QA336-EDITADO',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Finalizar observación' }),
    );
    await screen.findByText('Guardado local · Pendiente de envío');
    expect(persistence.rows.size).toBe(1);
    const updatedRecord = [...persistence.rows.values()][0]!.record;
    expect(updatedRecord.id).toBe(createdRecord.id);
    expect(updatedRecord.values.note).toBe('QA336-EDITADO');
    expect(updatedRecord.values.photoUri).toMatch(
      new RegExp(
        `^file:///documents/franco/${createdRecord.id}/photo-2\\.jpg$`,
      ),
    );

    // 4. Create second draft, verify non-duplication list, cancel delete, then selectively delete only one
    await fireEvent.press(
      screen.getByRole('button', { name: 'Nuevo borrador' }),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Nota de terreno'),
      'QA336-CONTROL',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Guardar borrador local' }),
    );
    await screen.findByText('Guardado local · Pendiente de envío');
    expect(persistence.rows.size).toBe(2);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver borradores guardados' }),
    );
    expect(
      await screen.findAllByRole('button', { name: /Abrir borrador del/ }),
    ).toHaveLength(2);

    // Open first edited draft and test cancel + selective delete
    await fireEvent.press(
      screen.getByRole('button', { name: /QA336-EDITADO/ }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Eliminar borrador' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Conservar borrador' }),
    );
    expect(persistence.rows.size).toBe(2);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Eliminar borrador' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Confirmar eliminación' }),
    );
    await screen.findByText('Borrador y fotografías locales eliminados.');

    expect(persistence.rows.size).toBe(1);
    const remaining = [...persistence.rows.values()][0]!.record;
    expect(remaining.values.note).toBe('QA336-CONTROL');
    expect(
      [...persistence.managedPhotos.values()].every(
        (draft) => draft !== createdRecord.id,
      ),
    ).toBe(true);
  });
});
