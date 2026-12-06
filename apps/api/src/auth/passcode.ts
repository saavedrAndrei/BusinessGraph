import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Constant-time passcode check. Both sides are hashed to 32 bytes first, so neither the
 * input length nor a shared prefix changes the timing. Build once per expected passcode.
 */
export function createPasscodeMatcher(expected: string): (input: string) => boolean {
  const expectedDigest = digest(expected);
  return (input) => timingSafeEqual(digest(input), expectedDigest);
}

export function passcodeMatches(input: string, expected: string): boolean {
  return createPasscodeMatcher(expected)(input);
}
