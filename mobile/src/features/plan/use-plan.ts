import { useProfile } from '@/features/profile/use-profile';
import { isPremiumTier } from '@/features/plan/plan';
import { useAuth } from '@/providers/auth-provider';

export const usePlan = () => {
  const { user, demo } = useAuth();
  const query = useProfile();
  const tier = query.data?.profile?.tier?.trim() || 'Free';

  return {
    tier,
    tierLabel: demo ? 'Demo' : isPremiumTier(tier) ? 'Premium' : 'Free',
    premium: demo || isPremiumTier(tier),
    demo,
    ready: !user || !query.isPending,
  };
};
