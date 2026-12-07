import { useMutation, useQueryClient } from '@tanstack/react-query';

import { invalidateHealth } from '@/features/health/invalidate';
import type { HealthData } from '@/features/health/use-health';
import { isoDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { DEFAULT_TARGETS, type Targets } from '@/lib/targets';
import { useAuth } from '@/providers/auth-provider';

/**
 * Adds (or, with a negative delta, removes) water for today. Used by the
 * hydration screen and by the one-tap quick-log pill, so both paths share
 * the same optimistic caches and the same first-glass target rule.
 */
export const useAddWater = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (millilitres: number) => {
      if (!userId) throw new Error('You need to be signed in to log water.');
      const today = isoDate();
      const existing = await supabase
        .from('hydration_records')
        .select('id,water_intake_ml,target_ml')
        .eq('user_id', userId)
        .eq('date', today)
        .maybeSingle();

      if (existing.data?.id) {
        const current = Number(existing.data.water_intake_ml ?? 0);
        const next = Math.max(0, current + millilitres);
        // Undo on an empty day is a no-op, not a negative row.
        if (next === current) return;
        const { error } = await supabase
          .from('hydration_records')
          .update({
            water_intake_ml: next,
            cups_consumed: Math.round(next / 250),
            last_drink_time: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.data.id);
        if (error) throw new Error(error.message);
      } else {
        if (millilitres <= 0) return;
        // A first glass must not reset the target the user chose.
        const target =
          queryClient.getQueryData<Targets>(['targets', userId])?.waterMl ??
          DEFAULT_TARGETS.waterMl;
        const { error } = await supabase.from('hydration_records').insert({
          user_id: userId,
          date: today,
          water_intake_ml: millilitres,
          target_ml: target,
          cups_consumed: Math.round(millilitres / 250),
          last_drink_time: new Date().toISOString(),
        });
        if (error) throw new Error(error.message);
      }
    },
    onMutate: async (millilitres: number) => {
      if (!userId) return;
      const dashboardKey = ['dashboard', userId];
      const healthKey = ['health', userId];
      await Promise.all([
        queryClient.cancelQueries({ queryKey: dashboardKey }),
        queryClient.cancelQueries({ queryKey: healthKey }),
      ]);
      const previousDashboard = queryClient.getQueryData(dashboardKey);
      const previousHealth = queryClient.getQueryData<HealthData>(healthKey);

      queryClient.setQueryData(dashboardKey, (old) => {
        if (!old || typeof old !== 'object') return old;
        const data = old as { health?: { water?: number } };
        if (!data.health) return old;
        return {
          ...data,
          health: {
            ...data.health,
            water: Math.max(0, Number(data.health.water ?? 0) + millilitres),
          },
        };
      });

      queryClient.setQueryData<HealthData>(healthKey, (old) => {
        if (!old) return old;
        const current = Number(old.hydration?.water_intake_ml ?? 0);
        const next = Math.max(0, current + millilitres);
        const target =
          old.hydration?.target_ml ??
          queryClient.getQueryData<Targets>(['targets', userId])?.waterMl ??
          DEFAULT_TARGETS.waterMl;
        return {
          ...old,
          hydration: {
            id: old.hydration?.id ?? 'optimistic',
            date: old.hydration?.date ?? isoDate(),
            water_intake_ml: next,
            target_ml: target,
            cups_consumed: Math.round(next / 250),
          },
        };
      });

      return { previousDashboard, previousHealth };
    },
    onError: (_error, _millilitres, context) => {
      if (context?.previousDashboard !== undefined) {
        queryClient.setQueryData(['dashboard', userId], context.previousDashboard);
      }
      if (context?.previousHealth !== undefined) {
        queryClient.setQueryData(['health', userId], context.previousHealth);
      }
    },
    onSettled: () => invalidateHealth(queryClient),
  });
};