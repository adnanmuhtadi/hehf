export interface AwayDate {
  id?: string;
  host_id?: string;
  start_date: string; // YYYY-MM-DD, first day away
  end_date: string; // YYYY-MM-DD, last day away
  note?: string | null;
}

/**
 * True when the host is away on any night of the stay.
 * Students stay the nights from arrival up to (not including) departure,
 * so being away from the departure day onwards is fine.
 * Dates are compared as YYYY-MM-DD strings to avoid time zone slips.
 */
export function isAwayDuring(
  away: AwayDate[],
  arrivalDate: string,
  departureDate: string,
): boolean {
  const arrival = arrivalDate.slice(0, 10);
  const departure = departureDate.slice(0, 10);
  return away.some((a) => a.start_date < departure && a.end_date >= arrival);
}

/** The away periods that clash with a stay. */
export function awayClashes(
  away: AwayDate[],
  arrivalDate: string,
  departureDate: string,
): AwayDate[] {
  return away.filter((a) => isAwayDuring([a], arrivalDate, departureDate));
}
