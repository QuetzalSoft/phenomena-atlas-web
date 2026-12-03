import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import ui from "@/components/ui.module.css";
import { SignInLink } from "@/features/account/sign-in-link";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AuthError");
  return { title: t("metaTitle") };
}

export default async function SignInErrorPage() {
  const t = await getTranslations("AuthError");
  return (
    <main className={ui.page}>
      <p className={ui.eyebrow}>Phenomena Atlas</p>
      <h1 className={ui.title}>{t("title")}</h1>
      <p className={ui.lead}>{t("lead")}</p>
      <p className={ui.lead}>
        <SignInLink label={t("tryAgain")} returnTo="/" />
      </p>
    </main>
  );
}
