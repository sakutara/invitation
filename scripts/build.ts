/**
 * One-off build: `npm run build` compiles data/wedding.db into docs/ without starting the CMS server.
 * Content that has no English translation yet is translated first (TRANSLATE=off skips this).
 */
import { join } from 'node:path';
import { createCms } from '../src/backend/cms';
import { WeddingDb } from '../src/backend/db';
import { PROJECT_ROOT, TRANSLATIONS_PATH } from '../src/backend/static-builder';
import { translateContent } from '../src/backend/translator';

const dbPath = process.env.WEDDING_DB ?? join(PROJECT_ROOT, 'data/wedding.db');

if (process.env.TRANSLATE !== 'off') {
  const db = new WeddingDb(dbPath);
  const data = db.snapshot();
  db.close();
  try {
    const { added, missing } = await translateContent(data, TRANSLATIONS_PATH);
    if (added) console.log(`translated ${added} new string(s) into ${TRANSLATIONS_PATH}`);
    if (missing.length) console.warn(`warning: ${missing.length} string(s) still untranslated, shown in Vietnamese`);
  } catch (e) {
    console.warn(`warning: translation failed (${(e as Error).message}); untranslated text is shown in Vietnamese`);
  }
}

const cms = await createCms({
  dbPath,
  distDir: process.env.WEDDING_DIST ?? join(PROJECT_ROOT, 'docs'),
  mediaDir: process.env.WEDDING_MEDIA ?? join(PROJECT_ROOT, 'data/media'),
});
console.log(`docs/ built in ${cms.lastBuild()!.durationMs.toFixed(0)}ms`);
await cms.close();
