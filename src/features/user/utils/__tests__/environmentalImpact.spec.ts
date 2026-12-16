import { describe, expect, it } from 'vitest';
import { formatImpactDate, formatImpactDecimal, formatImpactRange } from '../environmentalImpact';

describe('environmental impact formatting', () => {
  it('formats real decimal bounds without converting them to floating point', () => {
    expect(formatImpactDecimal('0.20000000000000000000000000000000000000000000000001', 'en')).toBe(
      '0.20000000000000000000000000000000000000000000000001'
    );
    expect(formatImpactDecimal('1E-50', 'en')).toBe('1 × 10⁻⁵⁰');
    expect(formatImpactDecimal('2e-50', 'fr')).toBe('2 × 10⁻⁵⁰');
    expect(formatImpactDecimal('0.000001', 'fr')).toBe('0,000001');
    expect(formatImpactDecimal('0', 'en')).toBe('0');
  });

  it('formats ranges and preserves a repeated bound', () => {
    expect(formatImpactRange({ minimum: '1E-50', maximum: '2E-50' }, 'en')).toBe(
      '1 × 10⁻⁵⁰ – 2 × 10⁻⁵⁰'
    );
    expect(formatImpactRange({ minimum: '0', maximum: '0' }, 'fr')).toBe('0');
  });

  it('distinguishes missing bounds and invalid text', () => {
    expect(formatImpactRange(null, 'en')).toBeNull();
    expect(formatImpactDecimal('not-a-decimal', 'en')).toBe('—');
    expect(formatImpactDecimal('1e999', 'en')).toBe('1 × 10⁹⁹⁹');
  });

  it('formats API coverage timestamps in the active language', () => {
    expect(formatImpactDate('2026-12-14T12:00:00Z', 'en')).not.toBeNull();
    expect(formatImpactDate('2026-12-14T12:00:00Z', 'fr')).not.toBeNull();
    expect(formatImpactDate(null, 'en')).toBeNull();
    expect(formatImpactDate('not-a-date', 'en')).toBeNull();
  });

  it('formats fixed, negative and fractional decimal forms', () => {
    expect(formatImpactDecimal('1.25', 'en')).toBe('1.25');
    expect(formatImpactDecimal('-1.25', 'en')).toBe('-1.25');
    expect(formatImpactDecimal('.25', 'fr')).toBe('0,25');
    expect(formatImpactDecimal('0.25', 'en')).toBe('0.25');
    expect(formatImpactDecimal('+1.25', 'en')).toBe('1.25');
    expect(formatImpactDecimal('12e-50', 'en')).toBe('1.2 × 10⁻⁴⁹');
    expect(formatImpactDecimal('-1e-50', 'en')).toBe('-1 × 10⁻⁵⁰');
    expect(formatImpactDecimal('1e3', 'en')).toBe('1,000');
    expect(formatImpactDecimal('-0', 'en')).toBe('0');
  });
});
