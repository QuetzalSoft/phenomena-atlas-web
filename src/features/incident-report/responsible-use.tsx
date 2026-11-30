import styles from "./incident-report.module.css";

/**
 * Asks for responsible use of reports. Shown on the form and again when confirming, because
 * a report cannot be edited or withdrawn once filed and counts toward a public map.
 */
export function ResponsibleUseNotice({ id }: { id?: string }) {
  return (
    <div id={id} className={styles.responsible} role="note" data-testid="responsible-use">
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden>
        <path d="M10 2.5 1.8 16.8h16.4L10 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M10 8v4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="10" cy="14.6" r="0.95" fill="currentColor" />
      </svg>
      <div>
        <p className={styles.responsibleTitle}>Please use reports responsibly</p>
        <p>
          Every report counts toward a public map that people rely on. File only incidents that really happened, as accurately as you can, and only once.
        </p>
      </div>
    </div>
  );
}
