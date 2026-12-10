"use client";

import { useTranslations } from "next-intl";
import { formatIndex, maxColorStops, minColorStops, rampColor, rampGradient, stopPosition } from "@/features/index-map/color-scale";
import { CloseIcon } from "./icons";
import { newScale, reversed, type StopItem, withStopAdded } from "./index-color-stops";
import { NumberField } from "./number-field";
import styles from "./phenomenon.module.css";

interface ColorStopsFieldProps {
  items: StopItem[];
  issue: string | undefined;
  /** Only a draft may be left without a colour scale. */
  canClear: boolean;
  disabled: boolean;
  onChange: (items: StopItem[]) => void;
}

/**
 * The index values where the map turns from green to red. Each row shows the colour its stop
 * takes; the colours come from one fixed ramp, so the admin only places the values.
 */
export function ColorStopsField({ items, issue, canClear, disabled, onChange }: ColorStopsFieldProps) {
  const t = useTranslations("ColorStops");
  if (items.length === 0) {
    return (
      <div className={styles.field}>
        <p className={styles.hint} data-testid="color-stops-empty">
          {t("empty")}
        </p>
        <div>
          <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange(newScale())}>
            {t("add")}
          </button>
        </div>
        {issue && <span id="color-stops-issue" className={styles.errorText}>{issue}</span>}
      </div>
    );
  }

  const set = (uid: string, value: number | undefined) => onChange(items.map((item) => (item.uid === uid ? { ...item, value } : item)));
  const label = (index: number) => (index === 0 ? t("greenest") : index === items.length - 1 ? t("reddest") : t("stopN", { n: index + 1 }));
  const preview = items.every((item) => item.value !== undefined && Number.isFinite(item.value));

  return (
    <div className={styles.field}>
      <div className={styles.stopsPreview} aria-hidden="true">
        <div className={styles.stopsRamp} style={{ background: rampGradient() }} />
        {preview && (
          <ol className={styles.stopsTicks}>
            {items.map((item, index) => (
              <li key={item.uid} style={{ left: `${stopPosition(index, items.length) * 100}%` }} data-edge={index === 0 ? "start" : index === items.length - 1 ? "end" : undefined}>
                {formatIndex(item.value as number)}
              </li>
            ))}
          </ol>
        )}
      </div>
      <ol className={styles.stops} aria-label={t("listLabel")} data-testid="color-stops">
        {items.map((item, index) => (
          <li key={item.uid} className={styles.stop}>
            <span className={styles.stopSwatch} style={{ background: rampColor(stopPosition(index, items.length)) }} aria-hidden="true" />
            <label htmlFor={`color-stop-${item.uid}`} className={styles.stopLabel}>{label(index)}</label>
            <NumberField
              id={`color-stop-${item.uid}`}
              className={styles.input}
              value={item.value}
              disabled={disabled}
              aria-invalid={!!issue || undefined}
              aria-describedby={issue ? "color-stops-issue" : "color-stops-hint"}
              onValueChange={(value) => set(item.uid, value)}
            />
            <button
              type="button"
              className={styles.iconButton}
              aria-label={index === 0 || index === items.length - 1 ? t("removeAria", { name: label(index).toLowerCase() }) : t("removeNamed", { name: label(index).toLowerCase() })}
              title={t("remove")}
              disabled={disabled || items.length <= minColorStops}
              onClick={() => onChange(items.filter((candidate) => candidate.uid !== item.uid))}
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.stopsActions}>
        <button type="button" className={styles.linkButton} disabled={disabled || items.length >= maxColorStops} onClick={() => onChange(withStopAdded(items))}>
          {t("addStop")}
        </button>
        <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange(reversed(items))}>
          {t("reverse")}
        </button>
        {canClear && (
          <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange([])}>
            {t("clear")}
          </button>
        )}
      </div>
      {issue ? (
        <span id="color-stops-issue" className={styles.errorText}>{issue}</span>
      ) : (
        <span id="color-stops-hint" className={styles.hint}>
          {t("hint", { min: minColorStops, max: maxColorStops })}
        </span>
      )}
    </div>
  );
}
