import { calculateBookingCost } from "./bookingCost";

export interface LocationBonusRow {
  host_id?: string;
  location: string;
  bonus_per_night: number;
}

/** Bonus per night for a location: exact name first, then a partial match. */
export function bonusForLocation(bonuses: LocationBonusRow[], location: string): number {
  const wanted = (location || "").trim().toLowerCase();
  if (!wanted) return 0;
  const exact = bonuses.find((b) => b.location.trim().toLowerCase() === wanted);
  if (exact) return Number(exact.bonus_per_night) || 0;
  const partial = bonuses.find((b) => {
    const loc = b.location.trim().toLowerCase();
    return loc && (wanted.includes(loc) || loc.includes(wanted));
  });
  return Number(partial?.bonus_per_night) || 0;
}

/** Nights in a stay: the saved value, or worked out from the dates. */
export function nightsForStay(booking: {
  number_of_nights?: number | null;
  arrival_date: string;
  departure_date: string;
}): number {
  if (booking.number_of_nights) return booking.number_of_nights;
  const ms = new Date(booking.departure_date).getTime() - new Date(booking.arrival_date).getTime();
  return Math.max(0, Math.round(ms / 86400000));
}

export interface HostPayInput {
  ratePerStudentPerNight: number;
  students: number;
  booking: {
    number_of_nights?: number | null;
    arrival_date: string;
    departure_date: string;
    location: string;
  };
  bonuses: LocationBonusRow[];
}

/** What a host is owed for one booking, rounded to pennies. */
export function hostPayFor({ ratePerStudentPerNight, students, booking, bonuses }: HostPayInput) {
  const nights = nightsForStay(booking);
  const bonusPerNight = bonusForLocation(bonuses, booking.location);
  const cost = calculateBookingCost({
    ratePerStudentPerNight: Number(ratePerStudentPerNight) || 0,
    students,
    nights,
    locationBonusPerNight: bonusPerNight,
  });
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    nights,
    bonusPerNight,
    baseCost: round(cost.baseCost),
    locationBonus: round(cost.locationBonus),
    total: round(cost.total),
  };
}

/** Turn rows into CSV text that Excel opens cleanly. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    // Stop spreadsheet formulas sneaking in through names or notes.
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/**
 * The rate and area bonus for a host's booking. A booking a host has said yes
 * to keeps the rate saved on it then (locked), so later rate changes don't
 * alter it. Bookings without a saved rate use the host's current rate.
 */
export function rateForBooking(
  assignment: { locked_rate?: number | null; locked_bonus_per_night?: number | null } | null | undefined,
  currentRate: number,
  bonuses: LocationBonusRow[],
  location: string,
): { rate: number; bonusPerNight: number } {
  const locked = assignment?.locked_rate;
  if (locked !== null && locked !== undefined) {
    return {
      rate: Number(locked) || 0,
      bonusPerNight: Number(assignment?.locked_bonus_per_night) || 0,
    };
  }
  return { rate: Number(currentRate) || 0, bonusPerNight: bonusForLocation(bonuses, location) };
}
