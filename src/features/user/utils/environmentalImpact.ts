import type { ApiSchema } from '@/types/api';

type ImpactBounds = ApiSchema<'ImpactBounds'>;

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹'
};

const superscript = (value: number) =>
  String(value)
    .split('')
    .map((character) => SUPERSCRIPT_DIGITS[character])
    .join('');

const decimalSeparator = (locale: string) => {
  const part = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 }).formatToParts(1.1);
  return part.find((item) => item.type === 'decimal')?.value ?? '.';
};

export const formatImpactDecimal = (value: string, locale: string): string => {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(value.trim());
  if (!match) return '—';

  const [, sign, whole = '', fraction = '', fractionOnly = '', exponentText = '0'] = match;
  const exponent = Number(exponentText);
  if (!Number.isFinite(exponent)) return '—';

  const digits = `${whole || '0'}${fraction || fractionOnly}`.replace(/^0+(?=\d)/, '');
  if (/^0*$/.test(digits)) return sign === '-' ? '0' : '0';

  const fractionalLength = fraction.length || fractionOnly.length;
  const power = exponent - fractionalLength;
  const decimalExponent = digits.length + power - 1;
  const separator = decimalSeparator(locale);

  if (decimalExponent >= -6 && decimalExponent <= 12) {
    let fixed: string;
    if (power >= 0) {
      fixed = `${digits}${'0'.repeat(power)}`;
    } else {
      const decimalPlaces = -power;
      if (decimalPlaces >= digits.length) {
        fixed = `0.${'0'.repeat(decimalPlaces - digits.length)}${digits}`;
      } else {
        const split = digits.length - decimalPlaces;
        fixed = `${digits.slice(0, split)}.${digits.slice(split)}`;
      }
    }

    const [fixedWhole, fixedFraction = ''] = fixed.split('.');
    const localizedWhole = new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0
    }).format(BigInt(fixedWhole));
    const trimmedFraction = fixedFraction.replace(/0+$/, '');
    const formatted = trimmedFraction
      ? `${localizedWhole}${separator}${trimmedFraction}`
      : localizedWhole;
    return sign === '-' ? `-${formatted}` : formatted;
  }

  const significandDigits = digits.replace(/^0+/, '').slice(0, 4).replace(/0+$/, '');
  const mantissa =
    significandDigits.length > 1
      ? `${significandDigits[0]}${separator}${significandDigits.slice(1)}`
      : significandDigits;
  return `${sign === '-' ? '-' : ''}${mantissa} × 10${superscript(decimalExponent)}`;
};

export const formatImpactRange = (bounds: ImpactBounds | null, locale: string): string | null => {
  if (!bounds) return null;
  const minimum = formatImpactDecimal(bounds.minimum, locale);
  const maximum = formatImpactDecimal(bounds.maximum, locale);
  if (minimum === maximum) return minimum;
  return locale === 'fr' ? `${minimum}\u00a0–\u00a0${maximum}` : `${minimum} – ${maximum}`;
};

export const formatImpactDate = (value: string | null, locale: string): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
};
