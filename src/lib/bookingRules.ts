/** A booking hosts can still say yes or no to: not cancelled, not completed, not finished. */
export function isBookingOpen(booking: { status?: string | null; departure_date: string }): boolean {
  if (booking.status === "cancelled" || booking.status === "completed") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(booking.departure_date + "T23:59:59").getTime() >= today.getTime();
}

/** Returns a message if the number of students a host offers isn't allowed. */
export function studentCountProblem(count: number, max?: number | null): string | null {
  if (!Number.isFinite(count) || count < 1) return "Please enter at least 1 student.";
  if (max && count > max) return `This booking only has ${max} student${max === 1 ? "" : "s"}.`;
  return null;
}

/** Message if the departure date isn't after the arrival date. */
export function datesProblem(arrival?: Date, departure?: Date): string | null {
  if (!arrival || !departure) return "Please select both arrival and departure dates";
  if (departure.getTime() <= arrival.getTime()) return "Departure must be after arrival";
  return null;
}

/**
 * Location code (or BK) + year + 6 random letters/digits,
 * e.g. HAR2026-7QK2MD, or BK2026-7QK2MD when the location has no code.
 */
export function generateBookingReference(locationCode?: string | null): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  const prefix = locationCode && /^[A-Z0-9]{2,5}$/.test(locationCode) ? locationCode : "BK";
  return `${prefix}${new Date().getFullYear()}-${out}`;
}

/** Tidy a typed location code: capitals and digits only, at most 5. */
export function cleanLocationCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

/** Message if a location code isn't allowed (format, or already used by another location). */
export function locationCodeProblem(code: string, taken: string[]): string | null {
  if (!/^[A-Z0-9]{2,5}$/.test(code)) return "The code needs 2 to 5 letters or numbers, e.g. HAR.";
  if (taken.includes(code)) return `${code} is already used by another location.`;
  return null;
}

/** Suggest a code from a name: first 3 letters, e.g. "St Albans" -> "STA". */
export function suggestLocationCode(name: string, taken: string[] = []): string {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (letters.length < 2) return "";
  const base = letters.slice(0, 3);
  if (!taken.includes(base)) return base;
  for (let i = 2; i <= 9; i++) {
    const c = `${letters.slice(0, 2)}${i}`;
    if (!taken.includes(c)) return c;
  }
  return "";
}
