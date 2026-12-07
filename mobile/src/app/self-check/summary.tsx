import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/states';
import {
  CATEGORY_BY_KIND,
  DISCLAIMER,
  FINDING_CATEGORIES,
  findingLabel,
  isAbnormal,
  triageFindings,
} from '@/features/self-check/catalog';
import { cancelSelfCheckReminders, syncSelfCheckReminders } from '@/features/self-check/reminders';
import { deleteSession, getSession, loadSettings, saveSettings } from '@/features/self-check/storage';
import type { Finding, SelfCheckSession, TriageLevel } from '@/features/self-check/types';
import { radius, space, useTheme } from '@/theme';

const CHANGE_LABEL: Record<string, string> = {
  new: 'new',
  same: 'unchanged',
  smaller: 'smaller',
  larger: 'larger',
  unsure: 'change unsure',
};

const SIZE_LABEL: Record<string, string> = {
  pea: 'pea-sized',
  grape: 'grape-sized',
  walnut: 'walnut-sized',
  larger: 'larger',
  unsure: 'size unsure',
};

const DISTANCE_LABEL: Record<string, string> = {
  near: 'near the nipple',
  mid: 'mid-breast',
  far: 'outer edge',
};

const describe = (finding: Finding): string => {
  const parts = [findingLabel(finding)];
  if (finding.side) parts.push(finding.side);
  if (finding.clock) parts.push(finding.clock + " o'clock");
  if (finding.distance) parts.push(DISTANCE_LABEL[finding.distance] ?? finding.distance);
  if (finding.size) parts.push(SIZE_LABEL[finding.size] ?? finding.size);
  if (finding.change) parts.push(CHANGE_LABEL[finding.change] ?? finding.change);
  if (finding.evaluated === true) parts.push('clinician-checked');
  return parts.join(' · ');
};

const actionFor = (level: TriageLevel): string => {
  if (level === 'urgent') {
    return 'Contact your clinician now. If you cannot reach them, use urgent care. Do not wait for the next monthly check.';
  }
  if (level === 'soon') {
    return 'Call your clinician or clinic within 1–2 weeks. If it grows, hardens, or you feel unwell, book sooner.';
  }
  if (level === 'discuss') {
    return 'Mention it at your next visit. Book sooner if it grows, hardens, or lasts more than a few weeks.';
  }
  return 'Keep your monthly check and your screening schedule. A clear check does not rule out cancer.';
};

const accentFor = (level: TriageLevel, colors: ReturnType<typeof useTheme>['colors']): string => {
  if (level === 'urgent') return colors.danger;
  if (level === 'soon' || level === 'discuss') return colors.warning;
  return colors.primary;
};

export default function SelfCheckSummaryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const [session, setSession] = useState<SelfCheckSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reminderOff, setReminderOff] = useState<boolean | null>(null);
  const [reminding, setReminding] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!params.id) {
      setError('This check could not be found.');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const stored = await getSession(params.id);
      if (!stored) setError('This check could not be found.');
      else setSession(stored);
    } catch {
      setError('The check could not be loaded from this phone.');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void load();
    loadSettings()
      .then((settings) => setReminderOff(!settings.enabled))
      .catch(() => undefined);
  }, [load]);

  const enableReminder = async () => {
    setReminding(true);
    try {
      const stored = await loadSettings();
      const next = { ...stored, enabled: true };
      await saveSettings(next);
      const count = await syncSelfCheckReminders({
        settings: next,
        lastPeriodEnd: session?.periodEnd,
      });
      if (count === 0) {
        await saveSettings({ ...next, enabled: false });
        setReminderOff(true);
      } else {
        setReminderOff(false);
      }
    } catch {
      const stored = await loadSettings().catch(() => null);
      if (stored) await saveSettings({ ...stored, enabled: false }).catch(() => undefined);
      setReminderOff(true);
    } finally {
      setReminding(false);
    }
  };

  const disableReminder = async () => {
    setReminding(true);
    try {
      const stored = await loadSettings();
      await saveSettings({ ...stored, enabled: false });
      await cancelSelfCheckReminders();
      setReminderOff(true);
    } catch {
      setReminderOff(false);
    } finally {
      setReminding(false);
    }
  };

  const share = async () => {
    if (!session) return;
    const triage = triageFindings(session.findings, session.baseline ?? []);
    const findings = FINDING_CATEGORIES.map((category) => session.findings.find((item) => item.kind === category.kind))
      .filter((item): item is Finding => Boolean(item && isAbnormal(item)))
      .map((item) => '- ' + CATEGORY_BY_KIND[item.kind].title + ': ' + describe(item));
    const lines = [
      'Breast self-check — ' + new Date(session.completedAt).toLocaleDateString(),
      triage.title,
      ...findings,
      session.notes ? 'Notes: ' + session.notes : '',
      'This is a self-check record, not a diagnosis. It cannot rule out cancer.',
    ].filter(Boolean);
    try {
      await Share.share({ message: lines.join('\n') });
    } catch {
      // The share sheet can be dismissed; nothing to recover.
    }
  };

  const remove = async () => {
    if (!session || deleting) return;
    setDeleting(true);
    try {
      await deleteSession(session.id);
      setDeleteOpen(false);
      router.replace('/self-check/history' as never);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <PageHeader title="Your result" back="/self-check" rule />
        <LoadingState rows={3} />
      </Screen>
    );
  }

  if (error || !session) {
    return (
      <Screen>
        <PageHeader title="Your result" back="/self-check" rule />
        <ErrorState message={error ?? 'This check could not be found.'} onRetry={() => void load()} />
      </Screen>
    );
  }

  const triage = triageFindings(session.findings, session.baseline ?? []);
  const accent = accentFor(triage.level, colors);
  const abnormal = session.findings.filter(isAbnormal);

  return (
    <Screen>
      <PageHeader title="Your result" back="/self-check" rule />

      <View style={{ gap: space.lg }}>
        <Panel style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                name={triage.level === 'routine' ? 'check' : 'warning'}
                size={18}
                color={accent}
              />
            </View>
            <AppText variant="caption" tone="tertiary">
              {triage.timeframe}
            </AppText>
          </View>
          <AppText variant="title" style={{ color: accent }}>
            {triage.title}
          </AppText>
          <AppText variant="body" tone="secondary">
            {triage.summary}
          </AppText>
          <View style={{ height: 1, backgroundColor: colors.separator }} />
          <AppText variant="callout" weight="semibold">
            What to do
          </AppText>
          <AppText variant="body" tone="secondary">
            {actionFor(triage.level)}
          </AppText>
        </Panel>

        {reminderOff === true ? (
          <Panel style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Icon name="bell" size={20} color={colors.primary} />
              <AppText variant="callout" weight="semibold" style={{ flex: 1 }}>
                Make this monthly
              </AppText>
            </View>
            <AppText variant="footnote" tone="secondary">
              A quiet reminder, once a month. No streaks, no scores.
            </AppText>
            <Button
              label={reminding ? 'Scheduling…' : 'Remind me monthly'}
              size="small"
              disabled={reminding}
              onPress={() => void enableReminder()}
            />
          </Panel>
        ) : reminderOff === false ? (
          <Panel style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
            <Icon name="bell" size={20} color={colors.primary} />
            <View style={{ flex: 1, gap: space.xs }}>
              <AppText variant="callout" weight="semibold">
                Monthly reminder on
              </AppText>
              <AppText variant="footnote" tone="tertiary">
                A quiet reminder once a month. No streaks, no scores.
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Turn off monthly reminder"
                accessibilityState={{ disabled: reminding }}
                disabled={reminding}
                hitSlop={8}
                onPress={() => void disableReminder()}
                style={{ alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 }}
              >
                <AppText variant="footnote" tone="secondary">
                  {reminding ? 'Turning off…' : 'Turn off'}
                </AppText>
              </Pressable>
            </View>
          </Panel>
        ) : null}

        <View style={{ gap: space.sm }}>
          <AppText variant="caption" tone="tertiary">
            {abnormal.length === 0 ? 'Findings' : abnormal.length + (abnormal.length === 1 ? ' finding' : ' findings')}
          </AppText>
          <Panel style={{ paddingVertical: 0 }}>
            {abnormal.length === 0 ? (
              <View style={{ paddingVertical: space.md }}>
                <AppText variant="callout" tone="secondary">
                  Nothing new or different was logged.
                </AppText>
              </View>
            ) : (
              abnormal.map((finding, index) => (
                <View
                  key={finding.kind}
                  style={{
                    gap: 2,
                    paddingVertical: space.md,
                    borderBottomWidth: index === abnormal.length - 1 ? 0 : 1,
                    borderBottomColor: colors.separator,
                  }}
                >
                  <AppText variant="callout">{CATEGORY_BY_KIND[finding.kind].title}</AppText>
                  <AppText variant="footnote" tone="secondary">
                    {describe(finding)}
                  </AppText>
                  {finding.notes ? (
                    <AppText variant="footnote" tone="tertiary">
                      {finding.notes}
                    </AppText>
                  ) : null}
                </View>
              ))
            )}
          </Panel>
        </View>

        {session.notes ? (
          <Panel style={{ gap: space.xs }}>
            <AppText variant="caption" tone="tertiary">
              Your note
            </AppText>
            <AppText variant="callout" tone="secondary">
              {session.notes}
            </AppText>
          </Panel>
        ) : null}

        <Panel style={{ gap: space.sm }}>
          <AppText variant="caption" tone="tertiary">
            This check
          </AppText>
          <AppText variant="footnote" tone="secondary">
            {new Date(session.completedAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </AppText>
          <AppText variant="footnote" tone="tertiary">
            {session.cameraUsed ? 'Camera technique check used' : 'Guided without camera'}
            {session.corrections > 0 ? ' · ' + session.corrections + ' corrections' : ''}
            {' · ' + session.stepsCompleted.length + ' steps completed'}
          </AppText>
        </Panel>

        <Panel style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Icon name="info" size={18} color={colors.textTertiary} />
            <AppText variant="footnote" tone="tertiary" style={{ flex: 1 }}>
              {DISCLAIMER}
            </AppText>
          </View>
        </Panel>

        <Button label="Share with a clinician" variant="secondary" onPress={() => void share()} />
        <Button label="Done" onPress={() => router.replace('/(tabs)/health' as never)} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete this check"
          onPress={() => setDeleteOpen(true)}
          style={{ alignSelf: 'center', paddingVertical: space.sm }}
        >
          <AppText variant="footnote" tone="danger">
            Delete this check
          </AppText>
        </Pressable>
      </View>

      <ConfirmDialog
        visible={deleteOpen}
        title="Delete this check?"
        message="This removes the check and its findings from this phone. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={() => void remove()}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false);
        }}
      />
    </Screen>
  );
}