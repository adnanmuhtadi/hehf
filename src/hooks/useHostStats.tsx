import { useState, useEffect } from 'react';
import { locationOrFilter, localToday } from '@/lib/locationFilter';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { calculateBookingCost } from '@/lib/bookingCost';
import { isAwayDuring, type AwayDate } from '@/lib/awayDates';

interface LocationBonus {
  location: string;
  bonus_per_night: number;
}

interface HostStats {
  pendingBookings: number;
  upcomingArrivals: number;
  totalStudentsHosted: number;
  totalPotentialEarnings: number;
  totalActualEarnings: number;
  totalPaid: number;
  totalOwed: number;
  actionRequiredCount: number;
  loading: boolean;
}

export const useHostStats = (locationFilter?: string) => {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<HostStats>({
    pendingBookings: 0,
    upcomingArrivals: 0,
    totalStudentsHosted: 0,
    totalPotentialEarnings: 0,
    totalActualEarnings: 0,
    totalPaid: 0,
    totalOwed: 0,
    actionRequiredCount: 0,
    loading: true,
  });

  const fetchStats = async () => {
    if (!user) return;

    try {
      const today = localToday();

      // Get host's rate and capacities from profile
      const ratePerStudentPerNight = profile?.rate_per_student_per_night || 0;
      const singleBedCapacity = profile?.single_bed_capacity || 0;
      const sharedBedCapacity = profile?.shared_bed_capacity || 0;
      const preferredLocations = profile?.preferred_locations || [];

      // Fetch location bonuses for this host
      const { data: locationBonuses } = await supabase
        .from('host_location_bonuses')
        .select('location, bonus_per_night')
        .eq('host_id', user.id);

      const bonusMap = new Map<string, number>();
      (locationBonuses || []).forEach((b: LocationBonus) => {
        // Normalize location names by trimming and lowercasing
        bonusMap.set(b.location.trim().toLowerCase(), b.bonus_per_night);
      });

      // Helper to get bonus for a location - check for exact match first, then partial
      const getBonusForLocation = (location: string): number => {
        if (!location) return 0;
        const normalizedLocation = location.trim().toLowerCase();
        
        // First try exact match
        if (bonusMap.has(normalizedLocation)) {
          return bonusMap.get(normalizedLocation) || 0;
        }
        
        // Then try partial matching
        for (const [bonusLoc, bonus] of bonusMap.entries()) {
          if (normalizedLocation.includes(bonusLoc) || bonusLoc.includes(normalizedLocation)) {
            return bonus;
          }
        }
        return 0;
      };

      // Days the host is away (missing table = none, so stats still load)
      const { data: awayRows } = await supabase
        .from('host_away_dates')
        .select('start_date, end_date')
        .eq('host_id', user.id);
      const awayDates: AwayDate[] = awayRows || [];

      // Fetch pending bookings (host hasn't responded yet) — exclude cancelled/past bookings
      // and ones on days the host is away
      const { data: pendingRowsAll } = await supabase
        .from('booking_hosts')
        .select('id, bookings!inner(status, arrival_date, departure_date)')
        .eq('host_id', user.id)
        .eq('response', 'pending')
        .neq('bookings.status', 'cancelled')
        .gte('bookings.departure_date', today);
      const pendingRows = (pendingRowsAll || []).filter((row: any) =>
        !isAwayDuring(awayDates, row.bookings.arrival_date, row.bookings.departure_date));
      const pendingCount = pendingRows.length;

      // Fetch IDs of bookings already assigned to this host
      const { data: assignedIds } = await supabase
        .from('booking_hosts')
        .select('booking_id')
        .eq('host_id', user.id);

      const assignedBookingIds = assignedIds?.map((a: any) => a.booking_id) || [];

      // Count available bookings not yet assigned to this host (matching preferred locations)
      let availableCount = 0;
      let actionQuery = supabase
        .from('bookings')
        .select('*', { count: 'exact', head: true })
        .neq('status', 'cancelled')
        .gte('departure_date', today);

      if (preferredLocations.length > 0) {
        const locationFilters = [locationOrFilter(preferredLocations)];
        actionQuery = actionQuery.or(locationFilters.join(','));
      }

      if (assignedBookingIds.length > 0) {
        actionQuery = actionQuery.not('id', 'in', `(${assignedBookingIds.join(',')})`);
      }

      const { count: availableBookingCount } = await actionQuery;
      availableCount = availableBookingCount || 0;

      // Fetch upcoming arrivals (accepted bookings with future arrival dates)
      const { data: upcomingData } = await supabase
        .from('booking_hosts')
        .select(`
          id,
          bookings!inner(arrival_date)
        `)
        .eq('host_id', user.id)
        .eq('response', 'accepted')
        .gte('bookings.arrival_date', today)
        .neq('bookings.status', 'cancelled');

      // Earnings only count bookings an admin has approved the host for.
      // Saying "I can host" alone doesn't mean the students are coming.
      const { data: acceptedBookingsData } = await supabase
        .from('booking_hosts')
        .select(`
          students_assigned,
          paid_at,
          paid_amount,
          bookings!inner(number_of_nights, arrival_date, departure_date, location, bed_type, status)
        `)
        .eq('host_id', user.id)
        .eq('response', 'accepted')
        .not('approved_at', 'is', null)
        .neq('bookings.status', 'cancelled');

      // Calculate actual earnings from accepted bookings (using bed capacity)
      let paidTotal = 0;
      let owedTotal = 0;
      let totalStudents = 0;
      
      if (acceptedBookingsData && ratePerStudentPerNight > 0) {
        acceptedBookingsData.forEach((item) => {
          const booking = item.bookings as any;
          const nights = booking.number_of_nights ||
            Math.ceil(
              (new Date(booking.departure_date).getTime() -
                new Date(booking.arrival_date).getTime()) /
                (1000 * 60 * 60 * 24)
            );
          
          // Pay is for the students the host actually agreed to take. Fall back
          // to bed capacity only for old rows that never recorded a number.
          const capacity = booking.bed_type === 'shared_beds' ? sharedBedCapacity : singleBedCapacity;
          const students = item.students_assigned || capacity;
          const cost = calculateBookingCost({
            ratePerStudentPerNight,
            students,
            nights,
            locationBonusPerNight: getBonusForLocation(booking.location),
          });
          // Once paid, show the amount actually paid
          if (item.paid_at) {
            paidTotal += item.paid_amount != null ? Number(item.paid_amount) : cost.total;
          } else {
            owedTotal += cost.total;
          }
          
          // Track students assigned for the hosted count
          totalStudents += item.students_assigned || 0;
        });
      }

      // Fetch all available bookings (scoped by the current location filter) for potential earnings
      let potentialEarnings = 0;
      if (ratePerStudentPerNight > 0 && (singleBedCapacity > 0 || sharedBedCapacity > 0)) {
        const filter = (locationFilter || 'preferred').trim();
        let shouldFetch = true;

        let bookingsQuery = supabase
          .from('bookings')
          .select('number_of_nights, arrival_date, departure_date, location, bed_type')
          .gte('arrival_date', today)
          .neq('status', 'cancelled');

        if (filter === 'preferred') {
          if (preferredLocations.length === 0) {
            shouldFetch = false;
          } else {
            const locationFilters = [locationOrFilter(preferredLocations)];
            bookingsQuery = bookingsQuery.or(locationFilters.join(','));
          }
        } else if (filter !== 'all') {
          bookingsQuery = bookingsQuery.ilike('location', `%${filter}%`);
        }

        if (shouldFetch) {
          const { data: availableBookings } = await bookingsQuery;

          if (availableBookings) {
            potentialEarnings = availableBookings
              .filter((booking) => !isAwayDuring(awayDates, booking.arrival_date, booking.departure_date))
              .reduce((sum, booking) => {
              const nights =
                booking.number_of_nights ||
                Math.ceil(
                  (new Date(booking.departure_date).getTime() -
                    new Date(booking.arrival_date).getTime()) /
                    (1000 * 60 * 60 * 24)
                );
              // Use appropriate capacity based on booking's bed type
              const capacity = booking.bed_type === 'shared_beds' ? sharedBedCapacity : singleBedCapacity;
              const cost = calculateBookingCost({
                ratePerStudentPerNight,
                students: capacity,
                nights,
                locationBonusPerNight: getBonusForLocation(booking.location),
              });
              return sum + cost.total;
            }, 0);
          }
        }
      }

      setStats({
        pendingBookings: pendingCount || 0,
        upcomingArrivals: upcomingData?.length || 0,
        totalStudentsHosted: totalStudents,
        totalPotentialEarnings: potentialEarnings,
        // Paid amounts are what was really paid, so the total is paid + still owed
        totalActualEarnings: paidTotal + owedTotal,
        totalPaid: paidTotal,
        totalOwed: owedTotal,
        actionRequiredCount: pendingCount || 0,
        loading: false,
      });
    } catch (error) {
      console.error('Error fetching host stats:', error);
      setStats(prev => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user, profile, locationFilter]);

  return { stats, refetchStats: fetchStats };
};