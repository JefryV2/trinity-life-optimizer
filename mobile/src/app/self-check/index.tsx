import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chips } from '@/components/ui/chips';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { Switch } from '@/components/ui/switch';
import { TimeSheet } from '@/components/ui/time-sheet';
import { useHealth } from '@/features/health/use-health';
import {
  DEFAULT_SELF_CHECK_SETTINGS,
  loadSessions,
  loadSettings,
  saveSettings,
} from '@/features/self-check/storage';
import { cancelSelfCheckReminders, syncSelfCheckReminders } from '@/features/self-check/reminders';
import type { SelfCheckSession, SelfCheckSettings } from '@/features/self-check/types';
import { radius, space, useTheme } from '@/theme';

const FIXED_DAYS = ['1', '7', '14', '21', '28'];

const periodEnd = (cycle: {
  cycle_start_date: string;
  cycle_end_date?: string | null;
  period_length_days?: number | null;
} | undefined): string | null => {
  if (!cycle) return null;
  if (cycle.cycle_end_date) return cycle.cycle_end_date;
  const start = new Date(`${cycle.cycle_start_date}T12:00:00`);
  if (!Number.isFinite(start.getTime())) return null;
  const days = Math.max(1, cycle.period_length_days ?? 5);
  return new Date(start.getTime() + (days - 1) * 86_400_000).toISOString().slice(0, 10);
};

const timeLabel = (hour: number): string => {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const normal = hour % 12 === 0 ? 12 : hour % 12;
  return `${normal}:00 ${suffix}`;
};

const CheckRow = ({
  checked,
  label,
  detail,
  onPress,
}: {
  checked: boolean;
  label: string;
  detail?: string;
  onPress: () => void;
}) => {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: 'row', gap: space.md, minHeight: 44, alignItems: 'flex-start' }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: radius.small,
          borderWidth: 1,
          borderColor: checked ? colors.primary : colors.border,
          backgroundColor: checked ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 2,
        }}
      >
        {checked ? <Icon name="check" size={15} color={colors.onPrimary} /> : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="callout">{label}</AppText>
        {detail ? (
          <AppText variant="footnote" tone="tertiary">
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
};

export default function SelfCheckIntroScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const health = useHealth({ fetch: false });
  const [settings, setSettings] = useState<SelfCheckSettings>(DEFAULT_SELF_CHECK_SETTINGS);
  const [lastSession, setLastSession] = useState<SelfCheckSession | null>(null);
  const [adult, setAdult] = useState(false);
  const [cameraConsent, setCameraConsent] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadSettings(), loadSessions()])
        .then(([stored, sessions]) => {
          if (!active) return;
          setSettings(stored);
          setLastSession(sessions[0] ?? null);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const latestCycle = health.data?.cycles?.[0];
  const lastPeriodEnd = periodEnd(latestCycle);
  const timeDate = useMemo(() => {
    const date = new Date();
    date.setHours(settings.hour, 0, 0, 0);
    return date;
  }, [settings.hour]);

  const persist = async (patch: Partial<SelfCheckSettings>) => {
    const next = { ...settings, ...patch };
    const reminderChanged =
      'enabled' in patch || 'hour' in patch || 'anchor' in patch || 'day' in patch;
    setSettings(next);
    await saveSettings(next);
    if (!reminderChanged) return;
    if (!next.enabled) {
      await cancelSelfCheckReminders();
      setReminderMessage(null);
      return;
    }
    try {
      const count = await syncSelfCheckReminders({ settings: next, lastPeriodEnd });
      if (count === 0) {
        const corrected = { ...next, enabled: false };
        setSettings(corrected);
        await saveSettings(corrected);
        setReminderMessage('Notifications are off. Turn them on in system settings to get a reminder.');
      } else {
        setReminderMessage(`${count} quiet reminders scheduled.`);
      }
    } catch {
      const corrected = { ...next, enabled: false };
      setSettings(corrected);
      await saveSettings(corrected);
      setReminderMessage('Could not schedule the reminder. Try again in a moment.');
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      await saveSettings({ ...settings, onboarded: true });
      if (settings.enabled) {
        void syncSelfCheckReminders({ settings, lastPeriodEnd, requestPermission: false }).catch(
          () => undefined,
        );
      }
      router.push({
        pathname: '/self-check/session',
        params: {
          startedAt: new Date().toISOString(),
          camera: settings.camera ? '1' : '0',
          periodEnd: lastPeriodEnd ?? '',
        },
      } as never);
    } finally {
      setBusy(false);
    }
  };

  const canStart = adult && (!settings.camera || cameraConsent);

  return (
    <Screen>
      <PageHeader title="Breast check" back="/(tabs)/health" rule />

      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <AppText variant="title">Know your normal.</AppText>
          <AppText variant="body" tone="secondary">
            A monthly six-minute check helps you notice what is usual for you. It is not a diagnosis and it
            does not replace a clinical exam or mammogram.
          </AppText>
        </View>

        {lastSession ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your last check"
            onPress={() =>
              router.push({ pathname: '/self-check/summary', params: { id: lastSession.id } } as never)
            }
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Icon name="check" size={20} color={colors.primary} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="callout" weight="bold">
                  Last check
                </AppText>
                <AppText variant="footnote" tone="tertiary">
                  {new Date(lastSession.completedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </AppText>
              </View>
              <Icon name="chevron" size={18} color={colors.textTertiary} />
            </Panel>
          </Pressable>
        ) : null}

        <Panel style={{ gap: space.md }}>
          <AppText variant="caption" tone="tertiary">
            What you will do
          </AppText>
          {[
            'Look in a mirror, then feel standing and lying down.',
            'Use the pads of three fingers, not your palm.',
            'Log anything that is new or different from your normal.',
          ].map((line, index) => (
            <View key={line} style={{ flexDirection: 'row', gap: space.md }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: radius.pill,
                  backgroundColor: colors.surfaceSunken,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText variant="footnote" tone="primary">
                  {index + 1}
                </AppText>
              </View>
              <AppText variant="callout" style={{ flex: 1 }}>
                {line}
              </AppText>
            </View>
          ))}
        </Panel>

        <Panel style={{ gap: space.md }}>
          <AppText variant="caption" tone="tertiary">
            Before you start
          </AppText>
          <AppText variant="footnote" tone="tertiary">
            Pregnancy, breastfeeding, and some conditions change what is normal. Ask a clinician what to watch
            for if any of these apply to you.
          </AppText>
          <CheckRow
            checked={adult}
            onPress={() => setAdult((value) => !value)}
            label="I am 18 or older"
            detail="This check is written for adults. If you are younger, ask a clinician what is right for you."
          />
          {settings.camera ? (
            <CheckRow
              checked={cameraConsent}
              onPress={() => setCameraConsent((value) => !value)}
              label="I understand the camera sees my torso"
              detail="Frames stay inside the on-device camera view and are not saved by the app. Only a hand silhouette is shown. You can turn the camera off."
            />
          ) : null}
        </Panel>

        <Panel style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="callout" weight="bold">
                Camera technique check
              </AppText>
              <AppText variant="footnote" tone="tertiary">
                Optional. Corrects palm, fist, and finger position in real time.
              </AppText>
            </View>
            <Switch
              value={settings.camera}
              onValueChange={(value) => void persist({ camera: value })}
              accessibilityLabel="Use camera during the check"
            />
          </View>
          <AppText variant="footnote" tone="tertiary">
            The camera only coaches hand shape and rough position. It cannot check pressure, feel tissue, or
            tell you whether a lump is harmless.
          </AppText>
        </Panel>

        <Panel style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="callout" weight="bold">
                Monthly reminder
              </AppText>
              <AppText variant="footnote" tone="tertiary">
                {settings.enabled
                  ? `On · ${timeLabel(settings.hour)} · next six scheduled`
                  : 'Off · no reminders scheduled'}
              </AppText>
            </View>
            <Switch
              value={settings.enabled}
              onValueChange={(value) => void persist({ enabled: value })}
              accessibilityLabel="Monthly breast check reminder"
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change reminder time"
            onPress={() => setTimeOpen(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 44,
              borderTopWidth: 1,
              borderTopColor: colors.separator,
              paddingTop: space.md,
            }}
          >
            <AppText variant="callout" tone="secondary">
              Time
            </AppText>
            <AppText variant="callout" tone="primary">
              {timeLabel(settings.hour)}
            </AppText>
          </Pressable>

          <View style={{ gap: space.sm }}>
            <AppText variant="footnote" tone="tertiary">
              {lastPeriodEnd
                ? 'Timed four days after your period ends, when tenderness is usually lower.'
                : 'No cycle logged yet. Pick a day that stays easy to remember.'}
            </AppText>
            <Chips
              options={[
                { value: 'cycle', label: 'After period' },
                { value: 'fixed', label: 'Fixed day' },
              ]}
              value={settings.anchor}
              onChange={(value) => void persist({ anchor: value as 'cycle' | 'fixed' })}
            />
            {settings.anchor === 'fixed' ? (
              <Chips
                options={FIXED_DAYS.map((day) => ({ value: day, label: day }))}
                value={String(settings.day)}
                onChange={(value) => void persist({ day: Number(value) })}
              />
            ) : null}
            {reminderMessage ? (
              <AppText variant="footnote" tone="secondary">
                {reminderMessage}
              </AppText>
            ) : null}
          </View>
        </Panel>

        <Button
          label="Start check"
          onPress={() => void start()}
          loading={busy}
          disabled={!canStart}
        />
        {!adult || (settings.camera && !cameraConsent) ? (
          <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
            Confirm the checks above to continue.
          </AppText>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open check history"
          onPress={() => router.push('/self-check/history' as never)}
          style={{ alignSelf: 'center', paddingVertical: space.sm }}
        >
          <AppText variant="footnote" tone="secondary">
            Past checks
          </AppText>
        </Pressable>

        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          This check cannot rule out cancer. If you notice a new lump, skin change, or nipple change, contact a
          clinician even if the app says your check was clear.
        </AppText>
      </View>

      <TimeSheet
        visible={timeOpen}
        value={timeDate}
        onClose={() => setTimeOpen(false)}
        onSelect={(date) => void persist({ hour: date.getHours() })}
      />
    </Screen>
  );
}