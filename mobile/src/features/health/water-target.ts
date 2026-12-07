/**
 * Keeps today's hydration row in step with the user's water target.
 *
 * The target itself lives in `profiles.data_preferences.targets` now. This
 * mirror exists for the web app, which still reads `hydration_records.target_ml`
 * and would otherwise show yesterday's number. One writer, one mirror.
 *
 * TODO(web-parity): delete once the web hydration widget reads preferences.
 */
import { isoDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';

export async function mirrorWaterTarget(userId: string, targetMl: number): Promise<void> {
  const today = isoDate();
  const existing = await supabase
    .from('hydration_records')
    .select('id')
    .eq('user_id', userId)
    .eq('date', today)
    .maybeSingle();

  if (existing.data?.id) {
    const { error } = await supabase
      .from('hydration_records')
      .update({ target_ml: targetMl, updated_at: new Date().toISOString() })
      .eq('id', existing.data.id);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from('hydration_records').insert({
    user_id: userId,
    date: today,
    water_intake_ml: 0,
    target_ml: targetMl,
    cups_consumed: 0,
  });
  if (error) throw new Error(error.message);
}