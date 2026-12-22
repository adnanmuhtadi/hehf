import { isAwayDuring, type AwayDate } from "./awayDates";
import { calculateBookingCost } from "./bookingCost";
import { nightsForStay, rateForBooking, type LocationBonusRow } from "./hostPay";

export interface StatsBooking {
  id: string;
  booking_reference: string;
  arrival_date: string;
  departure_date: string;
  number_of_nights?: number | null;
  location: string;
  country_of_students?: string | null;
  number_of_students?: number | null;
  status?: string | null;
  bed_type?: string | null;
}

export interface StatsAssignment {
  booking_id: string;
  response: string | null;
  students_assigned: number | null;
  approved_at: string | null;
  paid_at?: string | null;
  paid_amount?: number | null;
  locked_rate?: number | null;
  locked_bonus_per_night?: number | null;
  bookings: StatsBooking;
}

export interface HostProfileForStats {
  rate_per_student_per_night?: number | null;
  single_bed_capacity?: number | null;
  shared_bed_capacity?: number | null;
  preferred_locations?: string[] | null;
}

export interface NextArrival {
  reference: string;
  arrival: string;
  departure: string;
  nights: number;
  location: string;
  students: number;
  country: string;
  earnings: number;
}

export interface HostStatsResult {
  awaitingAnswer: number;
  firstAwaitingArrival: string | null;
  confirmedBookings: number;
  upcomingArrivals: number;
  studentsHosted: number;
  confirmedFutureEarnings: number;
  paymentsReceived: number;
  potentialEarnings: number;
  nextArrival: NextArrival | null;
}

const day = (d: string) => d.slice(0, 10);
const round = (n: number) => Math.round(n * 100) / 100;

/** Booking still open to answers: not cancelled or completed, not finished. */
const isOpen = (b: StatsBooking, today: string) =>
  b.status !== "cancelled" && b.status !== "completed" && day(b.departure_date) >= today;

const inAreas = (location: string, areas: string[]) => {
  if (areas.length === 0) return true;
  const loc = location.toLowerCase();
  return areas.some((a) => a.trim() && loc.includes(a.trim().toLowerCase()));
};

/**
 * Every number on the host overview, worked out the same way everywhere.
 * `today` is YYYY-MM-DD in the host's own time zone.
 */
export function computeHostStats(args: {
  today: string;
  profile: HostProfileForStats;
  bonuses: LocationBonusRow[];
  awayDates: AwayDate[];
  assignments: StatsAssignment[];
  openBookings: StatsBooking[];
}): HostStatsResult {
  const { today, profile, bonuses, awayDates, assignments, openBookings } = args;
  const currentRate = Number(profile.rate_per_student_per_night) || 0;
  const areas = profile.preferred_locations || [];
  const capacityFor = (bedType?: string | null) =>
    (bedType === "shared_beds" ? profile.shared_bed_capacity : profile.single_bed_capacity) || 0;

  const payFor = (a: StatsAssignment | null, b: StatsBooking, students: number) => {
    const { rate, bonusPerNight } = rateForBooking(a, currentRate, bonuses, b.location);
    return round(
      calculateBookingCost({
        ratePerStudentPerNight: rate,
        students,
        nights: nightsForStay(b),
        locationBonusPerNight: bonusPerNight,
      }).total,
    );
  };

  const result: HostStatsResult = {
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

  // Approved stays: confirmed, arrivals, hosted, money
  const confirmed = assignments.filter(
    (a) => a.response === "accepted" && a.approved_at && a.bookings && a.bookings.status !== "cancelled",
  );
  let next: { a: StatsAssignment; students: number } | null = null;
  for (const a of confirmed) {
    const b = a.bookings;
    const students = a.students_assigned || 0;
    const finished = day(b.departure_date) <= today;
    if (!finished) result.confirmedBookings += 1;
    if (day(b.arrival_date) >= today) {
      result.upcomingArrivals += 1;
      if (!next || day(b.arrival_date) < day(next.a.bookings.arrival_date)) next = { a, students };
    }
    if (finished) result.studentsHosted += students;
    if (a.paid_at) {
      result.paymentsReceived += a.paid_amount != null ? Number(a.paid_amount) : payFor(a, b, students);
    } else {
      result.confirmedFutureEarnings += payFor(a, b, students);
    }
  }
  if (next) {
    const b = next.a.bookings;
    result.nextArrival = {
      reference: b.booking_reference,
      arrival: day(b.arrival_date),
      departure: day(b.departure_date),
      nights: nightsForStay(b),
      location: b.location,
      students: next.students,
      country: b.country_of_students || "",
      earnings: payFor(next.a, b, next.students),
    };
  }

  // Open bookings the host hasn't answered: in their areas, not while away
  const answered = new Map(assignments.map((a) => [a.booking_id, a.response]));
  for (const b of openBookings) {
    const response = answered.get(b.id);
    if (response && response !== "pending") continue;
    if (!isOpen(b, today) || !inAreas(b.location, areas)) continue;
    if (isAwayDuring(awayDates, b.arrival_date, b.departure_date)) continue;
    result.awaitingAnswer += 1;
    if (!result.firstAwaitingArrival || day(b.arrival_date) < result.firstAwaitingArrival) {
      result.firstAwaitingArrival = day(b.arrival_date);
    }
    // Most this host could take: their beds, but no more than the booking has
    const capacity = capacityFor(b.bed_type);
    const students = b.number_of_students ? Math.min(capacity, b.number_of_students) : capacity;
    result.potentialEarnings += payFor(null, b, students);
  }

  result.confirmedFutureEarnings = round(result.confirmedFutureEarnings);
  result.paymentsReceived = round(result.paymentsReceived);
  result.potentialEarnings = round(result.potentialEarnings);
  return result;
}
