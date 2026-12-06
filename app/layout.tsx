import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LanguageSelect } from "@/components/language-select";
import { NavGroup } from "@/components/nav-group";
import { NavLink } from "@/components/nav-link";
import { SiteHeader } from "@/components/site-header";
import { AccountMenu } from "@/features/account/account-menu";
import { roleAtLeast } from "@/features/account/role";
import { NotificationsLink } from "@/features/notification/notifications-link";
import { auth } from "@/lib/auth";
import { getViewer } from "@/lib/api/server";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Phenomena Atlas", template: "%s - Phenomena Atlas" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [session, viewer, locale, t, authT] = await Promise.all([
    auth(),
    getViewer(),
    getLocale(),
    getTranslations("Nav"),
    getTranslations("Auth"),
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
                  {signedIn && (
                    <NavGroup
                      id="reports-navigation"
                      label={t("reports")}
                      links={[
                        { href: "/reports/new", label: t("fileReport") },
                        { href: "/reports/mine", label: t("myReports") },
                        ...(isAnalyst ? [{ href: "/reports/load", label: t("loadReports") }] : []),
                      ]}
                    />
                  )}
                  {isAdmin && (
                    <NavGroup
                      id="admin-navigation"
                      label={t("administration")}
                      links={[
                        { href: "/admin/accounts", label: t("accounts") },
                        { href: "/admin/regions", label: t("regions") },
                        { href: "/admin/phenomena", label: t("phenomena") },
                        { href: "/admin/categories", label: t("categories") },
                      ]}
                    />
                  )}
                </>
              }
              language={<LanguageSelect />}
              account={<AccountMenu />}
              bell={signedIn ? <NotificationsLink label={authT("notifications")} /> : undefined}
            />
            {children}
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
