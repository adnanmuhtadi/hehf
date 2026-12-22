import { describe, expect, it } from "vitest";
import { buildIcs, googleCalendarUrl } from "./calendarEvent";

const stay = {
  reference: "BK2027-ABC123",
  arrival: "2027-01-12",
  departure: "2027-01-31",
  location: "Harrow, Middlesex",
  students: 2,
  country: "Spain",
  nights: 19,
  bedType: "single_beds_only",
};

describe("calendar event", () => {
  it("makes an all-day event from arrival through departure day", () => {
    const ics = buildIcs(stay, new Date("2026-12-22T22:00:00Z"));
    expect(ics).toContain("DTSTART;VALUE=DATE:20270112");
    expect(ics).toContain("DTEND;VALUE=DATE:20270201");
    expect(ics).toContain("SUMMARY:HEHF: 2 students from Spain (BK2027-ABC123)");
    expect(ics).toContain("LOCATION:Harrow\\, Middlesex");
  });

  it("fills in a Google Calendar link", () => {
    const url = new URL(googleCalendarUrl(stay));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20270112/20270201");
  });
});
