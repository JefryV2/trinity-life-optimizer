import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ID_KEY = 'auxo.dining.v1.notification-id';
const CHANNEL = 'dining';
const WAIT_MINUTES = 30;

const ensureChannel = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Dining check-in',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    showBadge: false,
  });
};

const cancelStored = async () => {
  try {
    const id = await AsyncStorage.getItem(ID_KEY);
    if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  } finally {
    await AsyncStorage.removeItem(ID_KEY);
  }
};

export const cancelDiningReminder = async (): Promise<void> => {
  try {
    await cancelStored();
  } catch {
    // Storage is best effort here; a stale scheduled id is harmless.
  }
};

/**
 * One quiet check-in while the meal is still happening. It is deliberately a
 * single notification: the user already has enough to do at the table.
 */
export const scheduleDiningReminder = async (): Promise<string | null> => {
  try {
    await cancelStored();
  } catch {
    // Continue: scheduling can still succeed.
  }

  let allowed = false;
  try {
    const current = await Notifications.getPermissionsAsync();
    allowed = current.granted ? true : (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return null;
  }
  if (!allowed) return null;

  const at = new Date(Date.now() + WAIT_MINUTES * 60_000);
  try {
    await ensureChannel();
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Still at the table?',
        body: 'Ready to finish logging this meal?',
        sound: false,
        data: { kind: 'dining', url: '/dining/after' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: CHANNEL,
      },
    });
    await AsyncStorage.setItem(ID_KEY, id).catch(() => undefined);
    return at.toISOString();
  } catch {
    return null;
  }
};

export const diningReminderMinutes = WAIT_MINUTES;
