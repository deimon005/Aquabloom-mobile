import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createDraftStore,
  createSessionDraftStore,
} from '../src/features/observations/data/draftStore.ts';
import { saveObservation } from '../src/features/observations/application/saveObservation.ts';
import { deleteObservation } from '../src/features/observations/application/deleteObservation.ts';

const parse = (value) => value;
const record = (overrides = {}) => ({
  version: 1,
  id: '11111111-1111-4111-8111-111111111111',
  ownerId: 'franco',
  apiScope: 'api-a',
  values: {
    lakeId: '22222222-2222-4222-8222-222222222222',
    observedAt: '2026-10-07T12:00:00Z',
    note: 'Nota inicial',
    location: null,
    photoUri: null,
  },
  savedAt: '2026-10-07T12:01:00Z',
  status: 'pending_send',
  ...overrides,
});
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'aquabloom-observation-test-'));
  const filename = join(directory, 'drafts.db');
  let database = new DatabaseSync(filename);
  const adapter = {
    async execAsync(sql) {
      database.exec(sql);
    },
    async runAsync(sql, ...params) {
      return database.prepare(sql).run(...params);
    },
    async getFirstAsync(sql, ...params) {
      return database.prepare(sql).get(...params) ?? null;
    },
    async getAllAsync(sql, ...params) {
      return database.prepare(sql).all(...params);
    },
  };
  t.after(() => {
    database.close();
    rmSync(directory, { recursive: true });
  });
  return {
    directory,
    adapter,
    store: createDraftStore(async () => adapter, parse),
    reopen() {
      database.close();
      database = new DatabaseSync(filename);
      return createDraftStore(async () => adapter, parse);
    },
  };
}
test('recovers the same pending draft after closing and reopening SQLite', async (t) => {
  const f = fixture(t);
  const input = record({ lakeName: 'Panguipulli' });
  await f.store.save(input);
  assert.deepEqual(
    await f.reopen().latest(input.apiScope, input.ownerId, input.values.lakeId),
    input,
  );
});

test('migrates a v1 draft transactionally, preserves payload and existing catalog cache', async (t) => {
  const f = fixture(t);
  const input = record({
    values: {
      ...record().values,
      observedAt: '2026-10-14T09:00:00-03:00',
      photoUri: 'file:///documents/old.jpg',
      location: {
        latitude: -39.6,
        longitude: -72.3,
        accuracy: 4,
        capturedAt: '2026-10-14T12:00:00Z',
      },
    },
  });
  await f.adapter
    .execAsync(`CREATE TABLE observation_form_drafts (api_scope TEXT NOT NULL, owner_id TEXT NOT NULL, id TEXT NOT NULL, lake_id TEXT NOT NULL, payload TEXT NOT NULL, saved_at TEXT NOT NULL, PRIMARY KEY (api_scope, owner_id, id));
    CREATE TABLE catalog_cache (payload TEXT); INSERT INTO catalog_cache VALUES ('catalog preserved'); PRAGMA user_version = 1;`);
  await f.adapter.runAsync(
    'INSERT INTO observation_form_drafts VALUES (?, ?, ?, ?, ?, ?)',
    input.apiScope,
    input.ownerId,
    input.id,
    input.values.lakeId,
    JSON.stringify(input),
    input.savedAt,
  );
  assert.deepEqual(
    await f.store.latest(input.apiScope, input.ownerId, input.values.lakeId),
    input,
  );
  const row = await f.adapter.getFirstAsync(
    'SELECT * FROM observation_form_drafts',
  );
  assert.equal(row.observed_at, '2026-10-14T12:00:00.000Z');
  assert.equal(row.latitude, -39.6);
  assert.equal(row.longitude, -72.3);
  assert.equal(row.accuracy, 4);
  assert.equal(row.note, input.values.note);
  assert.equal(row.photo_uri, input.values.photoUri);
  assert.equal(row.local_status, 'pending_send');
  assert.equal(
    (await f.adapter.getFirstAsync('PRAGMA user_version')).user_version,
    2,
  );
  assert.equal(
    (await f.adapter.getFirstAsync('SELECT payload FROM catalog_cache'))
      .payload,
    'catalog preserved',
  );
  assert.deepEqual(
    await f.reopen().list(input.apiScope, input.ownerId, input.values.lakeId),
    [input],
  );
});

test('failed migration rolls back columns and version without destroying the old draft', async (t) => {
  const f = fixture(t);
  await f.adapter
    .execAsync(`CREATE TABLE observation_form_drafts (api_scope TEXT NOT NULL, owner_id TEXT NOT NULL, id TEXT NOT NULL, lake_id TEXT NOT NULL, payload TEXT NOT NULL, saved_at TEXT NOT NULL, PRIMARY KEY (api_scope, owner_id, id));
    INSERT INTO observation_form_drafts VALUES ('a','b','c','d','{broken','date'); PRAGMA user_version = 1;`);
  await assert.rejects(f.store.latest('a', 'b', 'd'), /malformed JSON/);
  assert.equal(
    (await f.adapter.getFirstAsync('PRAGMA user_version')).user_version,
    1,
  );
  assert.equal(
    (
      await f.adapter.getFirstAsync(
        'SELECT payload FROM observation_form_drafts',
      )
    ).payload,
    '{broken',
  );
  assert.equal(
    (
      await f.adapter.getAllAsync('PRAGMA table_info(observation_form_drafts)')
    ).some((column) => column.name === 'observed_at'),
    false,
  );
});

test('lists all own drafts after restart and deletes only the selected owner/API/UUID', async (t) => {
  const f = fixture(t);
  const first = record();
  const second = record({
    id: '33333333-3333-4333-8333-333333333333',
    savedAt: '2026-10-14T12:00:00Z',
  });
  await f.store.save(first);
  await f.store.save(second);
  await f.store.save(
    record({
      id: '44444444-4444-4444-8444-444444444444',
      values: {
        ...record().values,
        lakeId: '55555555-5555-4555-8555-555555555555',
      },
    }),
  );
  await f.store.save(record({ ownerId: 'other' }));
  await f.store.save(record({ apiScope: 'other-api' }));
  const reopened = f.reopen();
  assert.deepEqual(
    await reopened.list(first.apiScope, first.ownerId, first.values.lakeId),
    [second, first],
  );
  assert.equal(
    (
      await reopened.list(
        first.apiScope,
        first.ownerId,
        '55555555-5555-4555-8555-555555555555',
      )
    ).length,
    1,
  );
  assert.deepEqual(
    await reopened.list(first.apiScope, 'signed-out', first.values.lakeId),
    [],
  );
  await reopened.remove(first.apiScope, first.ownerId, first.id);
  await reopened.remove(first.apiScope, first.ownerId, first.id);
  assert.deepEqual(
    await reopened.list(first.apiScope, first.ownerId, first.values.lakeId),
    [second],
  );
  assert.equal(
    (await reopened.latest(first.apiScope, 'other', first.values.lakeId))
      .ownerId,
    'other',
  );
  assert.equal(
    (await reopened.latest('other-api', first.ownerId, first.values.lakeId))
      .apiScope,
    'other-api',
  );
});

test('offline capture with a real photo survives SQLite restart and deletes only its managed directory', async (t) => {
  const f = fixture(t);
  const temporary = join(f.directory, 'camera.jpg');
  writeFileSync(temporary, 'photo fixture bytes');
  const scopeDirectory = (scope) =>
    join(f.directory, 'documents', scope.ownerId, scope.draftId);
  const photos = {
    async prepare(uri, scope) {
      const dir = scopeDirectory(scope);
      mkdirSync(dir, { recursive: true });
      const target = join(dir, 'photo.jpg');
      if (fileURLToPath(uri) === target) return { uri, created: false };
      copyFileSync(fileURLToPath(uri), target);
      return { uri: pathToFileURL(target).href, created: true };
    },
    async removeCreated(uri) {
      rmSync(fileURLToPath(uri));
    },
    async removeDraft(scope) {
      rmSync(scopeDirectory(scope), { recursive: true, force: true });
    },
  };
  const input = record({
    values: {
      ...record().values,
      photoUri: pathToFileURL(temporary).href,
      location: {
        latitude: -39.6,
        longitude: -72.3,
        accuracy: 5,
        capturedAt: '2026-10-14T12:00:00Z',
      },
    },
  });
  const saved = await saveObservation(input, f.store, photos);
  await saveObservation(saved, f.store, photos);
  await saveObservation({ ...input, ownerId: 'other' }, f.store, photos);
  rmSync(temporary);
  const reopened = f.reopen();
  const recovered = await reopened.latest(
    saved.apiScope,
    saved.ownerId,
    saved.values.lakeId,
  );
  assert.deepEqual(recovered, saved);
  assert.equal(
    readFileSync(fileURLToPath(recovered.values.photoUri), 'utf8'),
    'photo fixture bytes',
  );
  assert.equal(
    (await reopened.list(saved.apiScope, saved.ownerId, saved.values.lakeId))
      .length,
    1,
  );
  const other = await reopened.latest(
    saved.apiScope,
    'other',
    saved.values.lakeId,
  );
  await deleteObservation(
    { apiScope: saved.apiScope, ownerId: saved.ownerId, draftId: saved.id },
    reopened,
    photos,
  );
  assert.equal(
    await reopened.latest(saved.apiScope, saved.ownerId, saved.values.lakeId),
    null,
  );
  assert.equal(existsSync(fileURLToPath(saved.values.photoUri)), false);
  assert.equal(existsSync(fileURLToPath(other.values.photoUri)), true);
});

test('session adapter supports multiple scoped drafts and selected deletion', async () => {
  const store = createSessionDraftStore(parse);
  await store.save(record());
  await store.save(record({ ownerId: 'other' }));
  await store.remove('other-api', record().ownerId, record().id);
  assert.equal(
    (
      await store.list(
        record().apiScope,
        record().ownerId,
        record().values.lakeId,
      )
    ).length,
    1,
  );
  await store.remove(record().apiScope, record().ownerId, record().id);
  assert.deepEqual(
    await store.list(
      record().apiScope,
      record().ownerId,
      record().values.lakeId,
    ),
    [],
  );
  assert.equal(
    (await store.list(record().apiScope, 'other', record().values.lakeId))
      .length,
    1,
  );
});
test('persists complete capture fields and the durable photo reference after reopening SQLite', async (t) => {
  const f = fixture(t);
  const input = record({
    values: {
      ...record().values,
      photoUri: 'file:///camera/temp.jpg',
      location: {
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 5,
        capturedAt: '2026-10-14T12:00:00Z',
      },
    },
  });
  const photos = {
    async prepare() {
      return { uri: 'file:///documents/managed.jpg', created: true };
    },
    async removeCreated() {
      assert.fail('successful save must not remove its photo');
    },
  };
  const saved = await saveObservation(input, f.store, photos);
  const recovered = await f
    .reopen()
    .latest(input.apiScope, input.ownerId, input.values.lakeId);
  assert.deepEqual(recovered, saved);
  assert.equal(recovered.values.photoUri, 'file:///documents/managed.jpg');
  assert.equal(recovered.status, 'pending_send');
});
test('a failed photo preparation preserves the preceding SQLite draft and its photograph', async (t) => {
  const f = fixture(t);
  const previous = record({
    values: { ...record().values, photoUri: 'file:///documents/old.jpg' },
  });
  await f.store.save(previous);
  const changed = record({
    values: {
      ...previous.values,
      photoUri: 'file:///camera/missing.jpg',
      note: 'Unsaved change',
    },
  });
  await assert.rejects(
    saveObservation(changed, f.store, {
      async prepare() {
        throw new Error('source missing');
      },
      async removeCreated() {
        assert.fail('nothing was copied');
      },
    }),
    /source missing/,
  );
  assert.deepEqual(
    await f
      .reopen()
      .latest(previous.apiScope, previous.ownerId, previous.values.lakeId),
    previous,
  );
});
test('updates a UUID without duplicating it and binds the note safely', async (t) => {
  const f = fixture(t);
  await f.store.save(record());
  const updated = record({
    values: {
      ...record().values,
      note: "'); DROP TABLE observation_form_drafts;--",
    },
  });
  await f.store.save(updated);
  assert.deepEqual(
    await f.store.latest(
      updated.apiScope,
      updated.ownerId,
      updated.values.lakeId,
    ),
    updated,
  );
  assert.equal(
    (
      await f.adapter.getFirstAsync(
        'SELECT count(*) AS count FROM observation_form_drafts',
      )
    ).count,
    1,
  );
});
test('isolates user, API environment and lake while preserving other owners records', async (t) => {
  const { store } = fixture(t);
  const input = record();
  await store.save(input);
  assert.equal(
    await store.latest(input.apiScope, 'other', input.values.lakeId),
    null,
  );
  assert.equal(
    await store.latest('other-api', input.ownerId, input.values.lakeId),
    null,
  );
  assert.equal(
    await store.latest(input.apiScope, input.ownerId, 'other-lake'),
    null,
  );
  await store.save(record({ ownerId: 'other' }));
  assert.equal(
    (await store.latest(input.apiScope, input.ownerId, input.values.lakeId))
      .ownerId,
    'franco',
  );
});
test('does not overwrite or silently discard malformed stored content', async (t) => {
  const f = fixture(t);
  const input = record();
  await f.store.save(input);
  await f.adapter.runAsync(
    'UPDATE observation_form_drafts SET payload = ?',
    '{broken',
  );
  await assert.rejects(
    f.store.latest(input.apiScope, input.ownerId, input.values.lakeId),
    SyntaxError,
  );
  assert.equal(
    (
      await f.adapter.getFirstAsync(
        'SELECT count(*) AS count FROM observation_form_drafts',
      )
    ).count,
    1,
  );
});
test('rejects a payload that claims another owner despite the scoped row', async (t) => {
  const f = fixture(t);
  const input = record();
  await f.store.save(input);
  await f.adapter.runAsync(
    'UPDATE observation_form_drafts SET payload = ?',
    JSON.stringify(record({ ownerId: 'other' })),
  );
  await assert.rejects(
    f.store.latest(input.apiScope, input.ownerId, input.values.lakeId),
    /contexto/,
  );
});
test('retries opening storage after failure and does not downgrade a newer schema', async (t) => {
  const f = fixture(t);
  let attempts = 0;
  const store = createDraftStore(async () => {
    if (++attempts === 1) throw new Error('disk unavailable');
    return f.adapter;
  }, parse);
  await assert.rejects(store.save(record()), /disk unavailable/);
  await store.save(record());
  await f.adapter.execAsync('PRAGMA user_version = 3');
  await assert.rejects(f.reopen().save(record()), /no compatible/);
  assert.equal(
    (await f.adapter.getFirstAsync('PRAGMA user_version')).user_version,
    3,
  );
});
test('browser adapter declares session storage and isolates identities', async () => {
  const store = createSessionDraftStore(parse);
  const input = record();
  await store.save(input);
  assert.equal(store.durability, 'session');
  assert.equal(
    await store.latest(input.apiScope, 'other', input.values.lakeId),
    null,
  );
  assert.deepEqual(
    await store.latest(input.apiScope, input.ownerId, input.values.lakeId),
    input,
  );
  assert.equal(
    await createSessionDraftStore(parse).latest(
      input.apiScope,
      input.ownerId,
      input.values.lakeId,
    ),
    null,
  );
});

function managedPhotoFixture(directory) {
  let sequence = 0;
  const scopeDirectory = (scope) =>
    join(directory, 'documents', scope.apiScope, scope.ownerId, scope.draftId);
  return {
    scopeDirectory,
    async prepare(uri, scope) {
      const dir = scopeDirectory(scope);
      const sourcePath = fileURLToPath(uri);
      if (sourcePath.startsWith(dir)) return { uri, created: false };
      mkdirSync(dir, { recursive: true });
      const target = join(dir, `photo-${++sequence}.jpg`);
      copyFileSync(sourcePath, target);
      return { uri: pathToFileURL(target).href, created: true };
    },
    async removeCreated(uri) {
      rmSync(fileURLToPath(uri), { force: true });
    },
    async removeDraft(scope) {
      rmSync(scopeDirectory(scope), { recursive: true, force: true });
    },
  };
}

test('AQU-326/AQU-349: missing managed photo recovers fields and permits replacement without changing UUID', async (t) => {
  const f = fixture(t);
  const photos = managedPhotoFixture(f.directory);
  const originalSource = join(f.directory, 'synthetic-camera-1.jpg');
  const replacementSource = join(f.directory, 'synthetic-camera-2.jpg');
  writeFileSync(originalSource, 'synthetic-photo-bytes-v1');
  writeFileSync(replacementSource, 'synthetic-photo-bytes-v2');

  const initial = record({
    ownerId: 'qa-account-a',
    values: {
      ...record().values,
      note: 'Borrador sintético con foto faltante',
      photoUri: pathToFileURL(originalSource).href,
      location: {
        latitude: -39.64,
        longitude: -72.33,
        accuracy: 4.5,
        capturedAt: '2026-11-29T15:00:00Z',
      },
    },
  });
  const saved = await saveObservation(initial, f.store, photos);
  rmSync(fileURLToPath(saved.values.photoUri));
  assert.equal(existsSync(fileURLToPath(saved.values.photoUri)), false);

  const reopened = f.reopen();
  const recovered = await reopened.latest(
    saved.apiScope,
    saved.ownerId,
    saved.values.lakeId,
  );
  assert.deepEqual(recovered, saved);

  const replaced = await saveObservation(
    {
      ...recovered,
      savedAt: '2026-11-29T15:10:00Z',
      values: {
        ...recovered.values,
        photoUri: pathToFileURL(replacementSource).href,
      },
    },
    reopened,
    photos,
  );
  assert.equal(replaced.id, saved.id);
  const afterReplace = await f
    .reopen()
    .list(saved.apiScope, saved.ownerId, saved.values.lakeId);
  assert.equal(afterReplace.length, 1);
  assert.equal(afterReplace[0].id, saved.id);
  assert.equal(afterReplace[0].values.note, initial.values.note);
  assert.deepEqual(afterReplace[0].values.location, initial.values.location);
  assert.equal(
    readFileSync(fileURLToPath(afterReplace[0].values.photoUri), 'utf8'),
    'synthetic-photo-bytes-v2',
  );
});

test('AQU-328/AQU-349: selective edit preserves UUID and selective delete removes only the chosen draft and its photos', async (t) => {
  const f = fixture(t);
  const photos = managedPhotoFixture(f.directory);
  const photoA1 = join(f.directory, 'synthetic-a1.jpg');
  const photoA2 = join(f.directory, 'synthetic-a2.jpg');
  const photoB = join(f.directory, 'synthetic-b.jpg');
  writeFileSync(photoA1, 'synthetic-draft-a-photo-1');
  writeFileSync(photoA2, 'synthetic-draft-a-photo-2');
  writeFileSync(photoB, 'synthetic-draft-b-photo');

  const draftA = await saveObservation(
    record({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      ownerId: 'qa-account-a',
      values: {
        ...record().values,
        note: 'Borrador sintético A inicial',
        photoUri: pathToFileURL(photoA1).href,
      },
    }),
    f.store,
    photos,
  );
  const draftB = await saveObservation(
    record({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      ownerId: 'qa-account-a',
      savedAt: '2026-10-07T12:05:00Z',
      values: {
        ...record().values,
        note: 'Borrador sintético B conservado',
        photoUri: pathToFileURL(photoB).href,
      },
    }),
    f.store,
    photos,
  );

  const editedA = await saveObservation(
    {
      ...draftA,
      savedAt: '2026-10-07T12:06:00Z',
      values: {
        ...draftA.values,
        note: 'Borrador sintético A editado',
        photoUri: pathToFileURL(photoA2).href,
      },
    },
    f.store,
    photos,
  );
  assert.equal(editedA.id, draftA.id);
  assert.equal(
    (await f.store.list(draftA.apiScope, draftA.ownerId, draftA.values.lakeId))
      .length,
    2,
  );

  await deleteObservation(
    {
      apiScope: editedA.apiScope,
      ownerId: editedA.ownerId,
      draftId: editedA.id,
    },
    f.store,
    photos,
  );

  const reopened = f.reopen();
  const remaining = await reopened.list(
    draftA.apiScope,
    draftA.ownerId,
    draftA.values.lakeId,
  );
  assert.deepEqual(remaining, [draftB]);
  assert.equal(existsSync(fileURLToPath(draftA.values.photoUri)), false);
  assert.equal(existsSync(fileURLToPath(editedA.values.photoUri)), false);
  assert.equal(
    readFileSync(fileURLToPath(draftB.values.photoUri), 'utf8'),
    'synthetic-draft-b-photo',
  );
});

test('AQU-350/AQU-351: upgrade migration and reopen preserve multi-account drafts, exact photos and cross-account isolation', async (t) => {
  const f = fixture(t);
  const photos = managedPhotoFixture(f.directory);
  const sourceA = join(f.directory, 'synthetic-upgrade-a.jpg');
  const sourceB = join(f.directory, 'synthetic-upgrade-b.jpg');
  writeFileSync(sourceA, 'synthetic-upgrade-bytes-a');
  writeFileSync(sourceB, 'synthetic-upgrade-bytes-b');

  const preparedA = await photos.prepare(pathToFileURL(sourceA).href, {
    apiScope: 'api-a',
    ownerId: 'qa-account-a',
    draftId: '11111111-1111-4111-8111-111111111111',
  });
  const preparedB = await photos.prepare(pathToFileURL(sourceB).href, {
    apiScope: 'api-a',
    ownerId: 'qa-account-b',
    draftId: '22222222-2222-4222-8222-222222222222',
  });
  const draftA = record({
    id: '11111111-1111-4111-8111-111111111111',
    ownerId: 'qa-account-a',
    lakeName: 'Lago Panguipulli (sintético)',
    values: {
      ...record().values,
      note: 'Dato sintético cuenta A previo a actualización',
      photoUri: preparedA.uri,
    },
  });
  const draftB = record({
    id: '22222222-2222-4222-8222-222222222222',
    ownerId: 'qa-account-b',
    lakeName: 'Lago Panguipulli (sintético)',
    values: {
      ...record().values,
      note: 'Dato sintético cuenta B previo a actualización',
      photoUri: preparedB.uri,
    },
  });

  await f.adapter.execAsync(`
    CREATE TABLE observation_form_drafts (
      api_scope TEXT NOT NULL, owner_id TEXT NOT NULL, id TEXT NOT NULL,
      lake_id TEXT NOT NULL, payload TEXT NOT NULL, saved_at TEXT NOT NULL,
      PRIMARY KEY (api_scope, owner_id, id)
    );
    PRAGMA user_version = 1;
  `);
  for (const item of [draftA, draftB]) {
    await f.adapter.runAsync(
      'INSERT INTO observation_form_drafts VALUES (?, ?, ?, ?, ?, ?)',
      item.apiScope,
      item.ownerId,
      item.id,
      item.values.lakeId,
      JSON.stringify(item),
      item.savedAt,
    );
  }

  const upgraded = f.reopen();
  assert.deepEqual(
    await upgraded.list('api-a', 'qa-account-a', draftA.values.lakeId),
    [draftA],
  );
  assert.deepEqual(
    await upgraded.list('api-a', 'qa-account-b', draftB.values.lakeId),
    [draftB],
  );
  // Cross-account removal attempt cannot remove account A's draft.
  await upgraded.remove('api-a', 'qa-account-b', draftA.id);

  const afterRestart = f.reopen();
  assert.deepEqual(
    await afterRestart.list('api-a', 'qa-account-a', draftA.values.lakeId),
    [draftA],
  );
  assert.equal(
    readFileSync(fileURLToPath(draftA.values.photoUri), 'utf8'),
    'synthetic-upgrade-bytes-a',
  );
  assert.equal(
    readFileSync(fileURLToPath(draftB.values.photoUri), 'utf8'),
    'synthetic-upgrade-bytes-b',
  );
});
