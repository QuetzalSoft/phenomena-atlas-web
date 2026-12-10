import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type IncidentFailureKey = keyof typeof messages.IncidentFailure;

const byCode: Record<string, IncidentFailureKey> = {
  phenomenon_not_found: "phenomenonGone",
  phenomenon_not_accepting_reports: "notAccepting",
  region_not_found: "regionGone",
  occurred_in_future: "inFuture",
  missing_characteristic_value: "missingValue",
  unknown_characteristic: "definitionChanged",
  characteristic_retired: "definitionChanged",
  unknown_choice_option: "definitionChanged",
  choice_option_retired: "definitionChanged",
  invalid_characteristic_value: "invalidValue",
  number_out_of_range: "numberOutOfRange",
  text_too_long: "textTooLong",
  invalid_request: "invalidRequest",
  unauthorized: "sessionExpired",
  invalid_cursor: "invalidCursor",
};

/** Which message tells the person why the API refused a report, by error code. */
export function failureKey(error: unknown, fallback: IncidentFailureKey): IncidentFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  // Own keys only: a code such as "constructor" must not find the object's prototype.
  return error.code !== undefined && Object.hasOwn(byCode, error.code) ? byCode[error.code]! : fallback;
}
