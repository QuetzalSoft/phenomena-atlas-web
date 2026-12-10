import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type PhenomenonFailureKey = keyof typeof messages.PhenomenonFailure;

const byCode: Record<string, PhenomenonFailureKey> = {
  phenomenon_revision_conflict: "revisionConflict",
  phenomenon_not_found: "notFound",
  invalid_status_transition: "invalidTransition",
  phenomenon_not_draft: "notDraft",
  duplicate_characteristic_key: "duplicateKey",
  duplicate_choice_option_key: "duplicateOptionKey",
  choice_without_options: "choiceWithoutOptions",
  invalid_number_range: "invalidRange",
  characteristic_removed: "characteristicRemoved",
  choice_option_removed: "optionRemoved",
  characteristic_type_changed: "typeChanged",
  unknown_characteristic: "unknownCharacteristic",
  characteristic_retired: "retiredCharacteristic",
  characteristic_not_aggregable: "notAggregable",
  invalid_aggregate: "invalidAggregate",
  weighting_function_too_large: "functionTooLarge",
  incomplete_weighting_function: "incompleteFunction",
  unknown_category: "unknownCategory",
  phenomenon_without_category: "withoutCategory",
  invalid_index_color_stops: "invalidColorStops",
  phenomenon_without_index_color_stops: "withoutColorStops",
  notification_window_too_short: "windowTooShort",
  invalid_notification_floor: "invalidFloor",
  complaint_contact_without_way: "complaintContactWithoutWay",
  unauthorized: "sessionExpired",
  forbidden: "adminRoleLost",
};

/** Which message tells the admin why the API refused a phenomenon change, by error code. */
export function failureKey(error: unknown, fallback: PhenomenonFailureKey): PhenomenonFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  // Own keys only: a code such as "constructor" must not find the object's prototype.
  return error.code !== undefined && Object.hasOwn(byCode, error.code) ? byCode[error.code]! : fallback;
}
