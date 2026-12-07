import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { fonts, palette, type } from '@/theme';

type Variant = keyof typeof type;
type Tone = 'default' | 'secondary' | 'tertiary' | 'faint' | 'primary' | 'danger' | 'success' | 'onPrimary';

/**
 * Weight overrides pick the matching Baloo face: React Native does not
 * synthesise weights reliably for custom fonts, so a numeric fontWeight on a
 * text node is silently ignored unless the family changes with it.
 */
const WEIGHT_FAMILY: Record<string, string> = {
  '400': fonts.regular,
  regular: fonts.regular,
  '500': fonts.medium,
  medium: fonts.medium,
  '600': fonts.semibold,
  semibold: fonts.semibold,
  '700': fonts.bold,
  bold: fonts.bold,
  '800': fonts.black,
  black: fonts.black,
};

interface AppTextProps extends TextProps {
  variant?: Variant;
  tone?: Tone;
  weight?: keyof typeof WEIGHT_FAMILY | string;
}

/**
 * One type ramp everywhere. The base sizes are deliberately a touch larger
 * than the first pass: on a phone, 15px Baloo reads smaller than 15px of a
 * conventional UI face, and captions need the extra point too.
 */
const TEXT_SCALE = 1.12;

const TONE_COLOR: Record<Tone, string> = {
  default: palette.dark.text,
  secondary: palette.dark.textSecondary,
  tertiary: palette.dark.textTertiary,
  faint: palette.dark.textFaint,
  primary: palette.dark.primary,
  danger: palette.dark.danger,
  success: palette.dark.success,
  onPrimary: palette.dark.onPrimary,
};

export const AppText = ({
  variant = 'body',
  tone = 'default',
  weight,
  style,
  ...rest
}: AppTextProps) => {
  const family = weight ? WEIGHT_FAMILY[String(weight)] : undefined;

  const flattened = (StyleSheet.flatten([type[variant], style]) ?? {}) as TextStyle;
  const size = typeof flattened.fontSize === 'number' ? flattened.fontSize : undefined;
  const line = typeof flattened.lineHeight === 'number' ? flattened.lineHeight : undefined;

  return (
    <Text
      {...rest}
      style={[
        flattened,
        family ? { fontFamily: family } : null,
        size ? { fontSize: size * TEXT_SCALE } : null,
        line ? { lineHeight: line * TEXT_SCALE } : null,
        { color: flattened.color ?? TONE_COLOR[tone] },
      ]}
    />
  );
};
