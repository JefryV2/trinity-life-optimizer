import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { radius, space, useTheme } from '@/theme';

/**
 * One header for every log surface: eyebrow, close, title, subtitle.
 *
 * The verb table is frozen here so new forms cannot invent a synonym:
 * sleep/exercise/food/water → Log … (LOG); mood → Check in (CHECK IN);
 * person/account/transaction/investment/budget → Add/New … (NEW).
 */
export const formEyebrow = (title: string): string => {
  if (/check/i.test(title)) return 'CHECK IN';
  if (/^log/i.test(title)) return 'LOG';
  return 'NEW';
};

export const FormHeader = ({ title, subtitle }: { title: string; subtitle?: string }) => {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space.md }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <AppText variant="caption" tone="primary">
          {formEyebrow(title)}
        </AppText>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => router.back()}
          hitSlop={8}
          style={{
            width: 48,
            height: 48,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.cardRim,
            backgroundColor: colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="close" size={21} color={colors.textSecondary} />
        </PressableScale>
      </View>
      <View style={{ gap: 4 }}>
        <AppText variant="pageTitle">{title}</AppText>
        {subtitle ? (
          <AppText variant="callout" tone="secondary">
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
};