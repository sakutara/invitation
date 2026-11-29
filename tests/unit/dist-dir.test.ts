import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { resolveDistDir } from '../../src/backend/server';

// publishing.dev.default-dist
describe('publishing.dev.default-dist — resolveDistDir', () => {
  const root = '/proj';

  it('defaults to <root>/docs when WEDDING_DIST is unset', () => {
    expect(resolveDistDir({}, root)).toBe(join(root, 'docs'));
  });

  it('treats an empty WEDDING_DIST as unset', () => {
    expect(resolveDistDir({ WEDDING_DIST: '' }, root)).toBe(join(root, 'docs'));
  });

  it('uses WEDDING_DIST when set', () => {
    expect(resolveDistDir({ WEDDING_DIST: '/x' }, root)).toBe('/x');
  });
});
