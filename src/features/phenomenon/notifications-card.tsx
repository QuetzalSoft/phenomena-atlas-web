"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import { formatIndex, rampColor, stopPosition } from "@/features/index-map/color-scale";
import { onlyWorsens } from "./index-trend";
import { notificationsAllowed, type NotificationsDraft, turnedOn, worseDirection, worseText } from "./notification-settings";
import { NumberField } from "./number-field";
import { durationText, type IntervalUnit, intervalUnits } from "./refresh-interval";
import type { WeightingExpression } from "./weighting-tree";
import styles from "./phenomenon.module.css";

type NotificationSettings = components["schemas"]["NotificationSettings"];
type Characteristic = components["schemas"]["Characteristic"];

interface NotificationsCardProps {
  value: NotificationsDraft;
  /** What a save sends: null when off, NaN in a field while it is not a number. */
  settings: NotificationSettings | null;
  /** The draft's color stops as a save sends them: null for none, NaN where a stop is empty. */
  stops: number[] | null;
  /** The rest of the draft, to warn about an index that can only get worse. */
  weightingFunction: WeightingExpression;
  characteristics: Characteristic[];
  smoothed: boolean;
  /** The draft's refresh interval, NaN while it is not a number. */
  refreshIntervalMinutes: number;
  thresholdIssue: string | undefined;
  windowIssue: string | undefined;
  floorIssue: string | undefined;
  disabled: boolean;
  onChange: (value: NotificationsDraft) => void;
}

/**
 * Whether and when subscribers are told that a region got worse: a switch, and while it is
 * on, the threshold, the window and an optional floor picked among the color stops.
 */
export function NotificationsCard({ value, settings, stops, weightingFunction, characteristics, smoothed, refreshIntervalMinutes, thresholdIssue, windowIssue, floorIssue, disabled, onChange }: NotificationsCardProps) {
  const t = useTranslations("Notifications");
  const editorT = useTranslations("PhenomenonEditor");
  const definitionT = useTranslations("Definition");
  const worse = worseDirection(stops);
  const warn = value.enabled && !smoothed && onlyWorsens(weightingFunction, characteristics, worse ?? "higher");
  const windowMinutes = settings?.windowMinutes;
  // With an interval longer than the longest window they cannot be valid, so they cannot be
  // turned on. Once on, they can still be turned off, and the window issue says what is wrong.
  const allowed = notificationsAllowed(refreshIntervalMinutes);

  return (
    <section className={styles.card} aria-labelledby="notifications-title">
      <div>
        <h2 id="notifications-title" className={styles.cardTitle}>{t("title")}</h2>
        <p className={styles.muted}>{t("lead")}</p>
      </div>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={value.enabled}
          disabled={disabled || (!allowed && !value.enabled)}
          aria-describedby={!allowed && !value.enabled ? "notifications-unavailable" : undefined}
          onChange={(event) => onChange(event.target.checked ? turnedOn(value, refreshIntervalMinutes) : { ...value, enabled: false })}
        />
        {t("enable")}
      </label>
      {value.enabled ? (
        <>
          <div className={styles.smoothingFields}>
            <div className={styles.field}>
              <label htmlFor="notification-threshold">{t("threshold")}</label>
              <NumberField
                id="notification-threshold"
                className={`${styles.input} ${styles.restInput}`}
                value={value.threshold}
                min={0}
                disabled={disabled}
                aria-invalid={!!thresholdIssue || undefined}
                aria-describedby={thresholdIssue ? "notification-threshold-issue" : "notification-threshold-hint"}
                onValueChange={(threshold) => onChange({ ...value, threshold })}
              />
              {thresholdIssue ? (
                <span id="notification-threshold-issue" className={styles.errorText}>{thresholdIssue}</span>
              ) : (
                <span id="notification-threshold-hint" className={styles.hint}>{t("thresholdHint")}</span>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="notification-window-amount">{t("window")}</label>
              <div className={styles.intervalRow}>
                <NumberField
                  id="notification-window-amount"
                  className={styles.input}
                  value={value.window.amount}
                  min={0}
                  disabled={disabled}
                  aria-invalid={!!windowIssue || undefined}
                  aria-describedby={windowIssue ? "notification-window-issue" : "notification-window-text"}
                  onValueChange={(amount) => onChange({ ...value, window: { ...value.window, amount }, windowSet: true })}
                />
                <select
                  className={styles.input}
                  aria-label={t("windowUnit")}
                  value={value.window.unit}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...value, window: { ...value.window, unit: event.target.value as IntervalUnit }, windowSet: true })}
                >
                  {[...intervalUnits].reverse().map((info) => (
                    <option key={info.unit} value={info.unit}>{editorT(`unitName.${info.unit}`)}</option>
                  ))}
                </select>
              </div>
              {windowIssue ? (
                <span id="notification-window-issue" className={styles.errorText}>{windowIssue}</span>
              ) : (
                <span id="notification-window-text" className={styles.hint} data-testid="notification-window-text">
                  {windowMinutes !== undefined && Number.isInteger(windowMinutes) && windowMinutes > 0 ? t("windowText", { duration: durationText(windowMinutes, definitionT) }) : ""}
                </span>
              )}
            </div>
          </div>
          <FloorPicker floor={value.floor} stops={stops} issue={floorIssue} disabled={disabled} onChange={(floor) => onChange({ ...value, floor })} />
          <p className={styles.hint} data-testid="worse-text">{worseText(stops, definitionT)}</p>
          {warn && (
            <p className={styles.warning} data-testid="notifications-warning">
              {t("growsWarning", { direction: worse ?? "higher" })}
            </p>
          )}
        </>
      ) : allowed ? (
        <span className={styles.hint} data-testid="notifications-off">{t("off")}</span>
      ) : (
        <span id="notifications-unavailable" className={styles.hint} data-testid="notifications-off">{t("needsShorterRefresh")}</span>
      )}
    </section>
  );
}

interface FloorPickerProps {
  floor: number | undefined;
  stops: number[] | null;
  issue: string | undefined;
  disabled: boolean;
  onChange: (floor: number | undefined) => void;
}

/**
 * No floor, or one of the draft's color stops, each with its colour and value. A floor that is
 * no longer among the stops stays listed while it is chosen, so the admin sees what to change.
 */
function FloorPicker({ floor, stops, issue, disabled, onChange }: FloorPickerProps) {
  const t = useTranslations("Notifications");
  const stopsT = useTranslations("ColorStops");
  const count = stops?.length ?? 0;
  const missing = floor !== undefined && floor >= count;
  // Without stops there is nothing to pick, unless a floor left behind has to be cleared.
  const unavailable = count === 0 && !missing;
  const describedBy = issue ? "notification-floor-issue" : unavailable ? "notification-floor-unavailable" : "notification-floor-hint";
  const name = (index: number) => (index === 0 ? stopsT("greenest") : index === count - 1 ? stopsT("reddest") : stopsT("stopN", { n: index + 1 }));

  return (
    <fieldset className={styles.floor} disabled={disabled || unavailable} aria-describedby={describedBy} aria-invalid={!!issue || undefined} data-testid="notification-floor">
      <legend>{t("floor")}</legend>
      <label className={styles.check}>
        <input type="radio" name="notification-floor" checked={floor === undefined} onChange={() => onChange(undefined)} />
        {t("noFloor")}
      </label>
      {(stops ?? []).map((stop, index) => (
        <label key={index} className={styles.check}>
          <input type="radio" name="notification-floor" checked={floor === index} onChange={() => onChange(index)} />
          <span className={styles.stopSwatch} style={{ background: rampColor(stopPosition(index, count)) }} aria-hidden="true" />
          <span>{name(index)}</span>{" "}
          <span className={styles.floorValue}>{Number.isFinite(stop) ? formatIndex(stop) : "—"}</span>
        </label>
      ))}
      {missing && (
        <label className={styles.check}>
          <input type="radio" name="notification-floor" checked readOnly />
          {t("missingStop", { n: floor + 1 })}
        </label>
      )}
      {issue ? (
        <span id="notification-floor-issue" className={styles.errorText}>{issue}</span>
      ) : unavailable ? (
        <span id="notification-floor-unavailable" className={styles.hint}>{t("floorNeedsStops")}</span>
      ) : (
        <span id="notification-floor-hint" className={styles.hint}>{t("floorHint")}</span>
      )}
    </fieldset>
  );
}
