import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type CategoryFailureKey = keyof typeof messages.CategoryFailure;

/** Which message tells the admin why the API refused a category change, by error code. */
export function categoryFailureKey(error: unknown, fallback: CategoryFailureKey): CategoryFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  switch (error.code) {
    case "category_name_taken":
      return "nameTaken";
    case "category_not_found":
      return "notFound";
    case "category_in_use":
      return "inUse";
    case "invalid_request":
      return "invalidRequest";
    case "unauthorized":
      return "sessionExpired";
    case "forbidden":
      return "adminRoleLost";
    default:
      return fallback;
  }
}

/** The category that already has a name, when the API refused a new one for it. */
export function takenCategoryId(error: unknown): number | undefined {
  if (error instanceof RequestFailed && error.code === "category_name_taken") {
    const id = error.details?.categoryId;
    return typeof id === "number" ? id : undefined;
  }
  return undefined;
}
