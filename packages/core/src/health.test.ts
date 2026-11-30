import { describe, expect, it } from 'vitest';
import { health } from './index.js';

describe('health', () => {
  it('reports ok', () => {
    expect(health()).toEqual({ ok: true });
  });
});
