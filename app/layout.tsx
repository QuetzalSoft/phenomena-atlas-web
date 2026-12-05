import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LanguageSelect } from "@/components/language-select";
import { NavLink } from "@/components/nav-link";
import { SiteHeader } from "@/components/site-header";
import { AccountMenu } from "@/features/account/account-menu";
import { roleAtLeast } from "@/features/account/role";
import { auth } from "@/lib/auth";
import { getViewer } from "@/lib/api/server";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Phenomena Atlas", template: "%s - Phenomena Atlas" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [session, viewer, locale, t] = await Promise.all([
    auth(),
    getViewer(),
    getLocale(),
    getTranslations("Nav"),
  ]);
  const signedIn = viewer.state === "signed-in";
  const isAdmin = signedIn && viewer.account.role === "admin";
  const isAnalyst = signedIn && roleAtLeast(viewer.account.role, "analyst");

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          <Providers session={session}>
            <SiteHeader
              nav={
                <>
                  <NavLink href="/dashboard">{t("systemStatus")}</NavLink>
                  {signedIn && <NavLink href="/reports/new">{t("fileReport")}</NavLink>}
                  {signedIn && <NavLink href="/reports/mine">{t("myReports")}</NavLink>}
                  {isAnalyst && <NavLink href="/reports/load">{t("loadReports")}</NavLink>}
                  {isAdmin && <NavLink href="/admin/accounts">{t("accounts")}</NavLink>}
                  {isAdmin && <NavLink href="/admin/regions">{t("regions")}</NavLink>}
                  {isAdmin && <NavLink href="/admin/phenomena">{t("phenomena")}</NavLink>}
                  {isAdmin && <NavLink href="/admin/categories">{t("categories")}</NavLink>}
                </>
              }
              language={<LanguageSelect />}
              account={<AccountMenu />}
            />
            {children}
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
