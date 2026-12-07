import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { mirrorWaterTarget } from '@/features/health/water-target';
import type { Json } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_TARGETS,
  resolveTargets,
  targetsFromPreferences,
  type GoalLike,
  type Targets,
} from '@/lib/targets';
import { useAuth } from '@/providers/auth-provider';

const targetsKey = (userId: string | undefined) => ['targets', userId] as const;

/**
 * One place to read the numbers every screen compares against.
 *
 * The query resolves preferences, legacy goals and the hydration row into a
 * single `Targets`. Screens must not fall back to their own constants: an
 * absent value here means a default, never a decision for the screen to make.
 */
export const useTargets = () => {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: targetsKey(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Targets> => {
      const [profile, goals, hydration] = await Promise.all([
        supabase
          .from('profiles')
          .select('data_preferences')
          .eq('user_id', userId!)
          .maybeSingle(),
        supabase
          .from('health_goals')
          .select('goal_type,unit,target_value,status,created_at')
          .eq('user_id', userId!)
          .eq('status', 'active'),
        supabase
          .from('hydration_records')
          .select('target_ml')
          .eq('user_id', userId!)
          .order('date', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      return resolveTargets({
        preferences: profile.data?.data_preferences,
        goals: (goals.data ?? []) as GoalLike[],
        hydrationTargetMl: hydration.data?.target_ml ?? null,
      });
    },
  });
};

/**
 * Writes only the keys it is given, merged into `data_preferences.targets`,
 * so changing water never resets sleep.
 */
export const useUpdateTargets = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const key = targetsKey(userId);

  return useMutation({
    mutationFn: async (patch: Partial<Targets>): Promise<Targets> => {
      if (!userId) throw new Error('You need to be signed in to set targets.');

      const { data: existing, error: readError } = await supabase
        .from('profiles')
        .select('id,data_preferences')
        .eq('user_id', userId)
        .maybeSingle();
      if (readError) throw new Error(readError.message);

      const preferences = (existing?.data_preferences as Record<string, unknown> | null) ?? {};
      const stored = targetsFromPreferences(preferences);
      const merged = { ...preferences, targets: { ...stored, ...patch } };

      if (existing?.id) {
        const { error } = await supabase
          .from('profiles')
          .update({ data_preferences: merged as unknown as Json, updated_at: new Date().toISOString() })
          .eq('id', existing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from('profiles').insert({
          user_id: userId,
          data_preferences: merged as unknown as Json,
        });
        if (error) throw new Error(error.message);
      }

      // The web app still reads the hydration row; keep it in step.
      if (patch.waterMl) await mirrorWaterTarget(userId, patch.waterMl);

      const cached = queryClient.getQueryData<Targets>(key) ?? resolveTargets({ preferences });
      return { ...cached, ...patch };
    },
    onMutate: (patch) => {
      const previous = queryClient.getQueryData<Targets>(key);
      queryClient.setQueryData<Targets>(key, (old) => ({ ...(old ?? DEFAULT_TARGETS), ...patch }));
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['targets'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
};