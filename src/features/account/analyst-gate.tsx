import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Notice } from "@/features/account/notice";
import { SignInLink } from "@/features/account/sign-in-link";
import { getViewer } from "@/lib/api/server";
import type { GateAction } from "./gate-what";
import { roleAtLeast } from "./role";

/**
 * Renders the children only for a signed-in analyst or admin, and otherwise the notice that
 * explains why not. Anonymous visitors are sent to sign in and brought back to `path`.
 */
export async function AnalystGate({ path, what, children }: { path: string; what: GateAction; children: ReactNode }) {
  const viewer = await getViewer();
  if (viewer.state === "anonymous") {
    redirect(`/auth/sign-in?callbackUrl=${encodeURIComponent(path)}`);
  }
  const t = await getTranslations("Gate");
  const notice = await getTranslations("Notice");
  const action = t(`what.${what}`);
  if (viewer.state === "expired") {
    return (
      <Notice title={notice("sessionExpiredTitle")} action={<SignInLink label={t("signInAgain")} />}>
        {t("signInAgainTo", { what: action })}
      </Notice>
    );
  }
  if (viewer.state === "unknown") {
    return <Notice title={notice("apiDidNotAnswerTitle")}>{t("apiDidNotAnswer", { what: action })}</Notice>;
  }
  if (!roleAtLeast(viewer.account.role, "analyst")) {
    return (
      <Notice title={notice("analystRequiredTitle")} testId="analyst-required">
        {t("onlyAnalysts", { what: action })}
      </Notice>
    );
  }
  return children;
}
