#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.argv[2];
if (!dbPath || !existsSync(dbPath)) {
  console.error('Uso: node qa/inspect-android-drafts-db.mjs <ruta-db-sqlite>');
  process.exit(1);
}

const db = new DatabaseSync(dbPath, { readOnly: true });
try {
  const pragma = db.prepare('PRAGMA user_version').get();
  const rows = db
    .prepare(
      `SELECT api_scope, owner_id, id, lake_id, saved_at, observed_at,
              latitude, longitude, accuracy, note, photo_uri, local_status
       FROM observation_form_drafts
       ORDER BY owner_id ASC, saved_at DESC, rowid DESC`,
    )
    .all();

  const summary = {
    userVersion: pragma?.user_version ?? null,
    rowCount: rows.length,
    rows: rows.map((row) => ({
      apiScope: row.api_scope,
      ownerId: row.owner_id,
      id: row.id,
      lakeId: row.lake_id,
      savedAt: row.saved_at,
      observedAt: row.observed_at,
      latitude: row.latitude,
      longitude: row.longitude,
      accuracy: row.accuracy,
      note: row.note,
      photoUri: row.photo_uri,
      localStatus: row.local_status,
    })),
  };

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} finally {
  db.close();
}
