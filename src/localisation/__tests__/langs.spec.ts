import { describe, expect, it } from 'vitest';
import { fr } from '../fr';
import { en } from '../en';

describe('localisation', () => {
  it('should have the same number of keys in fr and en', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it('contains environmental impact copy in both languages', () => {
    expect(en.profile.environmentalImpact.title).toBe('Estimated AI impact');
    expect(fr.profile.environmentalImpact.title).toBe('Impact estimé de l’IA');
    expect(en.profile.environmentalImpact.description).not.toBe('');
    expect(fr.profile.environmentalImpact.description).not.toBe('');
  });
});
