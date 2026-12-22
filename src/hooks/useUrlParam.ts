import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * A value kept in the page address (?key=value), so Refresh and the Back
 * button keep the user's place. The default value is left out of the address.
 * `allowed`, when given, ignores anything else typed into the address.
 */
export function useUrlParam<T extends string>(key: string, fallback: T, allowed?: readonly T[]) {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key);
  const value = (raw !== null && (!allowed || (allowed as readonly string[]).includes(raw)) ? raw : fallback) as T;

  const setValue = useCallback(
    (next: T | null, clear: string[] = []) => {
      setParams((prev) => {
        const p = new URLSearchParams(prev);
        if (next === null || next === fallback) p.delete(key);
        else p.set(key, next);
        clear.forEach((k) => p.delete(k));
        return p;
      });
    },
    [key, fallback, setParams],
  );

  return [value, setValue] as const;
}
