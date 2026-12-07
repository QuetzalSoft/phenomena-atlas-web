"use client";

import { type RefObject, useEffect } from "react";

/**
 * Closes something the header opened: on Escape, which also returns focus to the button that opened
 * it, and on a click anywhere outside `container`. Listens only while it is open.
 */
export function useDismiss(open: boolean, setOpen: (open: boolean) => void, container: RefObject<HTMLElement | null>, opener: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        opener.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, setOpen, container, opener]);
}

/** Whether a click inside a panel followed one of its links, after which the panel closes. */
export const followedLink = (event: { target: EventTarget }) => event.target instanceof Element && event.target.closest("a") !== null;
