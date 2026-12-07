import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { nextCheckDates } from './schedule';
import type { SelfCheckSettings } from './types';

const IDS_KEY = 'auxo.selfcheck.v1.notification-ids';
const CHANNEL = 'self-check';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const ensureChannel = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Monthly check',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    showBadge: false,
  });
};

export const requestSelfCheckPermission = async (): Promise<boolean> => {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
};

const readIds = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(IDS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const cancelIds = async (ids: string[]) => {
  await Promise.all(
    ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)),
  );
  await AsyncStorage.removeItem(IDS_KEY);
};

export const cancelSelfCheckReminders = async (): Promise<void> => {
  await cancelIds(await readIds());
};

/** Schedules the next six check-ins. Six is deliberate: iOS keeps at most 64 pending notifications. */
export const syncSelfCheckReminders = async ({
  settings,
  lastPeriodEnd,
  requestPermission = true,
}: {
  settings: SelfCheckSettings;
  lastPeriodEnd?: string | null;
  requestPermission?: boolean;
}): Promise<number> => {
  await cancelSelfCheckReminders();
  if (!settings.enabled) return 0;

  const allowed = requestPermission
    ? await requestSelfCheckPermission()
    : (await Notifications.getPermissionsAsync()).granted;
  if (!allowed) return 0;

  await ensureChannel();
  const dates = nextCheckDates({ settings, lastPeriodEnd });
  const ids: string[] = [];

  try {
    for (const date of dates) {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Time for your monthly check',
          body: 'A few quiet minutes to notice what is normal for you.',
          sound: false,
          data: { kind: 'self-check', url: '/self-check' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: CHANNEL,
        },
      });
      ids.push(id);
    }
  } catch (error) {
    await cancelIds(ids);
    throw error;
  }

  await AsyncStorage.setItem(IDS_KEY, JSON.stringify(ids));
  return ids.length;
};