import { useCallback, useEffect, useState } from 'react';
import { localToday } from '@/lib/locationFilter';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { computeHostStats, type HostStatsResult, type StatsAssignment, type StatsBooking } from '@/lib/hostStats';
import type { AwayDate } from '@/lib/awayDates';

interface HostStats extends HostStatsResult {
  loading: boolean;
}

const EMPTY: HostStatsResult = {
  awaitingAnswer: 0,
  firstAwaitingArrival: null,
  confirmedBookings: 0,
  upcomingArrivals: 0,
  studentsHosted: 0,
  confirmedFutureEarnings: 0,
  paymentsReceived: 0,
  potentialEarnings: 0,
  nextArrival: null,
};

const BOOKING_FIELDS =
  'id, booking_reference, arrival_date, departure_date, number_of_nights, location, country_of_students, number_of_students, status, bed_type';

const PAGE = 1000;

/** Load every row, a page at a time (Supabase stops at 1,000 per request). */
async function loadAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>) {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return all;
}

export const useHostStats = () => {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<HostStats>({ ...EMPTY, loading: true });

  const fetchStats = useCallback(async () => {
    if (!user) return;
    try {
      const today = localToday();

      const [bonusRes, awayRes, assignments, openBookings] = await Promise.all([
        supabase.from('host_location_bonuses').select('location, bonus_per_night').eq('host_id', user.id),
        // Missing table = no away dates, so the dashboard still loads
        supabase.from('host_away_dates').select('start_date, end_date').eq('host_id', user.id),
        loadAll<StatsAssignment>((from, to) =>
          supabase
            .from('booking_hosts')
            .select(`booking_id, response, students_assigned, approved_at, paid_at, paid_amount, locked_rate, locked_bonus_per_night, bookings!inner(${BOOKING_FIELDS})`)
            .eq('host_id', user.id)
            .order('id')
            .range(from, to) as any,
        ),
        loadAll<StatsBooking>((from, to) =>
          supabase
            .from('bookings')
            .select(BOOKING_FIELDS)
            .gte('departure_date', today)
            .not('status', 'in', '(cancelled,completed)')
            .order('id')
            .range(from, to) as any,
        ),
      ]);

      const result = computeHostStats({
        today,
        profile: profile || {},
        bonuses: bonusRes.data || [],
        awayDates: (awayRes.data || []) as AwayDate[],
        assignments,
        openBookings,
      });
      setStats({ ...result, loading: false });
    } catch (error) {
      console.error('Error fetching host stats:', error);
      setStats((prev) => ({ ...prev, loading: false }));
    }
  }, [user, profile]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, refetchStats: fetchStats };
};
