import { describe, expect, it } from "vitest";
import { computeHostStats, type StatsAssignment, type StatsBooking } from "./hostStats";

const today = "2027-01-10";
const booking = (id: string, arrival: string, departure: string, extra: Partial<StatsBooking> = {}): StatsBooking => ({
  id,
  booking_reference: id.toUpperCase(),
  arrival_date: arrival,
  departure_date: departure,
  location: "Harrow",
  country_of_students: "Spain",
  number_of_students: 10,
  status: "pending",
  bed_type: "single_beds_only",
  ...extra,
});
const accepted = (b: StatsBooking, extra: Partial<StatsAssignment> = {}): StatsAssignment => ({
  booking_id: b.id,
  response: "accepted",
  students_assigned: 2,
  approved_at: "2027-01-01",
  bookings: b,
  ...extra,
});

const profile = { rate_per_student_per_night: 30, single_bed_capacity: 3, shared_bed_capacity: 4, preferred_locations: ["Harrow"] };

describe("computeHostStats", () => {
  const past = booking("past", "2027-01-01", "2027-01-04"); // 3 nights, finished
  const future = booking("future", "2027-01-20", "2027-01-26"); // 6 nights
  const notApproved = booking("na", "2027-02-01", "2027-02-03");
  const open1 = booking("open1", "2027-03-01", "2027-03-03", { number_of_students: 2 }); // 2 nights, only 2 students
  const open2 = booking("open2", "2027-04-01", "2027-04-02"); // 1 night
  const away = booking("away", "2027-05-02", "2027-05-04");
  const declined = booking("declined", "2027-06-01", "2027-06-02");
  const elsewhere = booking("elsewhere", "2027-06-01", "2027-06-02", { location: "Watford" });

  const stats = computeHostStats({
    today,
    profile,
    bonuses: [],
    awayDates: [{ start_date: "2027-05-01", end_date: "2027-05-05" }],
    assignments: [
      accepted(past, { paid_at: "2027-01-05", paid_amount: 150 }),
      // old rate saved on the booking: 25, not today's 30
      accepted(future, { locked_rate: 25, locked_bonus_per_night: 0 }),
      accepted(notApproved, { approved_at: null }),
      { booking_id: declined.id, response: "declined", students_assigned: 0, approved_at: null, bookings: declined },
    ],
    openBookings: [future, notApproved, open1, open2, away, declined, elsewhere],
  });

  it("counts confirmed, upcoming and hosted from approved stays only", () => {
    expect(stats.confirmedBookings).toBe(1);
    expect(stats.upcomingArrivals).toBe(1);
    expect(stats.studentsHosted).toBe(2);
  });

  it("uses the saved rate for confirmed bookings", () => {
    // 25 x 2 students x 6 nights
    expect(stats.confirmedFutureEarnings).toBe(300);
    expect(stats.nextArrival?.earnings).toBe(300);
    expect(stats.nextArrival?.reference).toBe("FUTURE");
  });

  it("uses the paid amount for payments received", () => {
    expect(stats.paymentsReceived).toBe(150);
  });

  it("counts only unanswered open bookings in the host's areas, not while away", () => {
    expect(stats.awaitingAnswer).toBe(2);
    expect(stats.firstAwaitingArrival).toBe("2027-03-01");
  });

  it("caps potential earnings at the booking's student count", () => {
    // open1: 30 x 2 x 2 = 120, open2: 30 x 3 x 1 = 90
    expect(stats.potentialEarnings).toBe(210);
  });
});
