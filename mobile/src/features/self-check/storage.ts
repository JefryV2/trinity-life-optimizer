import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SelfCheckSession, SelfCheckSettings } from './types';

const SESSIONS_KEY = 'auxo.selfcheck.v1.sessions';
const SETTINGS_KEY = 'auxo.selfcheck.v1.settings';

export const DEFAULT_SELF_CHECK_SETTINGS: SelfCheckSettings = {
  enabled: false,
  hour: 20,
  anchor: 'cycle',
  day: 1,
  camera: true,
  onboarded: false,
};

export const newSessionId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const readJson = async <T,>(key: string, fallback: T): Promise<T> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const loadSessions = async (): Promise<SelfCheckSession[]> => {
  const stored = await readJson<SelfCheckSession[]>(SESSIONS_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((session) => Boolean(session?.id && session?.completedAt))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
};

export const getSession = async (id: string): Promise<SelfCheckSession | null> => {
  const sessions = await loadSessions();
  return sessions.find((session) => session.id === id) ?? null;
};

export const saveSession = async (session: SelfCheckSession): Promise<void> => {
  const sessions = await loadSessions();
  const next = [session, ...sessions.filter((item) => item.id !== session.id)].slice(0, 60);
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
};

export const deleteSession = async (id: string): Promise<void> => {
  const sessions = await loadSessions();
  await AsyncStorage.setItem(
    SESSIONS_KEY,
    JSON.stringify(sessions.filter((session) => session.id !== id)),
  );
};

export const loadSettings = async (): Promise<SelfCheckSettings> => {
  const stored = await readJson<Partial<SelfCheckSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SELF_CHECK_SETTINGS, ...stored };
};

export const saveSettings = async (settings: SelfCheckSettings): Promise<void> => {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
};