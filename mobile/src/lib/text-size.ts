import { useWindowDimensions } from 'react-native';

export type TextSize = 'regular' | 'large' | 'huge';

/** One threshold for every layout that has to reflow when text grows. */
export const TEXT_SIZE_THRESHOLDS = { large: 1.15, huge: 1.3 } as const;

export const useTextSize = (): TextSize => {
  const { fontScale } = useWindowDimensions();
  if (fontScale >= TEXT_SIZE_THRESHOLDS.huge) return 'huge';
  if (fontScale > TEXT_SIZE_THRESHOLDS.large) return 'large';
  return 'regular';
};