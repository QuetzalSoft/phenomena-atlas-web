import { describe, expect, it } from "vitest";
import { displayName } from "./display-name";

describe("displayName", () => {
  it("prefers the name, then the username, then the email", () => {
    expect(displayName({ name: "Ana Pérez", username: "ana", email: "ana@example.org" })).toBe("Ana Pérez");
    expect(displayName({ username: "ana", email: "ana@example.org" })).toBe("ana");
    expect(displayName({ email: "ana@example.org" })).toBe("ana@example.org");
  });

  it("has none for an account that never signed in", () => {
    expect(displayName({})).toBeUndefined();
  });
});
