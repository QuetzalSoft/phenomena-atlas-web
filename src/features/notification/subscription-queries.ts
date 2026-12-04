"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";

/** The signed-in account's subscriptions, shared by the map's button and the notifications page. */
export const mySubscriptionsKey = ["subscriptions", "mine"] as const;

/** Whether the browser holds a session that can call the API: signed in, with a token that is still good. */
export function useSignedIn(): "loading" | "signed-in" | "expired" | "anonymous" {
  const { data: session, status } = useSession();
  if (status === "loading") {
    return "loading";
  }
  if (status === "unauthenticated" || !session) {
    return "anonymous";
  }
  return session.accessToken ? "signed-in" : "expired";
}

/** The caller's subscriptions, by phenomenon name. Only asked for while signed in. */
export function useMySubscriptions(enabled: boolean) {
  const api = useSessionApi();
  return useQuery({
    queryKey: mySubscriptionsKey,
    queryFn: () => call(() => api.GET("/accounts/me/subscriptions")),
    enabled,
  });
}
