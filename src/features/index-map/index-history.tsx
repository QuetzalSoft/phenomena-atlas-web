"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { dateLocale } from "@/i18n/locales";
import styles from "./index-map.module.css";

/** How long the player stays on each computation. */
export const playStepMs = 800;

interface IndexHistoryProps {
  /** The computations before the current one, oldest first. */
  past: readonly { computedAt: string }[];
  /** When the current computation was made, if there is one. */
  nowComputedAt: string | undefined;
  /** Where the history starts. */
  since: string;
  /** 0 is the oldest computation, `past.length` is now. */
  position: number;
  onPosition: (position: number) => void;
}

/**
 * The slider under the map: one step per saved computation of the index, the last one now. It
 * can play the steps in order, and stops at now.
 */
export function IndexHistory({ past, nowComputedAt, since, position, onPosition }: IndexHistoryProps) {
  const t = useTranslations("Map");
  const locale = useLocale();
  // Formatted as "1 Dec 2026, 14:05" in the reader's time zone.
  const momentFormat = new Intl.DateTimeFormat(dateLocale(locale), { dateStyle: "medium", timeStyle: "short" });
  const [playRequested, setPlaying] = useState(false);
  const last = past.length;
  const atNow = position >= last;
  // Playing always stops at now.
  const playing = playRequested && !atNow;

  useEffect(() => {
    if (!playing) {
      return;
    }
    const timer = setTimeout(() => {
      if (position + 1 >= last) {
        setPlaying(false);
      }
      onPosition(position + 1);
    }, playStepMs);
    return () => clearTimeout(timer);
  }, [playing, position, last, onPosition]);

  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    // From now, play the whole history again.
    if (atNow) {
      onPosition(0);
    }
    setPlaying(true);
  };

  const computedAt = atNow ? nowComputedAt : past[position]?.computedAt;
  const moment = computedAt ? momentFormat.format(new Date(computedAt)) : t("notComputedYet");

  return (
    <section className={styles.history} aria-label={t("historyLabel")} data-testid="index-history">
      <button
        type="button"
        className={styles.playButton}
        onClick={play}
        aria-label={playing ? t("pause") : t("play")}
        data-playing={playing || undefined}
      >
        {playing ? (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
            <rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M4 2.6v10.8a.8.8 0 0 0 1.2.7l8.6-5.4a.8.8 0 0 0 0-1.4L5.2 1.9a.8.8 0 0 0-1.2.7Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <div className={styles.historyTrack}>
        <p className={styles.historyMoment} data-testid="index-history-moment">
          {atNow ? <span className={styles.historyNowBadge}>{t("now")}</span> : <span className={styles.historyPastBadge}>{t("past")}</span>}
          <span>{moment}</span>
        </p>
        <input
          type="range"
          className={styles.historyRange}
          min={0}
          max={last}
          step={1}
          value={Math.min(position, last)}
          onChange={(event) => {
            setPlaying(false);
            onPosition(Number(event.target.value));
          }}
          aria-label={t("momentShown")}
          aria-valuetext={atNow ? t("nowValue", { moment }) : moment}
        />
        <div className={styles.historyEnds} aria-hidden="true">
          <span>{t("since", { date: momentFormat.format(new Date(since)) })}</span>
          <span>{t("now")}</span>
        </div>
      </div>
      <button
        type="button"
        className={styles.nowButton}
        disabled={atNow}
        onClick={() => {
          setPlaying(false);
          onPosition(last);
        }}
      >
        {t("backToNow")}
      </button>
    </section>
  );
}
