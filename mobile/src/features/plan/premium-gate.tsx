import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/states';
import {
  PREMIUM_FEATURES,
  featureById,
  type PremiumFeatureId,
} from '@/features/plan/plan';
import { usePlan } from '@/features/plan/use-plan';
import { formatStamp } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';
import { withAlpha } from '@/theme/color';

/**
 * One gate for every paid screen. A locked feature still gets a real page:
 * what it does, what Premium adds, and a way forward. Free users never dead-end.
 */
export const PremiumGate = ({
  feature,
  fallback = '/(tabs)/more',
  children,
}: {
  feature: PremiumFeatureId;
  fallback?: string;
  children: React.ReactNode;
}) => {
  const plan = usePlan();

  if (!plan.ready) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, gap: space.lg }}>
        <PageHeader title="Premium" back={fallback} date={formatStamp()} />
        <LoadingState />
      </Screen>
    );
  }

  if (plan.premium) return children;
  return <PremiumLockScreen feature={feature} fallback={fallback} />;
};

export const PremiumLockScreen = ({
  feature: id,
  fallback = '/(tabs)/more',
}: {
  feature: PremiumFeatureId;
  fallback?: string;
}) => {
  const { colors } = useTheme();
  const feature = featureById(id) ?? PREMIUM_FEATURES[0];
  const others = PREMIUM_FEATURES.filter((item) => item.id !== feature.id);

  return (
    <Screen
      contentContainerStyle={{
        paddingTop: space.lg,
        paddingBottom: space.xxl,
        gap: space.lg,
      }}
    >
      <PageHeader title={feature.title} back={fallback} date={formatStamp()} />

      <View
        style={{
          backgroundColor: colors.primary,
          borderRadius: radius.group,
          borderCurve: 'continuous',
          padding: space.xl,
          gap: space.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="sparkles" size={20} color={colors.onPrimary} />
          <AppText variant="caption" tone="onPrimary">
            AUXO PREMIUM
          </AppText>
        </View>
        <AppText variant="title" style={{ color: colors.onPrimary }}>
          A little deeper.
        </AppText>
        <AppText
          variant="callout"
          style={{ color: withAlpha(colors.onPrimary, 0.7), maxWidth: 360 }}
        >
          {feature.blurb}
        </AppText>
      </View>

      <View style={{ gap: space.md }}>
        <AppText variant="headline">Premium also includes</AppText>
        {others.map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceAlt,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={item.icon} size={17} color={colors.primary} />
            </View>
            <AppText variant="callout" style={{ flex: 1 }}>
              {item.title}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ gap: space.md }}>
        <Button
          label="Explore Premium"
          onPress={() => router.push(`/plans?feature=${feature.id}` as never)}
        />
        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Free keeps your daily score, all logging, 7-day trends and safety tools.
        </AppText>
      </View>
    </Screen>
  );
};
