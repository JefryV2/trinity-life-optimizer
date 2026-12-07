import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { DetailHeader } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { ErrorState } from '@/components/ui/states';
import {
  carePathwayById,
  careReviewLabel,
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

const Bullet = ({ children, tone }: { children: React.ReactNode; tone?: string }) => {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: radius.pill,
          backgroundColor: tone ?? colors.primary,
          marginTop: 8,
        }}
      />
      <AppText variant="callout" tone="secondary" style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => {
  const { colors } = useTheme();
  return (
    <Panel style={{ gap: space.sm }}>
      <AppText variant="caption" tone="tertiary">
        {title}
      </AppText>
      {children}
      <View style={{ height: 1, backgroundColor: colors.separator }} />
    </Panel>
  );
};

const RedFlags = ({ pathway }: { pathway: CarePathway }) => {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.danger,
        borderRadius: radius.group,
        padding: space.lg,
        gap: space.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="warning" size={18} color={colors.danger} />
        <AppText variant="headline" tone="danger">
          Go now if
        </AppText>
      </View>
      {pathway.redFlags.map((flag) => (
        <Bullet key={flag} tone={colors.danger}>
          {flag}
        </Bullet>
      ))}
      <AppText variant="footnote" tone="tertiary">
        Emergency and crisis care never waits for an appointment or an AI response.
      </AppText>
    </View>
  );
};

export default function CarePathwayDetail() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const pathway = carePathwayById(String(id ?? ''));

  if (!pathway) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <DetailHeader title="Care guide" fallback="/care-guide" />
        <ErrorState message="That care path does not exist." onRetry={() => undefined} />
      </Screen>
    );
  }

  const tone = urgencyColor(pathway.urgency, colors);

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <DetailHeader
        title={pathway.specialty}
        subtitle={pathway.title}
        fallback="/care-guide"
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View
          style={{
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: tone,
            paddingHorizontal: space.md,
            paddingVertical: 5,
          }}
        >
          <AppText variant="mono" style={{ color: tone }}>
            {careUrgencyLabel(pathway.urgency)}
          </AppText>
        </View>
        <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
          {careReviewLabel(pathway)}
        </AppText>
      </View>

      <AppText variant="callout" tone="secondary">
        {pathway.summary}
      </AppText>

      <RedFlags pathway={pathway} />

      <Section title="First contact">
        <AppText variant="headline">{pathway.firstContact}</AppText>
        <AppText variant="callout" tone="secondary">
          {pathway.specialistIf}
        </AppText>
      </Section>

      <Section title="Questions worth asking">
        {pathway.questions.map((question) => (
          <Bullet key={question}>{question}</Bullet>
        ))}
      </Section>

      <Section title="What to bring">
        {pathway.bring.map((item) => (
          <Bullet key={item}>{item}</Bullet>
        ))}
      </Section>

      <Panel style={{ gap: space.xs }}>
        <AppText variant="caption" tone="tertiary">
          Clinical governance
        </AppText>
        <AppText variant="callout" tone="secondary">
          {pathway.source}
        </AppText>
        <AppText variant="footnote" tone="tertiary">
          Version {pathway.version}. A named clinician must sign this pathway off before release.
        </AppText>
      </Panel>

      <AppText variant="footnote" tone="tertiary">
        This guide does not diagnose you, order tests or replace a clinician. If symptoms are
        severe or sudden, use emergency care first.
      </AppText>
    </Screen>
  );
}
