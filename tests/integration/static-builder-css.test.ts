import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WeddingDb } from '../../src/backend/db';
import { StaticBuilder } from '../../src/backend/static-builder';

const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const REAL_STYLES = join(PROJECT_ROOT, 'src/frontend/styles');

let root: string;

beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'wedding-build-css-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('StaticBuilder stylesheets', () => {
  // gallery.layout.render — every stylesheet in src/frontend/styles/ is shipped under assets/css/
  it('gallery.layout.render: copies every *.css in the styles dir to assets/css/', async () => {
    const styles = join(root, 'styles');
    mkdirSync(styles, { recursive: true });
    writeFileSync(join(styles, 'main.css'), '/* main */ :root{--a:1}');
    writeFileSync(join(styles, 'gallery.css'), '/* gallery */ .gallery{display:block}');
    writeFileSync(join(styles, 'notes.txt'), 'not css');
    const dist = join(root, 'dist');
    const db = new WeddingDb(':memory:');

    await new StaticBuilder({ distDir: dist, mediaDir: join(root, 'media'), stylesDir: styles }).build(db.snapshot());

    expect(readFileSync(join(dist, 'assets/css/main.css'), 'utf8')).toBe('/* main */ :root{--a:1}');
    expect(readFileSync(join(dist, 'assets/css/gallery.css'), 'utf8')).toBe('/* gallery */ .gallery{display:block}');
    expect(existsSync(join(dist, 'assets/css/notes.txt'))).toBe(false);
  });

  it('gallery.layout.render: the real styles dir ships every *.css it contains', async () => {
    const cssFiles = readdirSync(REAL_STYLES).filter((f) => f.endsWith('.css'));
    expect(cssFiles).toContain('main.css');
    const dist = join(root, 'dist');
    const db = new WeddingDb(':memory:');

    await new StaticBuilder({ distDir: dist, mediaDir: join(root, 'media') }).build(db.snapshot());

    for (const f of cssFiles) expect(existsSync(join(dist, 'assets/css', f)), f).toBe(true);
  });
});
