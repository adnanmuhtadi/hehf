import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const data: Record<string, any[]> = {
  bookings: [{ location: "Harrow" }, { location: "Harrow" }, { location: "Watford" }],
  profiles: [{ preferred_locations: ["Harrow", "Watford"] }, { preferred_locations: ["Harrow"] }],
};

vi.mock("@/integrations/supabase/client", () => {
  const chain = (table: string) => {
    const q: any = {};
    ["select", "eq", "order"].forEach((m) => (q[m] = () => q));
    q.range = () => Promise.resolve({ data: data[table], error: null });
    return q;
  };
  return { supabase: { from: (t: string) => chain(t), rpc: vi.fn() } };
});

vi.mock("@/hooks/useLocations", () => ({
  useLocations: () => ({
    rows: [
      { id: "1", name: "Harrow", code: "HAR" },
      { id: "2", name: "Watford", code: null },
    ],
    loading: false,
    refetch: vi.fn(),
  }),
}));

import LocationManagement from "./LocationManagement";

describe("LocationManagement", () => {
  it("lists locations with codes and counts, and flags missing codes", async () => {
    render(<LocationManagement />);
    expect(screen.getByText("HAR")).toBeTruthy();
    expect(screen.getByText("No code yet")).toBeTruthy();
    expect(screen.getByText(/1 needs a code/)).toBeTruthy();
    expect(screen.getByText(`HAR${new Date().getFullYear()}-7QK2MD`)).toBeTruthy();
    // Harrow: 2 bookings, 2 hosts
    const harrowRow = (await screen.findAllByText("2"))[0].closest("tr");
    expect(harrowRow?.textContent).toContain("Harrow");
  });

  it("suggests a code when adding", () => {
    render(<LocationManagement />);
    fireEvent.click(screen.getAllByText("Add location")[0]);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "St Albans" } });
    expect((screen.getByLabelText("Reference code") as HTMLInputElement).value).toBe("STA");
  });
});
