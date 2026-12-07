import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { Screen } from '@/components/ui/screen';
import { toast } from '@/components/ui/toast';
import {
  cancelDiningReminder,
  diningReminderMinutes,
  scheduleDiningReminder,
} from '@/features/dining/reminder';
import {
  clearDiningPending,
  loadDiningPending,
  saveDiningPending,
  type DiningPending,
} from '@/features/dining/storage';
import { formatNumber } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';

const time = (value: string) =>
  new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export default function DiningSessionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [pending, setPending] = useState<DiningPending | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadDiningPending()
        .then((stored) => {
          if (!active) return;
          setPending(stored);
          setLoaded(true);
        })
        .catch(() => {
          if (active) setLoaded(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const setReminder = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const at = await scheduleDiningReminder();
      if (!at) {
        toast.show('Notifications are off. Turn them on in system settings.');
        return;
      }
      const next = { ...pending, reminderAt: at };
      await saveDiningPending(next);
      setPending(next);
      toast.show('Nudge scheduled');
    } finally {
      setBusy(false);
    }
  };

  const clearReminder = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await cancelDiningReminder();
      const next = { ...pending, reminderAt: null };
      await saveDiningPending(next);
      setPending(next);
    } finally {
      setBusy(false);
    }
  };

  const discard = () => {
    setConfirmDiscard(false);
    void cancelDiningReminder();
    void clearDiningPending();
    setPending(null);
    router.replace('/dining' as never);
  };

  if (!loaded) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg }}>
        <PageHeader title="Dining out" back="/(tabs)/health" rule />
        <AppText variant="callout" tone="secondary">
          Loading this check…
        </AppText>
      </Screen>
    );
  }

  if (!pending) {
    return (
      <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
        <PageHeader title="Dining out" back="/(tabs)/health" rule />
        <Panel style={{ gap: space.md }}>
          <AppText variant="headline">No dining check open</AppText>
          <AppText variant="callout" tone="secondary">
            Start with a photo of the plate before you eat.
          </AppText>
        </Panel>
        <Button label="Start a dining check" onPress={() => router.replace('/dining' as never)} />
      </Screen>
    );
  }

  const elapsed = Math.max(0, Math.floor((now - new Date(pending.startedAt).getTime()) / 60_000));
  const reminderAt = pending.reminderAt ? new Date(pending.reminderAt).getTime() : 0;
  const reminderPast = reminderAt > 0 && reminderAt <= now;
  const reminderScheduled = reminderAt > 0 && !reminderPast;
  const reminderLabel = pending.reminderAt ? time(pending.reminderAt) : '';

  return (
    <Screen contentContainerStyle={{ paddingTop: space.lg, paddingBottom: space.section }}>
      <PageHeader title="Dining out" back="/(tabs)/health" rule />

      <View style={{ gap: space.xs }}>
        <AppText variant="caption" tone="primary">
          AT THE TABLE
        </AppText>
        <AppText variant="title">Enjoy the table.</AppText>
        <AppText variant="callout" tone="secondary">
          {pending.before.length > 0
            ? 'You do not need to keep the app open. When you are done, photograph what is left and check the difference.'
            : 'You do not need to keep the app open. When you are done, add what you ate and check the estimate.'}
        </AppText>
      </View>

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
            <AppText variant="caption" tone="tertiary">
              STARTED {time(pending.startedAt).toUpperCase()}
            </AppText>
            <AppText variant="headline">
              {elapsed < 1 ? 'Just now' : `${elapsed} min at the table`}
            </AppText>
          </View>
        </View>

        {pending.before.length > 0 ? (
          <View style={{ gap: space.xs }}>
            {pending.before.map((item) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: space.md,
                }}
              >
                <AppText variant="callout" style={{ flex: 1 }} numberOfLines={2}>
                  {item.name}
                </AppText>
                <AppText variant="footnote" tone="tertiary">
                  {formatNumber(item.grams)} g before
                </AppText>
              </View>
            ))}
          </View>
        ) : (
          <AppText variant="footnote" tone="tertiary">
            No before-plate read. You can add what you ate after the meal.
          </AppText>
        )}
      </Panel>

      <Button
        label={pending.before.length > 0 ? 'Take the after photo' : 'Add what I ate'}
        onPress={() => router.push('/dining/after' as never)}
      />

      <Panel style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Icon name="bell" size={19} color={colors.primary} />
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="callout">
              {reminderPast ? 'Nudge sent' : reminderScheduled ? 'Nudge scheduled' : 'Need a nudge?'}
            </AppText>
            <AppText variant="footnote" tone="tertiary">
              {reminderPast
                ? `One reminder was sent at ${reminderLabel}.`
                : reminderScheduled
                  ? `I will remind you at ${reminderLabel}.`
                  : `One quiet reminder in ${diningReminderMinutes} minutes.`}
            </AppText>
          </View>
        </View>
        {reminderPast ? (
          <Button
            label="Clear nudge"
            variant="secondary"
            loading={busy}
            onPress={() => void clearReminder()}
          />
        ) : reminderScheduled ? (
          <Button
            label="Cancel nudge"
            variant="secondary"
            loading={busy}
            onPress={() => void clearReminder()}
          />
        ) : (
          <Button
            label={`Nudge me in ${diningReminderMinutes} minutes`}
            variant="secondary"
            loading={busy}
            onPress={() => void setReminder()}
          />
        )}
      </Panel>

      <Button
        label="Discard this check"
        variant="secondary"
        onPress={() => setConfirmDiscard(true)}
      />
      <AppText variant="caption" tone="tertiary" style={{ textAlign: 'center' }}>
        {pending.before.length > 0
          ? 'Nothing is saved to your food log until you review the after photo.'
          : 'Nothing is saved until you add what you ate and review it.'}
      </AppText>

      <ConfirmDialog
        visible={confirmDiscard}
        title="Discard this dining check?"
        message={
          pending.before.length > 0
            ? 'The before-plate estimate will be removed.'
            : 'This dining check will be removed.'
        }
        confirmLabel="Discard"
        cancelLabel="Keep it"
        destructive
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={discard}
      />
    </Screen>
  );
}
