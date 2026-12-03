"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useEffect } from "react";
import { formatIndex, indexColor, levelIndex, noIndexColor, riskTrend, type Trend } from "./color-scale";
import styles from "./index-map.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type LevelContact = components["schemas"]["LevelContact"];

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const trendText: Record<Trend, string> = {
  up: "The risk went up",
  down: "The risk went down",
  same: "The risk has not changed",
};

/** Where a contact's link goes: a call, or a WhatsApp chat, which needs the number's digits alone. */
export function contactHref(contact: LevelContact): string {
  const digits = contact.number.replace(/[^0-9]/g, "");
  return contact.channel === "whatsapp" ? `https://wa.me/${digits}` : `tel:${contact.number.startsWith("+") ? "+" : ""}${digits}`;
}

interface RegionCardProps {
  name: string;
  municipality: string;
  phenomenon: Phenomenon;
  /** The region's index in the computation the map shows; null when it has none. */
  value: number | null;
  computedAt: string | undefined;
  /** The region's index in the computation before, to tell whether the risk went up or down. */
  previous: { value: number | null; computedAt: string } | undefined;
  onClose: () => void;
}

/**
 * The region chosen on the map: its level, whether the risk went up or down since the
 * computation before, and what the admin recommends at that level, with whom to call
 * (ADR 0026 in the system repository).
 */
export function RegionCard({ name, municipality, phenomenon, value, computedAt, previous, onClose }: RegionCardProps) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const stops = phenomenon.indexColorStops;
  const level = stops && value !== null ? phenomenon.indexLevels?.[levelIndex(stops, value)] : undefined;
  const trend = stops && value !== null && typeof previous?.value === "number" ? riskTrend(stops, previous.value, value) : undefined;
  const day = computedAt ? dayFormat.format(new Date(computedAt)) : undefined;

  return (
    <section className={styles.regionCard} aria-labelledby="region-card-name" data-testid="region-card">
      <span
        className={styles.regionCardBar}
        data-no-index={value === null || undefined}
        style={{ background: stops ? indexColor(stops, value) : noIndexColor }}
        aria-hidden="true"
      />
      <div className={styles.regionCardBody}>
        <header className={styles.regionCardHeader}>
          <div>
            <h2 id="region-card-name" className={styles.regionCardName}>{name}</h2>
            {municipality && <p className={styles.regionCardMuted}>{municipality}</p>}
          </div>
          <button type="button" className={styles.regionCardClose} aria-label="Close" title="Close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        {value === null ? (
          <p className={styles.regionCardMuted}>This region has no index{day ? ` on ${day}` : ""}, so there is no level to show.</p>
        ) : (
          <>
            {trend && previous && (
              <p className={styles.regionCardTrend} data-trend={trend} data-testid="region-trend">
                <span aria-hidden="true">{trend === "up" ? "↑" : trend === "down" ? "↓" : "→"}</span>
                {trendText[trend]} since {dayFormat.format(new Date(previous.computedAt))}
              </p>
            )}
            <p className={styles.regionCardLevel} data-testid="region-level">
              {level ? (
                <>
                  Current level: <strong>{level.name}</strong>
                </>
              ) : (
                <>
                  Index <strong>{formatIndex(value)}</strong>
                </>
              )}
              {day && <span className={styles.regionCardMuted}> · {day}</span>}
            </p>
            {level?.recommendation && <p className={styles.regionCardRecommendation}>{level.recommendation}</p>}
            {level && level.contacts.length > 0 && (
              <ul className={styles.regionCardContacts} aria-label="Contacts">
                {level.contacts.map((contact) => (
                  <li key={`${contact.channel}-${contact.number}-${contact.label}`}>
                    <a
                      className={styles.regionCardContact}
                      href={contactHref(contact)}
                      data-channel={contact.channel}
                      {...(contact.channel === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    >
                      <span className={styles.regionCardChannel}>{contact.channel === "whatsapp" ? "WhatsApp" : "Call"}</span>
                      <span className={styles.regionCardContactText}>
                        <span>{contact.label}</span>
                        <span className={styles.regionCardNumber}>{contact.number}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
