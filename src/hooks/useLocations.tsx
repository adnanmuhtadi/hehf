import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AVAILABLE_LOCATIONS } from '@/data/locations';

export interface LocationRow {
  id: string;
  name: string;
  /** Short code used at the start of new booking references, e.g. HAR. */
  code?: string | null;
}

/**
 * Returns the list of centre/location names from the `locations` table.
 * While loading (or if the query fails), falls back to the static
 * AVAILABLE_LOCATIONS list so existing UI never breaks.
 */
export function useLocations() {
  const [rows, setRows] = useState<LocationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    const first = await supabase
      .from('locations')
      .select('id, name, code')
      .order('name', { ascending: true });
    let data: LocationRow[] | null = first.data;
    let error = first.error;
    if (error) {
      // The code column needs the 20261222233000 migration; work without it until then.
      const second = await supabase
        .from('locations')
        .select('id, name')
        .order('name', { ascending: true });
      data = second.data;
      error = second.error;
    }
    if (error) {
      setError(error.message);
      setRows([]);
    } else {
      setError(null);
      setRows(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const names =
    rows.length > 0
      ? rows.map((r) => r.name)
      : ([...AVAILABLE_LOCATIONS] as string[]);

  return { rows, names, loading, error, refetch: fetchLocations };
}