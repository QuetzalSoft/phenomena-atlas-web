import { describe, expect, it } from "vitest";
import { roleAtLeast, roles } from "./role";

describe("roles", () => {
  it("go from lowest to highest", () => {
    expect(roles).toEqual(["user", "analyst", "admin"]);
  });

  it("each include what the roles below them can do", () => {
    expect(roleAtLeast("admin", "analyst")).toBe(true);
    expect(roleAtLeast("analyst", "analyst")).toBe(true);
    expect(roleAtLeast("analyst", "admin")).toBe(false);
    expect(roleAtLeast("user", "analyst")).toBe(false);
  });
});
