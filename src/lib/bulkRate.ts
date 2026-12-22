export interface RateHost {
  user_id: string;
  rate_per_student_per_night: number | null;
}

/** Hosts grouped by their current rate, most common first. */
export function rateGroups(hosts: RateHost[]): { rate: number; count: number }[] {
  const m = new Map<number, number>();
  for (const h of hosts) {
    const r = Number(h.rate_per_student_per_night || 0);
    m.set(r, (m.get(r) || 0) + 1);
  }
  return [...m.entries()].map(([rate, count]) => ({ rate, count })).sort((a, b) => b.count - a.count || a.rate - b.rate);
}

/** Which hosts the change applies to: "all", or only those on one current rate (e.g. "27"). */
export function hostsToChange<T extends RateHost>(hosts: T[], scope: string, newRate: number): T[] {
  const picked = scope === "all" ? hosts : hosts.filter((h) => Number(h.rate_per_student_per_night || 0) === Number(scope));
  return picked.filter((h) => Number(h.rate_per_student_per_night || 0) !== newRate);
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
