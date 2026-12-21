import { describe, expect, it } from "vitest";
import { calculateBookingCost } from "./bookingCost";

describe("calculateBookingCost", () => {
  it("charges £28.50 for one student for one night", () => {
    const cost = calculateBookingCost({
      ratePerStudentPerNight: 28.5,
      students: 1,
      nights: 1,
    });

    expect(cost.baseCost).toBe(28.5);
    expect(cost.locationBonus).toBe(0);
    expect(cost.total).toBe(28.5);
  });

  it("multiplies the host rate by students and nights", () => {
    const cost = calculateBookingCost({
      ratePerStudentPerNight: 28.5,
      students: 2,
      nights: 3,
    });

    expect(cost.baseCost).toBe(171);
    expect(cost.total).toBe(171);
  });

  it("adds the location bonus per night to the student rate total", () => {
    const cost = calculateBookingCost({
      ratePerStudentPerNight: 28.5,
      students: 2,
      nights: 3,
      locationBonusPerNight: 4,
    });

    expect(cost.baseCost).toBe(171);
    expect(cost.locationBonus).toBe(12);
    expect(cost.total).toBe(183);
  });
});
