import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { DetailHeader } from '@/components/ui/detail-header';
import { Icon } from '@/components/ui/icon';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { useProfile } from '@/features/profile/use-profile';
import { useTargets, useUpdateTargets } from '@/features/targets/use-targets';
import { formatNumber } from '@/lib/format';
import {
  DEFAULT_TARGETS,
  targetsFromPreferences,
  type TargetKey,
  type Targets,
} from '@/lib/targets';
import { fonts, radius, space, useTheme } from '@/theme';

type Row = {
  key: TargetKey;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
};

const HEALTH_ROWS: Row[] = [
  {
    key: 'sleepHours',
    label: 'Sleep',
    hint: 'Hours a night you are aiming for',
    min: 4,
    max: 12,
    step: 0.5,
    format: (value) => `${value} h`,
  },
  {
    key: 'steps',
    label: 'Steps',
    hint: 'Daily step target',
    min: 1000,
    max: 20000,
    step: 500,
    format: (value) => formatNumber(value),
  },
  {
    key: 'waterMl',
    label: 'Water',
    hint: 'Millilitres a day',
    min: 1000,
    max: 5000,
    step: 250,
    format: (value) => `${formatNumber(value)} ml`,
  },
  {
    key: 'exerciseMinutes',
    label: 'Movement',
    hint: 'Minutes of exercise a day',
    min: 10,
    max: 120,
    step: 5,
    format: (value) => `${value} min`,
  },
];

const WEALTH_ROWS: Row[] = [
  {
    key: 'savingsRatePct',
    label: 'Savings rate',
    hint: 'Share of income you want to keep',
    min: 5,
    max: 60,
    step: 1,
    format: (value) => `${value}%`,
  },
  {
    key: 'bufferPct',
    label: 'Buffer',
    hint: 'Held back from safe-to-spend',
    min: 0,
    max: 50,
    step: 1,
    format: (value) => `${value}%`,
  },
];

const ALL_ROWS: Row[] = [...HEALTH_ROWS, ...WEALTH_ROWS];

const areEqual = (a: Targets, b: Targets) =>
  (Object.keys(a) as TargetKey[]).every((key) => a[key] === b[key]);

const StepperButton = ({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: 'minus' | 'plus';
  disabled: boolean;
  onPress: () => void;
}) => {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.38 : pressed ? 0.55 : 1,
      })}
    >
      <Icon name={icon} size={18} color={colors.textSecondary} />
    </Pressable>
  );
};

export default function TargetsScreen() {
  const { colors } = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data: targets, isPending, isError, error, refetch } = useTargets();
  const { data: profileData } = useProfile();
  const updateTargets = useUpdateTargets();
  // Which numbers the user actually chose, vs. inherited from a goal or default.
  const stored = targetsFromPreferences(profileData?.profile?.data_preferences ?? null);
  // Nothing is written until Done. Rows are read-only outside edit mode and the
  // draft only exists while the user is deliberately changing numbers.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Targets>(DEFAULT_TARGETS);
  const [rowError, setRowError] = useState<{ key: TargetKey; message: string } | null>(null);

  const value = editing ? draft : targets ?? DEFAULT_TARGETS;
  const dirty = editing && targets ? !areEqual(draft, targets) : false;

  // Arriving from the savings next-step marks the money controls. Scrolling
  // them to the top hid the only close button on the screen.
  const savingsFocused = focus === 'savings';

  const sourceOf = (key: TargetKey) => {
    if (stored[key] !== undefined) return 'Your setting';
    if (targets && targets[key] !== DEFAULT_TARGETS[key]) return 'From an older goal';
    return 'Default';
  };

  const beginEdit = () => {
    if (!targets) return;
    setDraft(targets);
    setRowError(null);
    setEditing(true);
    AccessibilityInfo.announceForAccessibility(
      'Editing targets. Use the plus and minus buttons to adjust each one, then tap Done.',
    );
  };

  const adjust = (row: Row, direction: -1 | 1) => {
    const current = value[row.key];
    const next = Math.min(
      row.max,
      Math.max(row.min, Number((current + direction * row.step).toFixed(2))),
    );
    if (next === current) return;
    setDraft((previous) => ({ ...previous, [row.key]: next }));
    if (rowError?.key === row.key) setRowError(null);
    AccessibilityInfo.announceForAccessibility(`${row.label} ${row.format(next)}`);
  };

  const done = () => {
    const invalid = ALL_ROWS.find((row) => {
      const number = draft[row.key];
      return !Number.isFinite(number) || number < row.min || number > row.max;
    });

    if (invalid) {
      const message = `${invalid.label} must be between ${invalid.format(
        invalid.min,
      )} and ${invalid.format(invalid.max)}.`;
      setRowError({ key: invalid.key, message });
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }

    setRowError(null);
    if (!dirty) {
      setEditing(false);
      AccessibilityInfo.announceForAccessibility('No changes to save.');
      return;
    }

    updateTargets.mutate(draft, {
      onSuccess: () => {
        setEditing(false);
        AccessibilityInfo.announceForAccessibility('Targets saved.');
        toast.show('Targets saved.');
      },
      onError: (caught) => {
        AccessibilityInfo.announceForAccessibility(caught.message);
      },
    });
  };

  const renderRows = (rows: Row[]) =>
    rows.map((row, index) => {
      const current = value[row.key];
      const last = index === rows.length - 1;
      const rowStyle = {
        gap: space.xs,
        paddingVertical: space.md,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.separator,
      } as const;
      const source = `${sourceOf(row.key)} · ${row.format(row.min)} to ${row.format(row.max)}`;

      const label = (
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="callout">{row.label}</AppText>
          <AppText variant="footnote" tone="tertiary" numberOfLines={1}>
            {row.hint}
          </AppText>
        </View>
      );
      const errorText =
        rowError?.key === row.key ? (
          <AppText
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            variant="footnote"
            tone="danger"
          >
            {rowError.message}
          </AppText>
        ) : null;

      if (!editing) {
        // The header's Edit button already waits for the query. The rows must
        // agree, or a tap lands on the default numbers and silently does nothing.
        const ready = Boolean(targets) && !isPending;
        return (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            accessibilityLabel={`${row.label}, ${row.format(current)}. ${row.hint}. ${sourceOf(
              row.key,
            )}.`}
            accessibilityHint={
              ready ? 'Opens all targets for editing' : 'Your targets are still loading'
            }
            disabled={!ready}
            onPress={beginEdit}
            style={({ pressed }) => [rowStyle, { opacity: !ready ? 0.55 : pressed ? 0.55 : 1 }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              {label}
              <AppText
                variant="callout"
                tone="secondary"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {row.format(current)}
              </AppText>
              <Icon name="chevron" size={16} color={colors.textTertiary} />
            </View>
            <AppText variant="caption" tone="tertiary">
              {source}
            </AppText>
          </Pressable>
        );
      }

      return (
        <View key={row.key} style={rowStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            {label}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <StepperButton
                label={`Decrease ${row.label}`}
                icon="minus"
                disabled={current <= row.min}
                onPress={() => adjust(row, -1)}
              />
              <AppText
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={row.label}
                accessibilityValue={{ text: row.format(current) }}
                accessibilityHint={`Swipe up or down to change. Range ${row.format(
                  row.min,
                )} to ${row.format(row.max)}.`}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName === 'increment') adjust(row, 1);
                  if (event.nativeEvent.actionName === 'decrement') adjust(row, -1);
                }}
                variant="callout"
                style={{ minWidth: 56, textAlign: 'center', fontVariant: ['tabular-nums'] }}
              >
                {row.format(current)}
              </AppText>
              <StepperButton
                label={`Increase ${row.label}`}
                icon="plus"
                disabled={current >= row.max}
                onPress={() => adjust(row, 1)}
              />
            </View>
          </View>
          <AppText variant="caption" tone="tertiary">
            {source}
          </AppText>
          {errorText}
        </View>
      );
    });

  return (
    <Screen
      contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.xxl, gap: space.lg }}
    >
      <DetailHeader
        title="Targets"
        fallback="/(tabs)/more"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? 'Done editing targets' : 'Edit targets'}
            accessibilityHint={
              editing
                ? 'Saves your changes and closes edit mode'
                : 'Opens all targets for editing'
            }
            accessibilityState={{
              disabled: editing ? updateTargets.isPending : !targets || isPending,
            }}
            disabled={editing ? updateTargets.isPending : !targets || isPending}
            hitSlop={8}
            onPress={editing ? done : beginEdit}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              justifyContent: 'center',
              alignItems: 'flex-end',
              opacity: editing && updateTargets.isPending ? 0.5 : pressed ? 0.6 : 1,
            })}
          >
            <AppText variant="callout" tone="primary" style={{ fontFamily: fonts.bold }}>
              {editing ? (updateTargets.isPending ? 'Saving…' : 'Done') : 'Edit'}
            </AppText>
          </Pressable>
        }
      />

      {isPending ? <LoadingState rows={3} /> : null}
      {isError ? <ErrorState message={error.message} onRetry={refetch} /> : null}

      <View style={{ gap: space.xs }}>
        <AppText variant="body" tone="secondary">
          One set of numbers, used by your score, every ring and every report.
        </AppText>
        <AppText variant="footnote" tone="tertiary">
          {editing
            ? 'Use − and + to adjust each target, then tap Done to save.'
            : 'Tap a target to change it'}
        </AppText>
      </View>

      <Panel padded={false} style={{ paddingHorizontal: space.lg }}>
        {renderRows(HEALTH_ROWS)}
      </Panel>

      <View style={{ gap: space.lg }}>
        <AppText variant="headline" tone={savingsFocused ? 'primary' : undefined}>
          Money
        </AppText>
        <Panel
          padded={false}
          style={[
            { paddingHorizontal: space.lg },
            savingsFocused ? { borderWidth: 1, borderColor: colors.primary } : null,
          ]}
        >
          {renderRows(WEALTH_ROWS)}
        </Panel>
      </View>

      {updateTargets.isError ? (
        <AppText
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          variant="footnote"
          tone="danger"
        >
          {updateTargets.error.message}
        </AppText>
      ) : null}

      {!editing ? (
        <Button
          label="Restore defaults"
          variant="ghost"
          disabled={updateTargets.isPending || areEqual(value, DEFAULT_TARGETS)}
          onPress={() => {
            updateTargets.mutate(DEFAULT_TARGETS, {
              onSuccess: () => {
                AccessibilityInfo.announceForAccessibility('Defaults restored.');
                toast.show('Defaults restored.');
              },
            });
          }}
        />
      ) : null}

      <AppText variant="footnote" tone="tertiary">
        Targets update your score when you tap Done. Old records keep the numbers they were logged
        with.
      </AppText>
    </Screen>
  );
}