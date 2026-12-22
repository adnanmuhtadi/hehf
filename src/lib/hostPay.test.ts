import { describe, expect, it } from "vitest";
import { bonusForLocation, hostPayFor, nightsForStay, toCsv } from "./hostPay";

describe("bonusForLocation", () => {
  const bonuses = [
    { location: "Harrow", bonus_per_night: 5 },
    { location: "Hatch End", bonus_per_night: 3 },
  ];
  it("matches ignoring case and spaces", () => {
    expect(bonusForLocation(bonuses, " hatch end ")).toBe(3);
  });
  it("is 0 when no bonus", () => {
    expect(bonusForLocation(bonuses, "Watford")).toBe(0);
  });
});

describe("nightsForStay", () => {
  it("works out nights from dates", () => {
    expect(nightsForStay({ arrival_date: "2027-07-01", departure_date: "2027-07-08" })).toBe(7);
  });
});

describe("hostPayFor", () => {
  it("adds rate x students x nights and the location bonus", () => {
    const pay = hostPayFor({
      ratePerStudentPerNight: 25,
      students: 2,
      booking: { arrival_date: "2027-07-01", departure_date: "2027-07-04", location: "Harrow" },
      bonuses: [{ location: "Harrow", bonus_per_night: 5 }],
    });
    expect(pay.nights).toBe(3);
    expect(pay.baseCost).toBe(150);
    expect(pay.locationBonus).toBe(15);
    expect(pay.total).toBe(165);
  });
});

describe("toCsv", () => {
  it("quotes commas and blocks formulas", () => {
    expect(toCsv([["Smith, Jo", "=SUM(A1)", 12.5]])).toBe('"Smith, Jo",\'=SUM(A1),12.5');
  });
});
