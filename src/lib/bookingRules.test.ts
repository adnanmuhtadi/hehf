import { describe, it, expect } from "vitest";
import { generateBookingReference, cleanLocationCode, locationCodeProblem, suggestLocationCode } from "./bookingRules";

describe("booking references and location codes", () => {
  const year = new Date().getFullYear();
  it("starts with the location code, or BK when there isn't one", () => {
    expect(generateBookingReference("HAR")).toMatch(new RegExp(`^HAR${year}-[A-Z0-9]{6}$`));
    expect(generateBookingReference()).toMatch(new RegExp(`^BK${year}-[A-Z0-9]{6}$`));
    expect(generateBookingReference("bad code")).toMatch(/^BK/);
  });
  it("tidies and checks codes", () => {
    expect(cleanLocationCode("h-a r!rowx")).toBe("HARRO");
    expect(locationCodeProblem("H", [])).toMatch(/2 to 5/);
    expect(locationCodeProblem("HAR", ["HAR"])).toMatch(/already used/);
    expect(locationCodeProblem("HAR", ["WAT"])).toBeNull();
  });
  it("suggests a code from the name", () => {
    expect(suggestLocationCode("St Albans")).toBe("STA");
    expect(suggestLocationCode("Harpenden", ["HAR"])).toBe("HA2");
    expect(suggestLocationCode("X")).toBe("");
  });
});
