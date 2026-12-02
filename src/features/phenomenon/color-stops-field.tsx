"use client";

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
  if (items.length === 0) {
    return (
      <div className={styles.field}>
        <p className={styles.hint} data-testid="color-stops-empty">
          No colour scale yet. The map needs one to be published.
        </p>
        <div>
          <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange(newScale())}>
            Add a colour scale
          </button>
        </div>
        {issue && <span id="color-stops-issue" className={styles.errorText}>{issue}</span>}
      </div>
    );
  }

  const set = (uid: string, value: number | undefined) => onChange(items.map((item) => (item.uid === uid ? { ...item, value } : item)));
  const label = (index: number) => (index === 0 ? "Greenest" : index === items.length - 1 ? "Reddest" : `Stop ${index + 1}`);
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
      <ol className={styles.stops} aria-label="Colour stops, from the greenest to the reddest" data-testid="color-stops">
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
              aria-label={index === 0 || index === items.length - 1 ? `Remove the ${label(index).toLowerCase()} stop` : `Remove ${label(index).toLowerCase()}`}
              title="Remove"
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
          Add a stop
        </button>
        <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange(reversed(items))}>
          Reverse
        </button>
        {canClear && (
          <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => onChange([])}>
            Remove the colour scale
          </button>
        )}
      </div>
      {issue ? (
        <span id="color-stops-issue" className={styles.errorText}>{issue}</span>
      ) : (
        <span id="color-stops-hint" className={styles.hint}>
          From {minColorStops} to {maxColorStops} stops, from low to high, or from high to low when a higher index is better. An index beyond the first or last stop takes
          its colour. Changing them only repaints the map.
        </span>
      )}
    </div>
  );
}
