import type { IconName } from '@/components/ui/icon';

/** The plans the product actually sells. Legacy tiers above Premium stay paid. */
const PREMIUM_TIERS = new Set(['Premium', 'Advanced', 'Elite']);

export type PremiumFeatureId = 'voice' | 'photo-meals' | 'deep-insights' | 'weekly-review';

export interface PremiumFeature {
  id: PremiumFeatureId;
  title: string;
  blurb: string;
  icon: IconName;
}

export const PREMIUM_FEATURES: PremiumFeature[] = [
  {
    id: 'voice',
    title: 'Bella, out loud',
    blurb:
      "Talk to Auxo and hear replies in Kokoro's Bella voice. Runs on your phone after a one-time download.",
    icon: 'mic',
  },
  {
    id: 'photo-meals',
    title: 'Photo a meal',
    blurb:
      'Point your camera at a plate. Auxo estimates the ingredients, portions and calories for you.',
    icon: 'camera',
  },
  {
    id: 'deep-insights',
    title: 'The longer arc',
    blurb:
      'Thirty-day trends and correlations show what actually moves your score, not just this week.',
    icon: 'chart',
  },
  {
    id: 'weekly-review',
    title: 'Your week, edited',
    blurb:
      'A seven-day read of what changed, what slipped, and one clear next step.',
    icon: 'calendar',
  },
];

export const FREE_FEATURES = [
  'Your daily score and next step',
  'Health, wealth and people tracking',
  'Seven-day trends and correlations',
  'Food search, meal builder and water',
  'Targets, reminders, self-checks and care guide',
  'Import, export and delete your data',
] as const;

export const PREMIUM_PRICING = {
  monthly: '$7.99',
  yearly: '$59.99',
  yearlyMonthly: '$5.00',
  yearlySaving: '37%',
} as const;

export const SUPPORT_EMAIL = 'support@auxo.app';

/** A web checkout can be dropped in later without shipping a new build. */
export const PREMIUM_CHECKOUT_URL =
  process.env.EXPO_PUBLIC_PREMIUM_URL?.trim() || null;

/**
 * UI entitlement only. A real paywall also needs the billing webhook to own
 * `profiles.tier` and the server to reject paid writes for free accounts.
 */
export const isPremiumTier = (tier: string | null | undefined) =>
  Boolean(tier && PREMIUM_TIERS.has(tier.trim()));

export const featureById = (id: string | undefined) =>
  PREMIUM_FEATURES.find((feature) => feature.id === id);
