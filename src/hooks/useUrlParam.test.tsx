import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { useUrlParam } from "./useUrlParam";

const TABS = ["bookings", "payments"] as const;
const wrap = (url: string) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
);

describe("useUrlParam", () => {
  it("reads the tab from the address", () => {
    const { result } = renderHook(() => useUrlParam("tab", "bookings", TABS), { wrapper: wrap("/dashboard?tab=payments") });
    expect(result.current[0]).toBe("payments");
  });

  it("ignores values that aren't allowed", () => {
    const { result } = renderHook(() => useUrlParam("tab", "bookings", TABS), { wrapper: wrap("/dashboard?tab=nope") });
    expect(result.current[0]).toBe("bookings");
  });

  it("writes the tab and clears other keys", () => {
    const { result } = renderHook(
      () => ({ tab: useUrlParam("tab", "bookings", TABS), loc: useLocation() }),
      { wrapper: wrap("/dashboard?booking=abc") },
    );
    act(() => result.current.tab[1]("payments", ["booking"]));
    expect(result.current.loc.search).toBe("?tab=payments");
    act(() => result.current.tab[1]("bookings"));
    expect(result.current.loc.search).toBe("");
  });
});
