import { describe, it, expect } from 'vitest';
import { formatDay, parseApiDate, secondsToMinAndHours } from '../time';

describe('secondsToMinAndHours', () => {
  it('should return only seconds when seconds are < 60', () => {
    expect(secondsToMinAndHours(59)).toBe('59s');
  });

  it('should return only minutes when seconds are <! 60', () => {
    expect(secondsToMinAndHours(300)).toBe('5m');
    expect(secondsToMinAndHours(60)).toBe('1m');
    expect(secondsToMinAndHours(3600)).toBe('60m');
  });

  it('should return hours and minutes when seconds are more than 60', () => {
    expect(secondsToMinAndHours(3661)).toBe('1h01m');
    expect(secondsToMinAndHours(5100)).toBe('1h25m');
  });
});

describe('formatDay', () => {
  it('writes the day in words in the given language', () => {
    expect(formatDay('2026-11-26', 'en')).toBe('November 26, 2026');
    expect(formatDay('2026-11-26', 'fr')).toBe('26 novembre 2026');
  });
});

describe('parseApiDate', () => {
  it('reads a time without a timezone as utc', () => {
    expect(parseApiDate('2026-12-01T09:00:00').toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(parseApiDate('2026-12-01T09:00:00.123456').toISOString()).toBe(
      '2026-12-01T09:00:00.123Z'
    );
  });

  it('keeps a given timezone', () => {
    expect(parseApiDate('2026-12-01T09:00:00Z').toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(parseApiDate('2026-12-01T10:00:00+01:00').toISOString()).toBe(
      '2026-12-01T09:00:00.000Z'
    );
  });
});
