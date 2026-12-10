"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import { useState } from "react";
import ui from "@/components/ui.module.css";
import { SignInLink } from "@/features/account/sign-in-link";
import { FollowingNote } from "./followed-regions";
import { SubscriptionDialog, type SubscriptionOutcome } from "./subscription-dialog";
import { useMySubscriptions, useSignedIn } from "./subscription-queries";
import styles from "./notification.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];

/**
 * "Get alerts" on a published phenomenon's map. Signed in, it opens the dialog that follows the
 * phenomenon by mail, or changes or stops following it. Signed out, it invites to sign in, and
 * signing in comes back to the same map.
 */
export function FollowButton({ phenomenon }: { phenomenon: Pick<Phenomenon, "id" | "name"> }) {
  const t = useTranslations("Subscriptions");
  const session = useSignedIn();
  const subscriptions = useMySubscriptions(session === "signed-in");
  const [open, setOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [outcome, setOutcome] = useState<{ phenomenonId: number; outcome: SubscriptionOutcome }>();
  const current = subscriptions.data?.items.find((item) => item.phenomenonId === phenomenon.id);
  // What was just done is only said about the phenomenon it was done to.
  const done = outcome?.phenomenonId === phenomenon.id ? outcome.outcome : undefined;

  if (session === "loading") {
    return null;
  }

  if (session !== "signed-in") {
    return (
      <div className={styles.follow} data-testid="follow">
        <button type="button" className={ui.button} aria-expanded={inviting} aria-controls="follow-invite" onClick={() => setInviting(!inviting)}>
          {t("getAlerts")}
        </button>
        {inviting && (
          <p id="follow-invite" className={styles.invite}>
            <span>{session === "expired" ? t("inviteAgain") : t("invite")}</span>
            <SignInLink label={session === "expired" ? t("signInAgain") : t("signIn")} returnTo={`/?phenomenon=${phenomenon.id}`} />
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.follow} data-testid="follow">
      <button type="button" className={ui.button} disabled={subscriptions.isPending} onClick={() => setOpen(true)}>
        {current ? t("changeAlerts") : t("getAlerts")}
      </button>
      {current ? (
        <p className={styles.followNote} data-testid="follow-note">
          <FollowingNote regions={current.regions} />
        </p>
      ) : (
        done === "stopped" && (
          <p className={styles.followNote} role="status">
            {t("stopped")}
          </p>
        )
      )}
      {done === "saved" && current && (
        <p className={styles.status} role="status">
          {t("saved")}
        </p>
      )}
      <SubscriptionDialog
        phenomenon={phenomenon}
        current={current}
        open={open}
        onClose={() => setOpen(false)}
        onDone={(result) => {
          setOpen(false);
          setOutcome({ phenomenonId: phenomenon.id, outcome: result });
        }}
      />
    </div>
  );
}
