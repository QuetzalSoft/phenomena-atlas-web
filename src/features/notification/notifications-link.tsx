import Link from "next/link";
import styles from "./notification.module.css";

/**
 * The account menu's way to the notifications page: a bell, so the header keeps its width. The
 * label names it for assistive technology and shows as a tooltip on hover.
 */
export function NotificationsLink({ label }: { label: string }) {
  return (
    <Link href="/notifications" className={styles.bellLink} aria-label={label} title={label}>
      <svg viewBox="0 0 20 20" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 3a4.5 4.5 0 0 0-4.5 4.5c0 4-1.75 5.5-1.75 5.5h12.5S14.5 11.5 14.5 7.5A4.5 4.5 0 0 0 10 3Z" />
        <path d="M8.5 16a1.6 1.6 0 0 0 3 0" />
      </svg>
    </Link>
  );
}
