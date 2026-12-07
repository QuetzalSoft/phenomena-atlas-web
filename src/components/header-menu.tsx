"use client";

import { type ReactNode, useRef, useState } from "react";
import { followedLink, useDismiss } from "./use-dismiss";
import styles from "./site-header.module.css";

/**
 * The signed-in header's navigation and account area. From the header's breakpoint up they are laid
 * out in one line; below it they fold into a panel that a "Menu" button opens, with the bell kept
 * beside the button.
 */
export function HeaderMenu({ label, bell, children }: { label: string; bell: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useDismiss(open, setOpen, root, button);

  return (
    <div ref={root} className={styles.menuRoot}>
      <div className={styles.bar}>
        {bell}
        <button ref={button} type="button" className={styles.menuButton} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" aria-hidden="true">
            <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
          </svg>
          {label}
        </button>
      </div>
      <div id="site-menu" className={styles.panel} data-open={open || undefined} onClick={(event) => followedLink(event) && setOpen(false)}>
        {children}
      </div>
    </div>
  );
}
