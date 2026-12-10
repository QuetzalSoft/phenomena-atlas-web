"use client";

import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { isCurrentPath, NavLink } from "./nav-link";
import { followedLink, useDismiss } from "./use-dismiss";
import styles from "./site-header.module.css";

export interface NavGroupLink {
  href: string;
  label: string;
}

/**
 * Links of the main navigation grouped under one name, so the header keeps one line as links are
 * added: a disclosure, a button that shows them below it. The button is marked when the current
 * page is one of them. In the narrow header's menu the links are always shown, under the same name.
 */
export function NavGroup({ id, label, links }: { id: string; label: string; links: readonly NavGroupLink[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useDismiss(open, setOpen, root, button);
  const current = links.some((link) => isCurrentPath(pathname, link.href));

  return (
    <div ref={root} className={styles.group}>
      <button
        ref={button}
        type="button"
        className={styles.groupButton}
        aria-expanded={open}
        aria-controls={id}
        data-current={current || undefined}
        onClick={() => setOpen(!open)}
      >
        {label}
        <svg viewBox="0 0 12 12" width={10} height={10} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
        </svg>
      </button>
      <span className={styles.groupLabel}>{label}</span>
      <ul id={id} className={styles.groupList} data-open={open || undefined} onClick={(event) => followedLink(event) && setOpen(false)}>
        {links.map((link) => (
          <li key={link.href}>
            <NavLink href={link.href}>{link.label}</NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
