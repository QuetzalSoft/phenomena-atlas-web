import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { Unsubscribe } from "@/features/notification/unsubscribe";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Unsubscribe");
  // The link's token must not travel to other sites in the Referer header.
  return { title: t("meta"), referrer: "no-referrer" };
}

/**
 * Where the link of every notification mail leads, for anyone holding it, signed in or not. The
 * token is read in the browser and taken out of the address bar there.
 */
export default async function UnsubscribePage() {
  const t = await getTranslations("Unsubscribe");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>{t("eyebrow")}</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <Unsubscribe />
    </main>
  );
}
