import { describe, expect, it } from "vitest";
import { dateLocale, localeFromAcceptLanguage, localeOf } from "./locales";

describe("localeOf", () => {
  it("reduces a language tag to one of the interface's languages", () => {
    expect(localeOf("es-MX")).toBe("es");
    expect(localeOf(" EN_us ")).toBe("en");
    expect(localeOf("fr")).toBeUndefined();
    expect(localeOf(undefined)).toBeUndefined();
    expect(localeOf(3)).toBeUndefined();
  });
});

describe("localeFromAcceptLanguage", () => {
  it("takes the browser's most preferred language the interface has", () => {
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.8,es;q=0.7")).toBe("en");
    expect(localeFromAcceptLanguage("en;q=0.5, es-MX;q=0.9")).toBe("es");
  });

  it("keeps the header's order between equal preferences", () => {
    expect(localeFromAcceptLanguage("es, en")).toBe("es");
    expect(localeFromAcceptLanguage("en, es")).toBe("en");
  });

  it("ignores languages refused with q=0 and the wildcard", () => {
    expect(localeFromAcceptLanguage("en;q=0, *;q=0.5, es;q=0.1")).toBe("es");
    expect(localeFromAcceptLanguage("*")).toBeUndefined();
  });

  it("gives nothing without a header or a language it has", () => {
    expect(localeFromAcceptLanguage(null)).toBeUndefined();
    expect(localeFromAcceptLanguage("")).toBeUndefined();
    expect(localeFromAcceptLanguage("de, fr")).toBeUndefined();
  });
});

describe("dateLocale", () => {
  it("reads English dates day first, as Spanish ones", () => {
    expect(dateLocale("en")).toBe("en-GB");
    expect(dateLocale("es")).toBe("es");
  });
});
