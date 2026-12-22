export interface StayEvent {
  reference: string;
  arrival: string; // YYYY-MM-DD
  departure: string; // YYYY-MM-DD
  location: string;
  students: number;
  country?: string | null;
  nights?: number | null;
  bedType?: string | null;
}

const ymd = (d: string) => d.slice(0, 10).replace(/-/g, "");

/** The day after a YYYY-MM-DD date, as YYYYMMDD (all-day events end the next day). */
function dayAfter(d: string): string {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, day + 1));
  return next.toISOString().slice(0, 10).replace(/-/g, "");
}

export function stayTitle(s: StayEvent): string {
  const who = `${s.students} student${s.students === 1 ? "" : "s"}${s.country ? ` from ${s.country}` : ""}`;
  return `HEHF: ${who} (${s.reference})`;
}

export function stayDetails(s: StayEvent): string {
  const lines = [
    `Booking: ${s.reference}`,
    `Students: ${s.students}${s.country ? ` from ${s.country}` : ""}`,
    `Arrive: ${s.arrival.slice(0, 10)}`,
    `Leave: ${s.departure.slice(0, 10)}`,
  ];
  if (s.nights) lines.push(`Nights: ${s.nights}`);
  if (s.bedType) lines.push(`Beds: ${s.bedType === "shared_beds" ? "Shared beds" : "Single beds only"}`);
  return lines.join("\n");
}

/** Escape text for an .ics field. */
const icsText = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** A calendar file (Apple, Outlook and most others) for the whole stay, arrival to departure day. */
export function buildIcs(s: StayEvent, now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HEHF//Host Dashboard//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${s.reference.replace(/[^A-Za-z0-9-]/g, "")}-${ymd(s.arrival)}@hehf`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(s.arrival)}`,
    `DTEND;VALUE=DATE:${dayAfter(s.departure)}`,
    `SUMMARY:${icsText(stayTitle(s))}`,
    `LOCATION:${icsText(s.location)}`,
    `DESCRIPTION:${icsText(stayDetails(s))}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** A link that opens Google Calendar with the stay filled in. */
export function googleCalendarUrl(s: StayEvent): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: stayTitle(s),
    dates: `${ymd(s.arrival)}/${dayAfter(s.departure)}`,
    details: stayDetails(s),
    location: s.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
