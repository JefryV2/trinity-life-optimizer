import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { FindingSheet } from '@/features/self-check/components/finding-sheet';
import {
  CATEGORY_BY_KIND,
  FINDING_CATEGORIES,
  emptyFinding,
  findingLabel,
  isAbnormal,
  triageFindings,
} from '@/features/self-check/catalog';
import { loadSessions, newSessionId, saveSession } from '@/features/self-check/storage';
import type { Finding, FindingKind, SelfCheckSession } from '@/features/self-check/types';
import { radius, space, useTheme } from '@/theme';

const FINDING_ICON = {
  lump: 'scan',
  pain: 'bolt',
  tenderness: 'tender',
  skin: 'acne',
  nipple: 'female',
  swelling: 'bloating',
  underarm: 'body',
} as const;

const blankDraft = (): Record<FindingKind, Finding> =>
  FINDING_CATEGORIES.reduce(
    (all, category) => ({ ...all, [category.kind]: emptyFinding(category.kind) }),
    {} as Record<FindingKind, Finding>,
  );

export default function SelfCheckFindingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    startedAt?: string;
    camera?: string;
    corrections?: string;
    steps?: string;
    periodEnd?: string;
  }>();
  const [draft, setDraft] = useState<Record<FindingKind, Finding>>(blankDraft);
  const [editing, setEditing] = useState<FindingKind | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [baseline, setBaseline] = useState<SelfCheckSession | null>(null);

  useEffect(() => {
    loadSessions()
      .then((sessions) => setBaseline(sessions[0] ?? null))
      .catch(() => undefined);
  }, []);

  const abnormal = FINDING_CATEGORIES.filter((category) => isAbnormal(draft[category.kind]));
  const baselineFindings = baseline?.findings.filter(isAbnormal) ?? [];
  const editingCategory = editing ? CATEGORY_BY_KIND[editing] : null;

  const save = async () => {
    setSaving(true);
    try {
      const findings = FINDING_CATEGORIES.map((category) => draft[category.kind]).filter(isAbnormal);
      const baselineFindings = baseline?.findings.filter(isAbnormal) ?? [];
      const triage = triageFindings(findings, baselineFindings);
      const session: SelfCheckSession = {
        id: newSessionId(),
        startedAt: params.startedAt ?? new Date().toISOString(),
        completedAt: new Date().toISOString(),
        cameraUsed: params.camera === '1',
        stepsCompleted: params.steps ? params.steps.split(',').filter(Boolean) : [],
        corrections: Number(params.corrections ?? 0) || 0,
        findings,
        baseline: baselineFindings,
        triage: triage.level,
        periodEnd: params.periodEnd || null,
        notes: notes.trim(),
      };
      await saveSession(session);
      router.replace({ pathname: '/self-check/summary', params: { id: session.id } } as never);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Log findings" back="/self-check" rule />

      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <AppText variant="title">What did you notice?</AppText>
          <AppText variant="body" tone="secondary">
            Choose from the list. Leave a row as None if nothing is new or different. There is no wrong answer,
            and a clear check does not rule out cancer.
          </AppText>
        </View>

        {baselineFindings.length > 0 ? (
          <Panel style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon name="clock" size={16} color={colors.textTertiary} />
              <AppText variant="caption" tone="tertiary">
                Last check · {new Date(baseline?.completedAt ?? '').toLocaleDateString()}
              </AppText>
            </View>
            {baselineFindings.map((finding) => (
              <AppText key={finding.kind} variant="footnote" tone="secondary">
                {CATEGORY_BY_KIND[finding.kind].title}: {findingLabel(finding)}
                {finding.side ? ' · ' + finding.side : ''}
                {finding.clock ? ' · ' + finding.clock + " o'clock" : ''}
              </AppText>
            ))}
            <AppText variant="footnote" tone="tertiary">
              Choose Same only if nothing has changed. A new or changed finding is routed to a clinician.
            </AppText>
          </Panel>
        ) : null}

        <Panel style={{ paddingVertical: 0 }}>
          {FINDING_CATEGORIES.map((category, index) => {
            const finding = draft[category.kind];
            const option = category.options.find((item) => item.value === finding.value);
            const active = isAbnormal(finding);
            return (
              <Pressable
                key={category.kind}
                accessibilityRole="button"
                accessibilityLabel={`${category.title}: ${option?.label ?? 'None'}`}
                onPress={() => setEditing(category.kind)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  minHeight: 62,
                  paddingVertical: space.md,
                  borderBottomWidth: index === FINDING_CATEGORIES.length - 1 ? 0 : 1,
                  borderBottomColor: colors.separator,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.small,
                    backgroundColor: active ? colors.primarySoft : colors.surfaceSunken,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon
                    name={FINDING_ICON[category.kind]}
                    size={17}
                    color={active ? colors.primary : colors.textTertiary}
                  />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="callout">{category.title}</AppText>
                  <AppText variant="footnote" tone={active ? 'primary' : 'tertiary'}>
                    {option?.label ?? 'None'}
                  </AppText>
                </View>
                <Icon name="chevron" size={17} color={colors.textTertiary} />
              </Pressable>
            );
          })}
        </Panel>

        <View style={{ gap: space.sm }}>
          <AppText variant="caption" tone="tertiary">
            {abnormal.length === 0
              ? 'No changes logged'
              : `${abnormal.length} ${abnormal.length === 1 ? 'change' : 'changes'} logged`}
          </AppText>
          <TextField
            label="Anything else about this check (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="For example: I checked on day 8, or I felt this on both sides"
            multiline
            maxLength={400}
          />
        </View>

        <Panel style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="info" size={18} color={colors.textTertiary} />
            <AppText variant="callout" weight="semibold">
              What happens next
            </AppText>
          </View>
          <AppText variant="footnote" tone="tertiary">
            The app uses fixed rules to suggest a timeframe. It does not decide whether a change is cancer.
            Anything new is flagged for a clinician, even if it is soft or painless.
          </AppText>
        </Panel>

        <Button label="Save findings" onPress={() => void save()} loading={saving} />
        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          Saved only on this phone for now. You can delete a check from Past checks at any time.
        </AppText>
      </View>

      <FindingSheet
        visible={editing !== null}
        category={editingCategory}
        finding={editing ? draft[editing] : emptyFinding('lump')}
        onClose={() => setEditing(null)}
        onSave={(finding) => {
          if (!editing) return;
          setDraft((current) => ({ ...current, [editing]: finding }));
          setEditing(null);
        }}
      />
    </Screen>
  );
}