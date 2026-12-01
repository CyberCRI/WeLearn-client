import { describe, it, expect } from 'vitest';
import {
  ageGroupOf,
  formatDay,
  formatRelativeDate,
  parseApiDate,
  secondsToMinAndHours
} from '../time';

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

describe('ageGroupOf', () => {
  const now = new Date('2026-12-01T12:00:00');
  const at = (iso: string) => new Date(iso);

  it('puts a date in its age bucket', () => {
    expect(ageGroupOf(at('2026-12-01T08:00:00'), now)).toBe('today');
    expect(ageGroupOf(at('2026-11-30T23:00:00'), now)).toBe('week');
    expect(ageGroupOf(at('2026-11-20T12:00:00'), now)).toBe('month');
    expect(ageGroupOf(at('2026-10-01T12:00:00'), now)).toBe('older');
  });
});

describe('formatRelativeDate', () => {
  const now = new Date('2026-12-01T12:00:00Z');

  it('counts minutes, then hours, then gives the day', () => {
    expect(formatRelativeDate(new Date('2026-12-01T11:55:00Z'), 'en', now)).toBe('5 minutes ago');
    expect(formatRelativeDate(new Date('2026-12-01T09:00:00Z'), 'en', now)).toBe('3 hours ago');
    expect(formatRelativeDate(new Date('2026-11-20T09:00:00Z'), 'en', now)).toBe('Nov 20');
  });

  it('says now for a date a moment in the future', () => {
    expect(formatRelativeDate(new Date('2026-12-01T12:00:30Z'), 'en', now)).toBe('now');
  });
});
