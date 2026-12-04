import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ObservationScreen } from '../presentation/ObservationScreen';
import { useCurrentUser } from '../../auth/application/useCurrentUser';
import { useLakeDetail } from '../../lakes/application/useLakeDetail';
import { captureServices } from '../data/captureServices';
import { observationStore } from '../data/observationStore';
import { photoPersistence } from '../data/photoPersistence';

jest.mock('../../map/presentation/LakeMap', () => ({ LakeMap: () => null }));

jest.mock('../../auth/application/useCurrentUser');
jest.mock('../data/captureServices', () => ({
  captureServices: {
    cameraPermission: jest.fn(),
    takePhoto: jest.fn(),
    captureLocation: jest.fn(),
  },
}));
jest.mock('../data/photoPersistence', () => ({
  photoPersistence: {
    prepare: jest.fn(),
    removeCreated: jest.fn(),
    removeDraft: jest.fn(),
  },
}));
jest.mock('../../lakes/application/useLakeDetail');
jest.mock('../data/observationStore', () => ({
  observationStore: {
    durability: 'device',
    latest: jest.fn(),
    save: jest.fn(),
    list: jest.fn(),
    remove: jest.fn(),
  },
}));
jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
}));
const lakeId = '11111111-1111-4111-8111-111111111111';
beforeEach(() => {
  jest
    .mocked(useCurrentUser)
    .mockReturnValue({ user: { id: 'franco' }, status: 'ready' } as ReturnType<
      typeof useCurrentUser
    >);
  jest.mocked(useLakeDetail).mockReturnValue({
    data: { name: 'Panguipulli' },
    isPending: false,
    isError: false,
  } as ReturnType<typeof useLakeDetail>);
  jest.mocked(observationStore.latest).mockReset().mockResolvedValue(null);
  jest.mocked(observationStore.save).mockReset().mockResolvedValue();
  jest.mocked(observationStore.list).mockReset().mockResolvedValue([]);
  jest.mocked(observationStore.remove).mockReset().mockResolvedValue();
  jest.mocked(photoPersistence.prepare).mockReset();
  jest.mocked(photoPersistence.removeCreated).mockReset().mockResolvedValue();
  jest.mocked(photoPersistence.removeDraft).mockReset().mockResolvedValue();
  jest.mocked(captureServices.cameraPermission).mockReset();
  jest.mocked(captureServices.takePhoto).mockReset();
  jest.mocked(captureServices.captureLocation).mockReset();
});

const recovered = {
  version: 1 as const,
  id: lakeId,
  ownerId: 'franco',
  apiScope: 'test',
  values: {
    lakeId,
    observedAt: '2026-10-14T12:00:00Z',
    note: 'Nota recuperada',
    photoUri: 'file:///documents/persisted.jpg',
    location: null,
  },
  savedAt: '2026-10-14T12:01:00Z',
  status: 'pending_send' as const,
};
it('recovers saved fields without catalog connectivity and reports a missing photo as replaceable', async () => {
  jest.mocked(observationStore.latest).mockResolvedValue(recovered);
  jest.mocked(useLakeDetail).mockReturnValue({
    data: undefined,
    isError: true,
    isPending: false,
    error: new Error('offline'),
  } as ReturnType<typeof useLakeDetail>);
  await render(<ObservationScreen lakeId={lakeId} />);
  expect(await screen.findByDisplayValue('Nota recuperada')).toBeTruthy();
  expect(
    screen.getByLabelText(
      'Lago seleccionado: Nombre no disponible sin conexión',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(lakeId)).toBeNull();
  await fireEvent(
    screen.getByLabelText('Vista previa de la fotografía de terreno'),
    'error',
  );
  expect(screen.getByText(/La fotografía no está disponible/)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Reemplazar fotografía' }),
  ).toBeTruthy();
});
it('lists own saved drafts, selects one and starts a separate UUID for a new draft', async () => {
  jest.mocked(observationStore.list).mockResolvedValue([recovered]);
  await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver borradores guardados' }),
  );
  await fireEvent.press(
    await screen.findByRole('button', { name: /Abrir borrador del/ }),
  );
  expect(screen.getByDisplayValue('Nota recuperada')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Nuevo borrador' }));
  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Nueva nota',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  expect(jest.mocked(observationStore.save).mock.calls.at(-1)![0].id).not.toBe(
    recovered.id,
  );
});
it('requires confirmation to delete, preserves the record on cancellation and allows retry after failure', async () => {
  jest.mocked(observationStore.latest).mockResolvedValue(recovered);
  await render(<ObservationScreen lakeId={lakeId} />);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Eliminar borrador' }),
  );
  expect(observationStore.remove).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Conservar borrador' }),
  );
  expect(screen.getByDisplayValue('Nota recuperada')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Eliminar borrador' }),
  );
  jest
    .mocked(photoPersistence.removeDraft)
    .mockRejectedValueOnce(new Error('filesystem'));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Confirmar eliminación' }),
  );
  await screen.findByText(/No pudimos terminar de eliminar/);
  expect(observationStore.remove).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Confirmar eliminación' }),
  );
  await screen.findByText('Borrador y fotografías locales eliminados.');
  expect(observationStore.remove).toHaveBeenCalledWith(
    expect.any(String),
    'franco',
    lakeId,
  );
  expect(screen.queryByDisplayValue('Nota recuperada')).toBeNull();
});
it('keeps the same UUID across saves and associates it with the actual owner and lake', async () => {
  await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Primera nota',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Segunda nota',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  const [first, second] = jest
    .mocked(observationStore.save)
    .mock.calls.map(([value]) => value);
  expect(second.id).toBe(first.id);
  expect(second).toMatchObject({
    ownerId: 'franco',
    lakeName: 'Panguipulli',
    values: { lakeId, note: 'Segunda nota' },
    status: 'pending_send',
  });
});
it('does not open storage or the form for an invalid lake', async () => {
  await render(<ObservationScreen lakeId="invalid" />);
  expect(screen.getByText('El enlace del lago no es válido.')).toBeTruthy();
  expect(observationStore.latest).not.toHaveBeenCalled();
});
it('keeps unsaved edits and pending local state across catalog failure and reconnect', async () => {
  const online = jest.mocked(useLakeDetail).getMockImplementation()!(lakeId);
  const view = await render(<ObservationScreen lakeId={lakeId} />);
  const note = await screen.findByLabelText('Nota de terreno');
  await fireEvent.changeText(note, 'Conservar la nota sin conexión');
  jest.mocked(useLakeDetail).mockReturnValue({
    ...online,
    data: undefined,
    isError: true,
    error: new Error('offline'),
  } as ReturnType<typeof useLakeDetail>);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  expect(
    screen.getByDisplayValue('Conservar la nota sin conexión'),
  ).toBeTruthy();
  expect(screen.getByText('En edición · Cambios sin guardar')).toBeTruthy();
  expect(observationStore.save).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  jest.mocked(useLakeDetail).mockReturnValue(online);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  expect(
    screen.getByDisplayValue('Conservar la nota sin conexión'),
  ).toBeTruthy();
  expect(screen.getByText('Guardado local · Pendiente de envío')).toBeTruthy();
  expect(
    screen.getByText(
      'Captura incompleta · Faltan fotografía disponible y ubicación.',
    ),
  ).toBeTruthy();
  expect(observationStore.save).toHaveBeenCalledTimes(1);
});
it('blocks overwrite after recovery failure and permits an explicit retry', async () => {
  jest
    .mocked(observationStore.latest)
    .mockRejectedValueOnce(new Error('corrupt storage'));
  await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByText(
    'No pudimos recuperar tu borrador. Reintenta para evitar sobrescribir lo guardado.',
  );
  expect(screen.queryByLabelText('Nota de terreno')).toBeNull();
  await fireEvent.press(screen.getByText('Reintentar'));
  expect(await screen.findByLabelText('Nota de terreno')).toBeTruthy();
});
it.each([
  { isError: true, isPending: false, error: new Error('offline') },
  { isError: false, isPending: true, error: null },
] as const)(
  'retries failed local recovery while the catalog is unavailable (%o)',
  async (catalogState) => {
    const refetch = jest.fn();
    jest.mocked(useLakeDetail).mockReturnValue({
      ...jest.mocked(useLakeDetail)(lakeId),
      ...catalogState,
      data: undefined,
      refetch,
    } as ReturnType<typeof useLakeDetail>);
    jest
      .mocked(observationStore.latest)
      .mockRejectedValueOnce(new Error('corrupt storage'))
      .mockResolvedValueOnce(recovered);

    await render(<ObservationScreen lakeId={lakeId} />);
    await screen.findByText(/No pudimos recuperar tu borrador/);
    expect(screen.queryByLabelText('Nota de terreno')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByDisplayValue(recovered.values.note)).toBeTruthy();
    expect(refetch).not.toHaveBeenCalled();
    expect(observationStore.save).not.toHaveBeenCalled();
  },
);
it('does not display the previous account form while the new account is loading', async () => {
  const view = await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Nota privada',
  );
  jest
    .mocked(useCurrentUser)
    .mockReturnValue({ user: { id: 'other' }, status: 'ready' } as ReturnType<
      typeof useCurrentUser
    >);
  jest.mocked(observationStore.latest).mockReturnValue(new Promise(() => {}));
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  expect(screen.queryByLabelText('Nota de terreno')).toBeNull();
  expect(screen.getByText('Preparando observación…')).toBeTruthy();
});
it('hides notes and photo references on account switch and recovers them when the owner returns', async () => {
  jest
    .mocked(observationStore.latest)
    .mockResolvedValueOnce(recovered)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(recovered);
  const view = await render(<ObservationScreen lakeId={lakeId} />);
  expect(await screen.findByDisplayValue('Nota recuperada')).toBeTruthy();
  jest
    .mocked(useCurrentUser)
    .mockReturnValue({ user: { id: 'other' }, status: 'ready' } as ReturnType<
      typeof useCurrentUser
    >);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  expect(screen.queryByDisplayValue('Nota recuperada')).toBeNull();
  expect(
    screen.queryByLabelText('Vista previa de la fotografía de terreno'),
  ).toBeNull();
  jest
    .mocked(useCurrentUser)
    .mockReturnValue({ user: { id: 'franco' }, status: 'ready' } as ReturnType<
      typeof useCurrentUser
    >);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  expect(await screen.findByDisplayValue('Nota recuperada')).toBeTruthy();
  expect(
    screen.getByLabelText('Vista previa de la fotografía de terreno'),
  ).toBeTruthy();
});
it('does not commit a prepared photograph after its editing session has ended', async () => {
  const record = {
    version: 1 as const,
    id: lakeId,
    ownerId: 'franco',
    apiScope: 'test',
    values: {
      lakeId,
      observedAt: '2026-10-14T12:00:00Z',
      note: 'Original',
      photoUri: 'file:///camera/photo.jpg',
      location: null,
    },
    savedAt: '2026-10-14T12:01:00Z',
    status: 'pending_send' as const,
  };
  jest.mocked(observationStore.latest).mockResolvedValueOnce(record);
  let finish!: (value: { uri: string; created: boolean }) => void;
  jest.mocked(photoPersistence.prepare).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  jest.mocked(photoPersistence.removeCreated).mockResolvedValue();
  const view = await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Editada',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await view.unmount();
  await act(async () =>
    finish({ uri: 'file:///documents/new.jpg', created: true }),
  );
  expect(observationStore.save).not.toHaveBeenCalled();
  expect(photoPersistence.removeCreated).toHaveBeenCalledWith(
    'file:///documents/new.jpg',
    expect.objectContaining({ ownerId: 'franco', draftId: lakeId }),
  );
});

it('uses the stored lake name on a cold offline launch and refreshes it on the next save', async () => {
  const online = jest.mocked(useLakeDetail).getMockImplementation()!(lakeId);
  jest.mocked(observationStore.latest).mockResolvedValue({
    ...recovered,
    lakeName: 'Panguipulli guardado',
    values: { ...recovered.values, photoUri: null },
  });
  jest.mocked(useLakeDetail).mockReturnValue({
    ...online,
    data: undefined,
    isError: true,
    error: new Error('offline'),
  } as ReturnType<typeof useLakeDetail>);

  const view = await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Lago seleccionado: Panguipulli guardado');

  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Edición sin red',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  expect(observationStore.save).toHaveBeenLastCalledWith(
    expect.objectContaining({ lakeName: 'Panguipulli guardado' }),
  );

  jest.mocked(useLakeDetail).mockReturnValue(online);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Lago seleccionado: Panguipulli');

  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Edición con red',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  expect(observationStore.save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: recovered.id,
      lakeName: 'Panguipulli',
      values: expect.objectContaining({ lakeId, note: 'Edición con red' }),
    }),
  );
});

it('replaces a missing photo on a recovered draft while preserving fields, location and UUID', async () => {
  const recoveredWithLocation = {
    ...recovered,
    values: {
      ...recovered.values,
      note: 'Nota recuperada con foto faltante (sintético)',
      location: {
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-10-14T12:00:00Z',
      },
    },
  };
  jest
    .mocked(observationStore.latest)
    .mockResolvedValueOnce(recoveredWithLocation);
  jest.mocked(captureServices.cameraPermission).mockResolvedValueOnce({
    granted: true,
    canAskAgain: true,
  });
  jest.mocked(captureServices.takePhoto).mockResolvedValueOnce({
    uri: 'file:///camera/replacement-qa.jpg',
    width: 640,
    height: 480,
  });
  jest.mocked(photoPersistence.prepare).mockResolvedValueOnce({
    uri: 'file:///documents/observation-photos-v1/franco/replacement-qa.jpg',
    created: true,
  });

  await render(<ObservationScreen lakeId={lakeId} />);
  expect(
    await screen.findByDisplayValue(
      'Nota recuperada con foto faltante (sintético)',
    ),
  ).toBeTruthy();
  const date = screen.getByLabelText('Fecha y hora de la observación').props
    .value;

  await fireEvent(
    screen.getByLabelText('Vista previa de la fotografía de terreno'),
    'error',
  );
  expect(screen.getByText(/La fotografía no está disponible/)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Finalizar observación' }),
  ).toBeDisabled();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Reemplazar fotografía' }),
  );
  expect(
    screen.getByLabelText('Vista previa de la fotografía de terreno').props
      .source.uri,
  ).toBe('file:///camera/replacement-qa.jpg');
  expect(
    screen.getByRole('button', { name: 'Finalizar observación' }),
  ).toBeEnabled();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Finalizar observación' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  expect(
    screen.getByLabelText('Fecha y hora de la observación').props.value,
  ).toBe(date);
  expect(
    jest.mocked(observationStore.save).mock.calls.at(-1)![0],
  ).toMatchObject({
    id: recoveredWithLocation.id,
    ownerId: 'franco',
    status: 'pending_send',
    values: {
      lakeId,
      note: 'Nota recuperada con foto faltante (sintético)',
      photoUri:
        'file:///documents/observation-photos-v1/franco/replacement-qa.jpg',
      location: recoveredWithLocation.values.location,
    },
  });
});

it('preserves unsaved fields, photo, location and UUID when lake data refreshes mid-edit after reconnection', async () => {
  const recoveredComplete = {
    ...recovered,
    values: {
      ...recovered.values,
      location: {
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-10-14T12:00:00Z',
      },
    },
  };
  jest.mocked(observationStore.latest).mockResolvedValue(recoveredComplete);
  jest.mocked(photoPersistence.prepare).mockResolvedValue({
    uri: recoveredComplete.values.photoUri!,
    created: false,
  });
  jest.mocked(useLakeDetail).mockReturnValue({
    data: undefined,
    isError: true,
    isPending: false,
    error: new Error('offline'),
  } as ReturnType<typeof useLakeDetail>);

  const view = await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByDisplayValue('Nota recuperada');
  const date = screen.getByLabelText('Fecha y hora de la observación').props
    .value;

  await fireEvent.changeText(
    screen.getByLabelText('Nota de terreno'),
    'Edición durante desconexión (sintético)',
  );
  expect(screen.getByText('En edición · Cambios sin guardar')).toBeTruthy();

  jest.mocked(useLakeDetail).mockReturnValue({
    data: { name: 'Panguipulli actualizado' },
    isError: false,
    isPending: false,
  } as ReturnType<typeof useLakeDetail>);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);

  expect(
    screen.getByDisplayValue('Edición durante desconexión (sintético)'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Fecha y hora de la observación').props.value,
  ).toBe(date);
  expect(
    screen.getByLabelText('Vista previa de la fotografía de terreno').props
      .source.uri,
  ).toBe(recoveredComplete.values.photoUri);
  expect(screen.getByText(/Precisión: 5.0 m/)).toBeTruthy();
  expect(screen.getByText('En edición · Cambios sin guardar')).toBeTruthy();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Guardar borrador local' }),
  );
  await screen.findByText('Guardado local · Pendiente de envío');
  expect(
    jest.mocked(observationStore.save).mock.calls.at(-1)![0],
  ).toMatchObject({
    id: recoveredComplete.id,
    lakeName: 'Panguipulli actualizado',
    status: 'pending_send',
    values: {
      lakeId,
      note: 'Edición durante desconexión (sintético)',
      photoUri: recoveredComplete.values.photoUri,
      location: recoveredComplete.values.location,
    },
  });
});

it('isolates listed drafts across account switches and restores the owner list on return', async () => {
  const secondDraft = {
    ...recovered,
    id: '22222222-2222-4222-8222-222222222222',
    savedAt: '2026-10-14T13:01:00Z',
    values: { ...recovered.values, note: 'Segundo borrador de cuenta A' },
  };
  jest
    .mocked(observationStore.latest)
    .mockImplementation(async (_api, uid) =>
      uid === 'account-a' ? secondDraft : null,
    );
  jest
    .mocked(observationStore.list)
    .mockImplementation(async (_api, uid) =>
      uid === 'account-a' ? [secondDraft, recovered] : [],
    );

  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'account-a' },
    status: 'ready',
  } as ReturnType<typeof useCurrentUser>);
  const view = await render(<ObservationScreen lakeId={lakeId} />);
  await screen.findByDisplayValue('Segundo borrador de cuenta A');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver borradores guardados' }),
  );
  expect(
    await screen.findAllByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveLength(2);

  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'account-b' },
    status: 'ready',
  } as ReturnType<typeof useCurrentUser>);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  await screen.findByLabelText('Nota de terreno');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver borradores guardados' }),
  );
  expect(
    await screen.findByText('No tienes borradores guardados en este lago.'),
  ).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: /Abrir borrador del/ }),
  ).toBeNull();

  jest.mocked(useCurrentUser).mockReturnValue({
    user: { id: 'account-a' },
    status: 'ready',
  } as ReturnType<typeof useCurrentUser>);
  await view.rerender(<ObservationScreen lakeId={lakeId} />);
  await screen.findByDisplayValue('Segundo borrador de cuenta A');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ver borradores guardados' }),
  );
  expect(
    await screen.findAllByRole('button', { name: /Abrir borrador del/ }),
  ).toHaveLength(2);
});
