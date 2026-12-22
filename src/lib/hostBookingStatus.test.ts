import { describe, it, expect } from "vitest";
import { hostBookingStatus, earningsBreakdown } from "./hostBookingStatus";

const future = "2099-01-10";
const past = "2000-01-10";

describe("hostBookingStatus", () => {
  it("asks for an answer on open bookings", () => {
    expect(hostBookingStatus({ status: "pending", departure_date: future }).label).toBe("Needs your answer");
    expect(hostBookingStatus({ status: "confirmed", departure_date: future, response: "pending" }).label).toBe("Needs your answer");
  });
  it("shows waiting, then confirmed, then finished, then paid", () => {
    expect(hostBookingStatus({ status: "pending", departure_date: future, response: "accepted" }).label).toBe("Waiting for HEHF to approve");
    expect(hostBookingStatus({ status: "confirmed", departure_date: future, response: "accepted", approved_at: "x" }).label).toBe("Confirmed");
    expect(hostBookingStatus({ status: "confirmed", departure_date: past, response: "accepted", approved_at: "x" }).label).toBe("Finished");
    expect(hostBookingStatus({ status: "completed", departure_date: past, response: "accepted", paid_at: "x" }).label).toBe("Paid");
  });
  it("handles no, cancelled and closed", () => {
    expect(hostBookingStatus({ status: "pending", departure_date: future, response: "declined" }).label).toBe("You said no");
    expect(hostBookingStatus({ status: "cancelled", departure_date: future, response: "accepted" }).label).toBe("Cancelled");
    expect(hostBookingStatus({ status: "pending", departure_date: past }).label).toBe("Closed");
  });
});

describe("earningsBreakdown", () => {
  it("writes out the sum", () => {
    expect(earningsBreakdown({ rate: 29, students: 3, nights: 7 })).toBe("£29.00 × 3 students × 7 nights");
    expect(earningsBreakdown({ rate: 29, students: 1, nights: 1, bonusPerNight: 5 })).toBe("£29.00 × 1 student × 1 night + £5.00 area bonus × 1 night");
  });
});
