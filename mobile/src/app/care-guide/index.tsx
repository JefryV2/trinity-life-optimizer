import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { DetailHeader } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import {
  CARE_PATHWAYS,
  careUrgencyLabel,
  type CarePathway,
  type CareUrgency,
} from '@/features/care-guide/care-pathways';
import { radius, space, useTheme } from '@/theme';

const urgencyColor = (urgency: CareUrgency, colors: ReturnType<typeof useTheme>['colors']) => {
  if (urgency === 'emergency') return colors.danger;
  if (urgency === 'same_day') return colors.warning;
  return colors.primary;
};

const PathwayCard = ({ pathway }: { pathway: CarePathway }) => {
  const { colors } = useTheme();
  const tone = urgencyColor(pathway.urgency, colors);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pathway.specialty}: ${pathway.summary}`}
      onPress={() => router.push(`/care-guide/${pathway.id}` as never)}
      style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
    >
      <Panel style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: radius.pill,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="mono" tone="primary">
              {pathway.code}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="headline">{pathway.title}</AppText>
            <AppText variant="footnote" tone="tertiary">
              {pathway.specialty}
            </AppText>
          </View>
          <View
            style={{
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: tone,
              paddingHorizontal: space.sm,
              paddingVertical: 3,
            }}
          >
            <AppText variant="mono" style={{ color: tone }}>
              {careUrgencyLabel(pathway.urgency)}
            </AppText>
          </View>
        </View>

        <AppText variant="callout" tone="secondary">
          {pathway.summary}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.sm,
            borderTopWidth: 1,
            borderTopColor: colors.separator,
            paddingTop: space.md,
          }}
        >
          <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
            First: {pathway.firstContact}
          </AppText>
          <Icon name="chevron" size={16} color={colors.textTertiary} />
        </View>
      </Panel>
    </Pressable>
  );
};

export default function CareGuideIndex() {
  const { colors } = useTheme();

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <DetailHeader
        title="Care guide"
        subtitle="The right setting, not a diagnosis"
        fallback="/(tabs)/health"
      />

      <View
        style={{
          borderWidth: 1,
          borderColor: colors.danger,
          borderRadius: radius.group,
          padding: space.lg,
          gap: space.xs,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="warning" size={18} color={colors.danger} />
          <AppText variant="callout" tone="danger" weight="bold">
            Go now if symptoms are severe or sudden
          </AppText>
        </View>
        <AppText variant="footnote" tone="secondary">
          Call your local emergency number. Do not wait for a specialist appointment.
        </AppText>
      </View>

      <View style={{ gap: space.sm }}>
        <AppText variant="headline">Start with the lowest level that fits</AppText>
        <AppText variant="callout" tone="secondary">
          Most patterns begin in primary care. Go direct to a specialist only for a confirmed
          condition or a clear screening interval.
        </AppText>
      </View>

      <View style={{ gap: space.md }}>
        {CARE_PATHWAYS.map((pathway) => (
          <PathwayCard key={pathway.id} pathway={pathway} />
        ))}
      </View>

      <View style={{ gap: space.xs }}>
        <AppText variant="footnote" tone="tertiary">
          General guidance, not a diagnosis or a referral. Local guidelines and clinician review
          decide the final path.
        </AppText>
      </View>
    </Screen>
  );
}
