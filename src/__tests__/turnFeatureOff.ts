import { vi } from 'vitest';
import { type Feature, useFeatureFlipStore } from '@/stores/featureFlip';

// every environment turns on the features prod has, the test build included: a test of the "off"
// branch turns its feature off here, the other features stay as the environment sets them.
// call it after setActivePinia and before the code under test reads the flag
export const turnFeatureOff = (feature: Feature) => {
  const flags = useFeatureFlipStore();
  const isOn = flags.isFeatureEnabled;
  vi.spyOn(flags, 'isFeatureEnabled').mockImplementation((name) => name !== feature && isOn(name));
};
