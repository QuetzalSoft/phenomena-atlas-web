import type messages from "@/i18n/messages/en.json";
import { RequestFailed } from "@/lib/api/request";

export type SubscriptionFailureKey = keyof typeof messages.SubscriptionFailure;

const byCode: Record<string, SubscriptionFailureKey> = {
  email_not_verified: "emailNotVerified",
  phenomenon_not_accepting_subscriptions: "notAccepting",
  phenomenon_not_found: "phenomenonGone",
  region_not_found: "regionGone",
  subscription_not_found: "subscriptionGone",
  unauthorized: "sessionExpired",
};

/** Which message tells the person why the API refused to change a subscription, by error code. */
export function failureKey(error: unknown, fallback: SubscriptionFailureKey): SubscriptionFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  return (error.code !== undefined && byCode[error.code]) || fallback;
}
