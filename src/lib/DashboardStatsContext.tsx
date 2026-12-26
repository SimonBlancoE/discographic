import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { getDashboardBadgeGenres } from '../../shared/contracts/dashboardStats.js';
import type { DashboardStats } from '../../shared/contracts/dashboardStats.js';
import { useAuth } from './AuthContext';
import { api } from './api';
import { getErrorMessage } from './errors';
import type { ChildrenProp, DashboardStatsContextValue } from './types';

const DashboardStatsContext = createContext<DashboardStatsContextValue | null>(null);

export function DashboardStatsProvider({ children }: ChildrenProp) {
  const { accountUnavailable, discogsConfigured, currency } = useAuth();
  const onDashboard = useLocation().pathname === '/';
  const request = useRef<AbortController | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!discogsConfigured || accountUnavailable) {
      setStats(null);
      setError(null);
      setLoading(false);
      return null;
    }

    setLoading(true);

    try {
      const payload = await api.getStats(currency, controller.signal);
      if (controller.signal.aborted) return null;
      setStats(payload);
      setError(null);
      return payload;
    } catch (nextError) {
      if (controller.signal.aborted) return null;
      setStats(null);
      setError(new Error(getErrorMessage(nextError)));
      return null;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [accountUnavailable, discogsConfigured, currency]);

  useEffect(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]);

  // Ratings, notes, prices or Wantlist decisions may have changed while
  // browsing. Refresh once on return, not after every individual edit.
  const previous = useRef(onDashboard);
  useEffect(() => {
    if (onDashboard && !previous.current) void refresh();
    previous.current = onDashboard;
  }, [onDashboard, refresh]);

  const badgeGenres = useMemo(() => getDashboardBadgeGenres(stats), [stats]);

  const value = useMemo<DashboardStatsContextValue>(() => ({
    stats,
    badgeGenres,
    loading,
    error,
    refresh
  }), [stats, badgeGenres, loading, error, refresh]);

  return <DashboardStatsContext.Provider value={value}>{children}</DashboardStatsContext.Provider>;
}

export function useDashboardStats() {
  const context = useContext(DashboardStatsContext);
  if (!context) {
    throw new Error('useDashboardStats must be used within DashboardStatsProvider');
  }
  return context;
}
