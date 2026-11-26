import { describe, expect, it } from "vitest";
import { sameLabel } from "./search-select";

describe("sameLabel", () => {
  it("ignores case, accents and repeated spaces", () => {
    expect(sameLabel("Violencia", " violéncia ")).toBe(true);
    expect(sameLabel("Salud  pública", "SALUD PUBLICA")).toBe(true);
  });

  it("tells different words apart", () => {
    expect(sameLabel("Violencia", "Violensia")).toBe(false);
  });
});
