import type { QueryClient } from '@tanstack/react-query';

/**
 * One invalidation policy for health writes: the owning screen refreshes now,
 * the aggregates refresh when the user next opens a tab that reads them.
 */
export const invalidateHealth = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: ['health'] });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['insights'] });
  // Goals are a legacy target source, so a new one can move every ring.
  void queryClient.invalidateQueries({ queryKey: ['targets'] });
};