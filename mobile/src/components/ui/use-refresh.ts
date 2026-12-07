import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Pull-to-refresh should follow the gesture, not every background refetch.
 * React Query refetches on mount and after writes while cached data stays on
 * screen; binding RefreshControl to `isRefetching` makes the native spinner
 * appear on its own, which reads as a second load.
 */
export const useRefresh = (refresh: () => Promise<unknown>) => {
  const [refreshing, setRefreshing] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onRefresh = useCallback(() => {
    if (running.current) return;
    running.current = true;
    setRefreshing(true);
    void Promise.resolve(refresh()).finally(() => {
      running.current = false;
      if (mounted.current) setRefreshing(false);
    });
  }, [refresh]);

  return { refreshing, onRefresh };
};
