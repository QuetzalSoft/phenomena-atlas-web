import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./site-header.module.css";

interface SiteHeaderProps {
  /** Links beside the product name. */
  nav: ReactNode;
  /** Who is signed in, or a way to sign in. */
  account: ReactNode;
  /** How to choose the language. */
  language: ReactNode;
}

export async function SiteHeader({ nav, account, language }: SiteHeaderProps) {
  const t = await getTranslations("Header");
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>Phenomena Atlas</Link>
        <nav className={styles.nav} aria-label={t("mainNavigation")}>{nav}</nav>
        <div className={styles.account}>
          {language}
          {account}
        </div>
      </div>
    </header>
  );
}
