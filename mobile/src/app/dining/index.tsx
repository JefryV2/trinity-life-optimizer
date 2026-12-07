import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chips } from '@/components/ui/chips';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { Switch } from '@/components/ui/switch';
import { DINING_MEALS, mealForDining } from '@/features/dining/meal';
import { cancelDiningReminder, diningReminderMinutes } from '@/features/dining/reminder';
import {
  clearDiningPending,
  loadDiningPending,
  type DiningPending,
} from '@/features/dining/storage';
import { formatDate } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

const STEPS = [
  {
    title: 'Photograph the plate',
    detail: 'Set the phone so the whole plate is in view. Keep faces out of frame.',
  },
  {
    title: 'Eat without logging every bite',
    detail: 'An optional quiet nudge can remind you to come back when you are done.',
  },
  {
    title: 'Photograph what is left',
    detail: 'Auxo estimates the difference, then you check and adjust it before it is saved.',
  },
];

export default function DiningOutScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [meal, setMeal] = useState(mealForDining());
  const [nudge, setNudge] = useState(true);
  const [pending, setPending] = useState<DiningPending | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadDiningPending()
        .then((stored) => {
          if (active) setPending(stored);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const start = () => {
    router.push({
      pathname: '/dining/before',
      params: { meal, nudge: nudge ? '1' : '0' },
    } as never);
  };

  const discard = () => {
    setConfirmDiscard(false);
    void cancelDiningReminder();
    void clearDiningPending();
    setPending(null);
  };

  if (pending) {
    const started = new Date(pending.startedAt);
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <PageHeader title="Dining out" back="/(tabs)/health" rule />
        <Panel style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="food" size={21} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" tone="primary">
                IN PROGRESS
              </AppText>
              <AppText variant="headline">Dining check open</AppText>
            </View>
          </View>
          <AppText variant="callout" tone="secondary">
            {formatDate(started)} · {started.toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}
            {pending.before.length > 0
              ? ` · ${pending.before.length} plate item${pending.before.length === 1 ? '' : 's'} read`
              : ' · no plate read yet'}
          </AppText>
          {pending.reminderAt ? (
            <AppText variant="footnote" tone="tertiary">
              A nudge is set for{' '}
              {new Date(pending.reminderAt).toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              })}
              .
            </AppText>
          ) : null}
          <Button
            label="Take the after photo"
            onPress={() => router.push('/dining/after' as never)}
          />
          <Button
            label="Discard this check"
            variant="secondary"
            onPress={() => setConfirmDiscard(true)}
          />
        </Panel>
        <AppText variant="footnote" tone="tertiary" style={{ textAlign: 'center' }}>
          The session stays on this device until you log it or discard it.
        </AppText>

        <ConfirmDialog
          visible={confirmDiscard}
          title="Discard this dining check?"
          message="The before-plate estimate will be removed."
          confirmLabel="Discard"
          cancelLabel="Keep it"
          destructive
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={discard}
        />
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <PageHeader title="Dining out" back="/(tabs)/health" rule />

      <View style={{ gap: space.sm }}>
        <AppText variant="title">Eat first. Log after.</AppText>
        <AppText variant="body" tone="secondary">
          One photo before, one after. The difference is an estimate of what you actually ate —
          useful when a restaurant meal has too many moving parts to log at the table.
        </AppText>
      </View>

      <Panel style={{ gap: space.lg }}>
        {STEPS.map((step, index) => (
          <View key={step.title} style={{ flexDirection: 'row', gap: space.md }}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceSunken,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="caption" tone="primary">
                {index + 1}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="callout">{step.title}</AppText>
              <AppText variant="footnote" tone="tertiary">
                {step.detail}
              </AppText>
            </View>
          </View>
        ))}
      </Panel>

      <Panel style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Icon name="info" size={18} color={colors.primary} />
          <AppText variant="footnote" tone="secondary" style={{ flex: 1 }}>
            Only the plate is needed. Keep faces and other people out of frame. Photos are read
            for food estimates and are not saved to your log.
          </AppText>
        </View>
        <AppText variant="footnote" tone="tertiary">
          Estimates, not measurements. Sauces, oil, and shared plates are easy to miss. Check
          everything before saving.
        </AppText>
      </Panel>

      <View style={{ gap: space.sm }}>
        <AppText variant="caption" tone="tertiary">
          MEAL
        </AppText>
        <Chips options={DINING_MEALS} value={meal} onChange={setMeal} />
      </View>

      <Panel style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="callout">Nudge me in {diningReminderMinutes} minutes</AppText>
            <AppText variant="footnote" tone="tertiary">
              One quiet reminder to finish this check. You can turn it off here.
            </AppText>
          </View>
          <Switch
            value={nudge}
            onValueChange={setNudge}
            accessibilityLabel="Remind me after the meal"
          />
        </View>
      </Panel>

      <Button label="Start with a plate photo" onPress={start} />
      <AppText variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
        Nothing is logged until you review the estimate. Camera is optional.
      </AppText>
      <AppText variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
        Each check can use two photo reads.
      </AppText>
    </Screen>
  );
}
