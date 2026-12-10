import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";
import type { OperationError } from "./partition-ops";

export type RegionFailureKey = keyof typeof messages.RegionFailure;

/** The message of an editing operation that cannot be applied: one per OperationError. */
export type RegionOperationKey = keyof typeof messages.RegionOperation;
export const operationKey = (error: OperationError): RegionOperationKey => error;

const codes = [
  "partition_version_conflict",
  "empty_change",
  "duplicate_region_in_change",
  "region_not_found",
  "invalid_geometry",
  "region_crosses_municipality",
  "region_out_of_area",
  "region_overlap",
  "partition_gap",
  "partition_not_loaded",
  "partition_version_not_found",
] as const satisfies readonly RegionFailureKey[];

/** Which message explains a refused save or read. Chosen by code, never by message. */
export function failureKey(error: unknown, fallback: RegionFailureKey): RegionFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  const known = codes.find((code) => code === error.code);
  if (known) {
    return known;
  }
  switch (error.code) {
    case "unauthorized":
      return "sessionExpired";
    case "forbidden":
      return "adminRoleLost";
    default:
      return fallback;
  }
}
