import { describe, expect, it } from "vitest";
import { isAwayDuring } from "./awayDates";

const away = [{ start_date: "2027-07-10", end_date: "2027-07-14" }];

describe("isAwayDuring", () => {
  it("is false with no away dates", () => {
    expect(isAwayDuring([], "2027-07-01", "2027-07-05")).toBe(false);
  });

  it("is true when the stay is inside the away dates", () => {
    expect(isAwayDuring(away, "2027-07-11", "2027-07-13")).toBe(true);
  });

  it("is true when the stay overlaps the start", () => {
    expect(isAwayDuring(away, "2027-07-08", "2027-07-11")).toBe(true);
  });

  it("is true when the host is away on arrival day", () => {
    expect(isAwayDuring(away, "2027-07-14", "2027-07-18")).toBe(true);
  });

  it("is false when students leave the day the host goes away", () => {
    expect(isAwayDuring(away, "2027-07-05", "2027-07-10")).toBe(false);
  });

  it("is false when students arrive the day after the host is back", () => {
    expect(isAwayDuring(away, "2027-07-15", "2027-07-20")).toBe(false);
  });

  it("handles full timestamps", () => {
    expect(isAwayDuring(away, "2027-07-12T00:00:00Z", "2027-07-13T00:00:00Z")).toBe(true);
  });
});
