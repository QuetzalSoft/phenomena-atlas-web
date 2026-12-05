import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type LoadFailureKey = keyof typeof messages.ReportLoad.failure;
export type LoadProblemKey = keyof typeof messages.ReportLoad.problems;

/** One wrong value of a loaded file, as the API lists it. */
export interface RowProblem {
  row: number;
  column: string;
  code: string;
}

const problemCodes: ReadonlySet<string> = new Set<LoadProblemKey>([
  "region_not_found",
  "occurred_in_future",
  "missing_characteristic_value",
  "unknown_characteristic",
  "characteristic_retired",
  "invalid_characteristic_value",
  "number_out_of_range",
  "text_too_long",
  "unknown_choice_option",
  "choice_option_retired",
  "invalid_request",
  "invalid_region_id",
  "invalid_occurred_on",
]);

const failureCodes: ReadonlySet<string> = new Set<LoadFailureKey>([
  "invalid_csv_file",
  "file_too_large",
  "too_many_rows",
  "incident_report_load_duplicate",
  "phenomenon_not_found",
  "phenomenon_not_accepting_reports",
  "forbidden",
  "unauthorized",
]);

/** Which message says what is wrong with a row, by the code the API gave it. */
export function problemKey(code: string): LoadProblemKey {
  return problemCodes.has(code) ? (code as LoadProblemKey) : "other";
}

/** Which message tells the person why the file was refused as a whole, by error code. */
export function loadFailureKey(error: unknown): LoadFailureKey {
  if (!(error instanceof RequestFailed)) {
    return "other";
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  if (error.code === "invalid_csv_file" && typeof error.details?.row === "number") {
    return "invalid_csv_file_row";
  }
  return error.code !== undefined && failureCodes.has(error.code) ? (error.code as LoadFailureKey) : "other";
}

/** The problems of a refused load, when the API listed them. */
export function problemsOf(error: unknown): { problems: RowProblem[]; truncated: boolean } | undefined {
  if (!(error instanceof RequestFailed) || error.code !== "invalid_incident_report_load") {
    return undefined;
  }
  const list = error.details?.problems;
  if (!Array.isArray(list)) {
    return undefined;
  }
  const problems = list.filter(
    (item): item is RowProblem =>
      typeof item === "object" && item !== null && typeof item.row === "number" && typeof item.column === "string" && typeof item.code === "string",
  );
  return { problems, truncated: error.details?.truncated === true };
}
