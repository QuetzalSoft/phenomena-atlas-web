import { useTranslations } from "next-intl";
import ui from "@/components/ui.module.css";

/** A form, so signing out is a POST and a link elsewhere cannot do it. */
export function SignOutButton() {
  const t = useTranslations("Auth");
  return (
    <form action="/auth/sign-out" method="post">
      <button type="submit" className={ui.button}>{t("signOut")}</button>
    </form>
  );
}
