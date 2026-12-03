import type { useTranslations } from "next-intl";

/** The translator of the messages that the definition logic (issues, intervals, formulas) speaks in. */
export type DefinitionT = ReturnType<typeof useTranslations<"Definition">>;

/** The translator of the messages that the report logic (issues, displayed values) speaks in. */
export type ReportT = ReturnType<typeof useTranslations<"IncidentReport">>;
