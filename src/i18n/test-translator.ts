import { createTranslator } from "next-intl";
import en from "./messages/en.json";
import type { DefinitionT, ReportT } from "./definition-translator";

/** The English definition messages, for tests that check what the admin reads. */
export const t = createTranslator({ locale: "en", messages: en, namespace: "Definition" }) as unknown as DefinitionT;

/** Numbers as the English interface formats them. */
export const formatEn = (value: number, maximumFractionDigits = 6) => new Intl.NumberFormat("en", { maximumFractionDigits }).format(value);

/** The English report messages, for tests that check what the person reads. */
export const reportT = createTranslator({ locale: "en", messages: en, namespace: "IncidentReport" }) as unknown as ReportT;
