import { router } from 'expo-router';

import { openAdd, openWealth } from '@/lib/navigation';

/**
 * One registry for the next-step actions the score engine can suggest.
 *
 * The score returns a key; this module decides the label, the hint and where
 * the tap lands. Screens render the registry, they never re-map keys to
 * routes, and every destination can change the input the card is about.
 */
export type ActionKey =
  | 'steps'
  | 'sleep'
  | 'exercise'
  | 'water'
  | 'mental'
  | 'savings'
  | 'spend'
  | 'contact'
  | 'mood';

export interface ActionContext {
  /** False only when the person has no one to contact yet. */
  hasPeople: boolean;
}

export interface ActionSpec {
  label: string;
  hint: string;
  run: (context: ActionContext) => void;
}

export const ACTIONS: Record<ActionKey, ActionSpec> = {
  steps: {
    label: 'Start a walk',
    hint: 'Walk 2,000 more steps',
    run: () => router.push('/walk' as never),
  },
  sleep: {
    label: 'Log sleep',
    hint: 'Get to bed 30 minutes earlier',
    run: () => openAdd('sleep'),
  },
  exercise: {
    label: 'Log a workout',
    hint: 'One 20-minute session',
    run: () => openAdd('exercise'),
  },
  water: {
    label: 'Log water',
    hint: 'One glass, one tap',
    run: () => router.push('/hydration' as never),
  },
  mental: {
    label: 'Log mood',
    hint: 'Log mood and stress',
    run: () => openAdd('mental'),
  },
  mood: {
    label: 'Log how it felt',
    hint: 'Log how it felt',
    run: () => openAdd('mental'),
  },
  savings: {
    label: 'Adjust savings target',
    hint: 'Move a little more into savings',
    run: () => router.push({ pathname: '/targets', params: { focus: 'savings' } } as never),
  },
  spend: {
    label: 'Review spending',
    hint: 'Trim one expense this month',
    run: () => openWealth('expenses'),
  },
  contact: {
    label: 'Log contact',
    hint: 'Message one person',
    run: ({ hasPeople }) => openAdd(hasPeople ? 'interaction' : 'person'),
  },
};

export const isActionKey = (key: string): key is ActionKey => key in ACTIONS;

export const actionFor = (key: string): ActionSpec | null =>
  isActionKey(key) ? ACTIONS[key] : null;
