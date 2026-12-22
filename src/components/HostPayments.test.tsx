import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const data: Record<string, any[]> = {
  booking_hosts: [
    {
      id: "bh1", host_id: "h1", students_assigned: 2, approved_at: "2027-01-01", paid_at: null, paid_amount: null,
      bookings: { booking_reference: "BK-OLD", location: "Harrow", arrival_date: "2020-07-01", departure_date: "2020-07-04", number_of_nights: 3, status: "confirmed", bed_type: "single_beds_only" },
    },
    {
      id: "bh2", host_id: "h1", students_assigned: 1, approved_at: "2027-01-01", paid_at: null, paid_amount: null,
      bookings: { booking_reference: "BK-NEW", location: "Watford", arrival_date: "2099-07-01", departure_date: "2099-07-02", number_of_nights: 1, status: "pending", bed_type: "single_beds_only" },
    },
    {
      id: "bh3", host_id: "h2", students_assigned: 1, approved_at: "2027-01-01", paid_at: "2021-01-05T10:00:00Z", paid_amount: 40,
      bookings: { booking_reference: "BK-PAID", location: "Harrow", arrival_date: "2020-01-01", departure_date: "2020-01-02", number_of_nights: 1, status: "completed", bed_type: "single_beds_only" },
    },
  ],
  profiles: [
    { user_id: "h1", full_name: "Jo Host", email: "jo@example.com", phone: "", rate_per_student_per_night: 25, single_bed_capacity: 2, shared_bed_capacity: 0 },
    { user_id: "h2", full_name: "Sam Host", email: "sam@example.com", phone: "", rate_per_student_per_night: 30, single_bed_capacity: 1, shared_bed_capacity: 0 },
  ],
  host_location_bonuses: [{ host_id: "h1", location: "Harrow", bonus_per_night: 5 }],
};

vi.mock("@/integrations/supabase/client", () => {
  const chain = (table: string) => {
    const q: any = {};
    ["select", "eq", "not", "neq", "order", "in"].forEach((m) => (q[m] = () => q));
    q.range = () => Promise.resolve({ data: data[table], error: null });
    return q;
  };
  return { supabase: { from: (t: string) => chain(t) } };
});

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin1" } }) }));

import HostPayments from "./HostPayments";

describe("HostPayments", () => {
  it("splits totals into to pay now, coming up and paid", async () => {
    render(<HostPayments />);
    // BK-OLD: 25 x 2 x 3 = 150 + bonus 5 x 3 = 165 (finished, unpaid)
    expect(await screen.findByText("BK-OLD")).toBeInTheDocument();
    const toPay = screen.getByText("To pay now", { selector: "p" }).parentElement!;
    expect(within(toPay).getByText("£165.00")).toBeInTheDocument();
    const comingUp = screen.getByText("Coming up").parentElement!;
    expect(within(comingUp).getByText("£25.00")).toBeInTheDocument();
    const paid = screen.getByText("Paid", { selector: "p" }).parentElement!;
    expect(within(paid).getByText("£40.00")).toBeInTheDocument();
    // Default view only lists finished, unpaid stays
    expect(screen.queryByText("BK-NEW")).not.toBeInTheDocument();
    expect(screen.queryByText("BK-PAID")).not.toBeInTheDocument();
  });
});
