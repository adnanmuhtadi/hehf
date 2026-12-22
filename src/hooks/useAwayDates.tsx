import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { AwayDate } from "@/lib/awayDates";

/**
 * A host's away dates. Pass a host id to load someone else's (admins).
 * If the away-dates table isn't set up yet this quietly returns none,
 * so the rest of the dashboard keeps working.
 */
export const useAwayDates = (hostId?: string | null) => {
  const [awayDates, setAwayDates] = useState<AwayDate[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!hostId) {
      setAwayDates([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from("host_away_dates")
      .select("id, host_id, start_date, end_date, note")
      .eq("host_id", hostId)
      .order("start_date", { ascending: true });
    if (error) {
      console.warn("Could not load away dates:", error.message);
      setAwayDates([]);
    } else {
      setAwayDates(data || []);
    }
    setLoading(false);
  }, [hostId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { awayDates, loading, refresh };
};

/** Away dates for many hosts at once (admin views). Map of host id to dates. */
export async function fetchAwayDatesForHosts(hostIds: string[]): Promise<Map<string, AwayDate[]>> {
  const map = new Map<string, AwayDate[]>();
  if (hostIds.length === 0) return map;
  const { data, error } = await supabase
    .from("host_away_dates")
    .select("id, host_id, start_date, end_date, note")
    .in("host_id", hostIds);
  if (error) {
    console.warn("Could not load away dates:", error.message);
    return map;
  }
  (data || []).forEach((row) => {
    const list = map.get(row.host_id) || [];
    list.push(row);
    map.set(row.host_id, list);
  });
  return map;
}
