// Constant-time passcode compare (C-04, T-005 AC2): SHA-256 both sides, then timingSafeEqual.
import { describe, expect, it } from 'vitest';
import { passcodeMatches } from './passcode.js';

describe('passcodeMatches', () => {
  it('compares exactly and tolerates different lengths without throwing', () => {
    expect(passcodeMatches('abc', 'abc')).toBe(true);
    expect(passcodeMatches('abd', 'abc')).toBe(false);
    expect(passcodeMatches('', 'abc')).toBe(false);
    expect(passcodeMatches('a'.repeat(10_000), 'abc')).toBe(false);
    expect(passcodeMatches('abc ', 'abc')).toBe(false);
  });
});
