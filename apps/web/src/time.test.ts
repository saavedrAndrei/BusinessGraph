import { describe, expect, it } from 'vitest';
import { exactDate, relativeTime } from './time.js';

const NOW = '2026-12-07T09:00:00.000Z';
const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('relativeTime (from the server generatedAt, floored)', () => {
  it('says "just now" under a minute and for future times (clock skew)', () => {
    expect(relativeTime(ago(0), NOW)).toBe('just now');
    expect(relativeTime(ago(59_999), NOW)).toBe('just now');
    expect(relativeTime(ago(-5 * MIN), NOW)).toBe('just now');
  });

  it('counts minutes and hours, singular and plural', () => {
    expect(relativeTime(ago(MIN), NOW)).toBe('1 minute ago');
    expect(relativeTime(ago(59 * MIN + 59_000), NOW)).toBe('59 minutes ago');
    expect(relativeTime(ago(HOUR), NOW)).toBe('1 hour ago');
    expect(relativeTime(ago(23 * HOUR + 59 * MIN), NOW)).toBe('23 hours ago');
  });

  it('floors whole days (C-07 offsets read as the seed says)', () => {
    expect(relativeTime(ago(DAY), NOW)).toBe('1 day ago');
    expect(relativeTime(ago(2 * DAY - 1), NOW)).toBe('1 day ago');
    expect(relativeTime(ago(5 * DAY), NOW)).toBe('5 days ago');
    // Seed written slightly before the request: still 5 days.
    expect(relativeTime(ago(5 * DAY + 3_000), NOW)).toBe('5 days ago');
  });

  it('returns an empty string for an unparseable timestamp', () => {
    expect(relativeTime('not-a-date', NOW)).toBe('');
  });
});

describe('exactDate', () => {
  it('formats in UTC so every browser shows the same text', () => {
    expect(exactDate('2026-12-02T08:05:00.000Z')).toBe('2026-12-02 08:05 UTC');
  });
});
