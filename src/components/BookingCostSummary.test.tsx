import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import BookingCostSummary from "./BookingCostSummary";

describe("BookingCostSummary", () => {
  it("shows the combined total for accepted hosts using each host's rate", () => {
    render(
      <BookingCostSummary
        nights={2}
        location="Redbourn"
        hosts={[
          {
            id: "assignment-1",
            host_id: "host-1",
            response: "accepted",
            students_assigned: 2,
            profiles: { full_name: "Accepted Host One", rate_per_student_per_night: 28.5 },
          },
          {
            id: "assignment-2",
            host_id: "host-2",
            response: "accepted",
            students_assigned: 1,
            profiles: { full_name: "Accepted Host Two", rate_per_student_per_night: 28.5 },
          },
          {
            id: "assignment-3",
            host_id: "host-3",
            response: "pending",
            students_assigned: 4,
            profiles: { full_name: "Pending Host", rate_per_student_per_night: 28.5 },
          },
        ]}
        locationBonuses={[
          { host_id: "host-1", location: "Redbourn", bonus_per_night: 3 },
        ]}
      />,
    );

    expect(screen.getByText("Total booking cost")).toBeVisible();
    expect(screen.getByText("£177.00")).toBeVisible();
    expect(screen.queryByText("Pending Host")).not.toBeInTheDocument();
  });
});
