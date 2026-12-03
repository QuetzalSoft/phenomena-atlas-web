import { formatIndex, rampGradient, stopPosition } from "./color-scale";
import styles from "./index-map.module.css";

/** Formatted as "1 Dec 2026, 14:05" in the reader's time zone. */
const computedAtFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

interface IndexLegendProps {
  name: string;
  /** Null when the phenomenon has no stops yet. */
  stops: readonly number[] | null;
  computedAt: string | undefined;
  /** Whether the map shows a past computation rather than the current one. */
  past?: boolean;
  /** Why the map shows no index at all, when it does not. */
  note: string | undefined;
}

/**
 * The ramp with the admin's stops under it, evenly spaced as the colours are, so a stop sits
 * under its own colour whatever its value. Beyond the ends, a value takes the end colour.
 */
export function IndexLegend({ name, stops, computedAt, past = false, note }: IndexLegendProps) {
  return (
    <section className={styles.legend} aria-label={`Legend: ${name}`} data-testid="index-legend">
      <h2 className={styles.legendTitle}>{name}</h2>
      {stops && (
        <>
          <div className={styles.legendRamp} style={{ background: rampGradient() }} aria-hidden="true" />
          <ol className={styles.legendStops} aria-label="Index color stops, from the greenest to the reddest">
            {stops.map((stop, index) => (
              <li key={index} style={{ left: `${stopPosition(index, stops.length) * 100}%` }} data-edge={index === 0 ? "start" : index === stops.length - 1 ? "end" : undefined}>
                {formatIndex(stop)}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className={styles.legendNoIndex}>
        <span className={styles.noIndexSwatch} aria-hidden="true" />
        No index
      </p>
      {note ? (
        <p className={styles.legendNote} role="status">{note}</p>
      ) : (
        computedAt && (
          <p className={styles.legendMeta}>
            {past ? "As computed on" : "Updated"} {computedAtFormat.format(new Date(computedAt))}
          </p>
        )
      )}
    </section>
  );
}
