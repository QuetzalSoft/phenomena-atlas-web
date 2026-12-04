import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type AccountFailureKey = keyof typeof messages.AccountFailure;

/**
 * Which message to show someone whose edit of account details was refused. Nothing was
 * changed in any of these cases, and the message says so where it matters.
 */
export function profileFailureKey(error: RequestFailed): AccountFailureKey {
  if (error.status === undefined) {
    return "unreachable";
  }
  switch (error.code) {
    case "email_already_in_use":
      return "emailInUse";
    case "email_change_needs_confirmation":
      return "emailChangeNeedsConfirmation";
    case "invalid_account_details":
    case "invalid_request":
      return "detailsNotAccepted";
    case "account_update_unavailable":
      return "updateUnavailable";
    case "account_not_found":
      return "notFound";
    case "unauthorized":
      // The form puts a link to sign in again after it.
      return "sessionExpired";
    case "forbidden":
      return "notAllowed";
    default:
      return "updateGeneric";
  }
}
