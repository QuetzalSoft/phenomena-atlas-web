import type en from "./messages/en.json";
import type { Locale } from "./locales";

// With these, a message key that does not exist is a compile error, and the keys of the
// Spanish catalog are checked against the English one by src/i18n/messages.test.ts.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof en;
  }
}
