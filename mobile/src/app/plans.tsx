import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { LoadingState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import {
  FREE_FEATURES,
  PREMIUM_CHECKOUT_URL,
  PREMIUM_FEATURES,
  PREMIUM_PRICING,
  SUPPORT_EMAIL,
  featureById,
  type PremiumFeature,
} from '@/features/plan/plan';
import { usePlan } from '@/features/plan/use-plan';
import { formatStamp } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';
import { withAlpha } from '@/theme/color';

type Billing = 'monthly' | 'yearly';

const PriceOption = ({
  selected,
  onPress,
  title,
  price,
  detail,
  badge,
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  price: string;
  detail: string;
  badge?: string;
}) => {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      scaleTo={0.98}
      opacityTo={0.8}
      style={{
        flex: 1,
        minHeight: 132,
        padding: space.md,
        borderRadius: radius.inner,
        borderCurve: 'continuous',
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.cardRim,
        backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt,
        justifyContent: 'space-between',
        gap: space.sm,
      }}
    >
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="callout" tone={selected ? 'primary' : 'default'}>
            {title}
          </AppText>
          {badge ? (
            <View
              style={{
                paddingHorizontal: space.xs,
                paddingVertical: 3,
                borderRadius: radius.pill,
                backgroundColor: colors.primary,
              }}
            >
              <AppText variant="caption" weight="bold" style={{ color: colors.onPrimary }}>
                {badge}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="headline">{price}</AppText>
      </View>
      <AppText variant="caption" tone="tertiary">
        {detail}
      </AppText>
    </PressableScale>
  );
};

const PremiumRow = ({ feature, focused }: { feature: PremiumFeature; focused: boolean }) => {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.inner,
        backgroundColor: focused ? colors.primarySoft : 'transparent',
        borderWidth: focused ? 1 : 0,
        borderColor: colors.primary,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.pill,
          backgroundColor: colors.surfaceAlt,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={feature.icon} size={19} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="callout">{feature.title}</AppText>
        <AppText variant="footnote" tone="secondary">
          {feature.blurb}
        </AppText>
      </View>
    </View>
  );
};

const FreeLine = ({ text, icon = 'check' }: { text: string; icon?: IconName }) => {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <Icon name={icon} size={16} color={colors.textTertiary} />
      <AppText variant="callout" tone="secondary" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
};

export default function PlansScreen() {
  const { colors } = useTheme();
  const plan = usePlan();
  const params = useLocalSearchParams<{ feature?: string | string[] }>();
  const focusId = Array.isArray(params.feature) ? params.feature[0] : params.feature;
  const focus = featureById(focusId);
  const [billing, setBilling] = useState<Billing>('yearly');

  if (!plan.ready) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, gap: space.lg }}>
        <PageHeader title="Auxo Premium" back="/(tabs)/more" date={formatStamp()} />
        <LoadingState />
      </Screen>
    );
  }

  const openUpgrade = () => {
    const base = PREMIUM_CHECKOUT_URL;
    const url = base
      ? `${base}${base.includes('?') ? '&' : '?'}plan=${billing}`
      : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
          'Auxo Premium early access',
        )}&body=${encodeURIComponent(
          `I'd like early access to Auxo Premium (${billing} plan). My account email is: `,
        )}`;
    void Linking.openURL(url).catch(() => {
      toast.show(`Could not open the link. Email ${SUPPORT_EMAIL}.`);
    });
  };

  const heroCopy = plan.premium
    ? plan.demo
      ? 'Demo mode unlocks every Premium extra so you can see the whole product.'
      : 'Everything below is unlocked on this account.'
    : focus
      ? `Unlock “${focus.title}” and the rest of the deeper layer.`
      : 'The daily essentials are free. Premium adds the deeper layer.';

  return (
    <Screen
      contentContainerStyle={{
        paddingTop: space.lg,
        paddingBottom: space.xxl,
        gap: space.xl,
      }}
    >
      <PageHeader title="Auxo Premium" back="/(tabs)/more" date={formatStamp()} />

      <View
        style={{
          backgroundColor: colors.primary,
          borderRadius: radius.group,
          borderCurve: 'continuous',
          padding: space.xl,
          gap: space.md,
          overflow: 'hidden',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="sparkles" size={20} color={colors.onPrimary} />
            <AppText variant="caption" tone="onPrimary">
              AUXO PREMIUM
            </AppText>
          </View>
          <View
            style={{
              paddingHorizontal: space.sm,
              paddingVertical: 3,
              borderRadius: radius.pill,
              backgroundColor: withAlpha(colors.onPrimary, 0.12),
            }}
          >
            <AppText variant="caption" style={{ color: colors.onPrimary }}>
              {plan.demo ? 'DEMO PREVIEW' : plan.premium ? 'ACTIVE' : 'EARLY ACCESS'}
            </AppText>
          </View>
        </View>
        <AppText variant="title" style={{ color: colors.onPrimary, maxWidth: 320 }}>
          More signal.{'\n'}Less noise.
        </AppText>
        <AppText
          variant="callout"
          style={{ color: withAlpha(colors.onPrimary, 0.7), maxWidth: 360 }}
        >
          {heroCopy}
        </AppText>
      </View>

      {plan.premium ? (
        <Panel style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="check" size={18} color={colors.success} />
            <AppText variant="headline">
              {plan.demo ? 'Demo preview is on' : 'Premium is on'}
            </AppText>
          </View>
          <AppText variant="footnote" tone="secondary">
            Bella voice, photo meals, 30-day trends and the weekly review are all available.
          </AppText>
          <Button
            label="Back to Auxo"
            variant="secondary"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace('/(tabs)/more' as never)
            }
          />
        </Panel>
      ) : (
        <View style={{ gap: space.md }}>
          <SectionHeader
            title="Choose your rhythm"
            caption="One membership. Cancel anytime once billing opens."
          />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <PriceOption
              selected={billing === 'yearly'}
              onPress={() => setBilling('yearly')}
              title="Yearly"
              price={PREMIUM_PRICING.yearly}
              detail={`${PREMIUM_PRICING.yearlyMonthly}/mo equivalent`}
              badge={`${PREMIUM_PRICING.yearlySaving} OFF`}
            />
            <PriceOption
              selected={billing === 'monthly'}
              onPress={() => setBilling('monthly')}
              title="Monthly"
              price={PREMIUM_PRICING.monthly}
              detail="Billed every month"
            />
          </View>
          <Button
            label={PREMIUM_CHECKOUT_URL ? 'Continue to checkout' : 'Join early access'}
            onPress={openUpgrade}
          />
          <AppText variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
            {PREMIUM_CHECKOUT_URL
              ? 'Secure checkout on the web. You can cancel from your account.'
              : "Billing isn't live in this build. Join the list and we'll email you when it is. No charge today."}
          </AppText>
        </View>
      )}

      <View style={{ gap: space.md }}>
        <SectionHeader
          title="Free, forever"
          caption="Everything you need to run the daily loop."
        />
        <Panel style={{ gap: space.md }}>
          {FREE_FEATURES.map((item) => (
            <FreeLine key={item} text={item} />
          ))}
        </Panel>
      </View>

      <View style={{ gap: space.md }}>
        <SectionHeader
          title="Premium adds"
          caption="Everything in Free, plus the deeper layer."
        />
        <Panel style={{ gap: space.sm, padding: space.sm }}>
          {PREMIUM_FEATURES.map((feature) => (
            <PremiumRow
              key={feature.id}
              feature={feature}
              focused={focus?.id === feature.id}
            />
          ))}
        </Panel>
      </View>

      <View style={{ gap: space.sm }}>
        <FreeLine text="Your health data and safety tools are never paywalled." icon="shield" />
        <AppText variant="caption" tone="tertiary">
          Prices in USD. Premium is a product tier, not medical advice.
        </AppText>
      </View>
    </Screen>
  );
}
