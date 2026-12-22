import { describe, it, expect } from "vitest";
import { rateGroups, hostsToChange, chunk } from "./bulkRate";

const hosts = [
  { user_id: "a", rate_per_student_per_night: 27 },
  { user_id: "b", rate_per_student_per_night: 27 },
  { user_id: "c", rate_per_student_per_night: 29 },
  { user_id: "d", rate_per_student_per_night: null },
];

describe("bulk rate", () => {
  it("groups hosts by rate", () => {
    expect(rateGroups(hosts)).toEqual([{ rate: 27, count: 2 }, { rate: 0, count: 1 }, { rate: 29, count: 1 }]);
  });
  it("picks everyone, or only one rate, and skips hosts already on the new rate", () => {
    expect(hostsToChange(hosts, "all", 29).map((h) => h.user_id)).toEqual(["a", "b", "d"]);
    expect(hostsToChange(hosts, "27", 30).map((h) => h.user_id)).toEqual(["a", "b"]);
  });
  it("splits into chunks", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
