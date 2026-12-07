import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { ReactNode } from "react";
import { HeaderMenu } from "./header-menu";
import styles from "./site-header.module.css";

interface SiteHeaderProps {
  /** Links beside the product name. */
  nav: ReactNode;
  /** Who is signed in, or a way to sign in. */
  account: ReactNode;
  /** How to choose the language. */
  language: ReactNode;
  /**
   * The way to one's notifications, given for a signed-in account. With it, the header folds into
   * a "Menu" below its breakpoint, keeping the bell in sight; without it, the header is laid out as
   * it always was for visitors. It also lets the signed-in header grow past the page's width, up
   * to the widest page's, so its one line fits on pages of the usual width.
   */
  bell?: ReactNode;
}

export async function SiteHeader({ nav, account, language, bell }: SiteHeaderProps) {
  const t = await getTranslations("Header");
  const main = <nav className={styles.nav} aria-label={t("mainNavigation")}>{nav}</nav>;
  return (
    <header className={styles.header}>
      <div className={bell ? `${styles.inner} ${styles.signedIn}` : styles.inner}>
        <Link href="/" className={styles.brand}>Phenomena Atlas</Link>
        {bell ? (
          <HeaderMenu label={t("menu")} bell={bell}>
            {main}
            <div className={styles.account}>
              {language}
              <span className={styles.wideBell}>{bell}</span>
              {account}
            </div>
          </HeaderMenu>
        ) : (
          <>
            {main}
            <div className={styles.account}>
              {language}
              {account}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
