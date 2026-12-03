"use client";

import {
  formatIndex,
  maxColorStops,
  minColorStops,
  rampColor,
  rampGradient,
  stopPosition,
} from "@/features/index-map/color-scale";
import { CloseIcon } from "./icons";
import {
  type ContactItem,
  maxLevelContacts,
  newContact,
  newScale,
  reversed,
  type StopItem,
  withStopAdded,
} from "./index-color-stops";
import { NumberField } from "./number-field";
import styles from "./phenomenon.module.css";

interface ColorStopsFieldProps {
  items: StopItem[];
  issue: string | undefined;
  levelsIssue: string | undefined;
  /** Only a draft may be left without a colour scale. */
  canClear: boolean;
  disabled: boolean;
  onChange: (items: StopItem[]) => void;
}

/**
 * The index values where the map turns from green to red. Each row shows the colour its stop
 * takes; the colours come from one fixed ramp, so the admin only places the values.
 */
export function ColorStopsField({
  items,
  issue,
  levelsIssue,
  canClear,
  disabled,
  onChange,
}: ColorStopsFieldProps) {
  if (items.length === 0) {
    return (
      <div className={styles.field}>
        <p className={styles.hint} data-testid="color-stops-empty">
          No colour scale yet. The map needs one to be published.
        </p>
        <div>
          <button
            type="button"
            className={styles.linkButton}
            disabled={disabled}
            onClick={() => onChange(newScale())}
          >
            Add a colour scale
          </button>
        </div>
        {issue && (
          <span id="color-stops-issue" className={styles.errorText}>
            {issue}
          </span>
        )}
      </div>
    );
  }

  const set = (uid: string, patch: Partial<StopItem>) =>
    onChange(
      items.map((item) => (item.uid === uid ? { ...item, ...patch } : item)),
    );
  const label = (index: number) =>
    index === 0
      ? "Greenest"
      : index === items.length - 1
        ? "Reddest"
        : `Stop ${index + 1}`;
  const preview = items.every(
    (item) => item.value !== undefined && Number.isFinite(item.value),
  );

  return (
    <div className={styles.field}>
      <div className={styles.stopsPreview} aria-hidden="true">
        <div
          className={styles.stopsRamp}
          style={{ background: rampGradient() }}
        />
        {preview && (
          <ol className={styles.stopsTicks}>
            {items.map((item, index) => (
              <li
                key={item.uid}
                style={{ left: `${stopPosition(index, items.length) * 100}%` }}
                data-edge={
                  index === 0
                    ? "start"
                    : index === items.length - 1
                      ? "end"
                      : undefined
                }
              >
                {formatIndex(item.value as number)}
              </li>
            ))}
          </ol>
        )}
      </div>
      <ol
        className={styles.stops}
        aria-label="Colour stops, from the greenest to the reddest"
        data-testid="color-stops"
      >
        {items.map((item, index) => (
          <li
            key={item.uid}
            className={styles.stopItem}
            data-testid="color-stop"
          >
            <div className={styles.stop}>
              <span
                className={styles.stopSwatch}
                style={{
                  background: rampColor(stopPosition(index, items.length)),
                }}
                aria-hidden="true"
              />
              <label
                htmlFor={`color-stop-${item.uid}`}
                className={styles.stopLabel}
              >
                {label(index)}
              </label>
              <NumberField
                id={`color-stop-${item.uid}`}
                className={styles.input}
                value={item.value}
                disabled={disabled}
                aria-invalid={!!issue || undefined}
                aria-describedby={
                  issue ? "color-stops-issue" : "color-stops-hint"
                }
                onValueChange={(value) => set(item.uid, { value })}
              />
              <button
                type="button"
                className={styles.iconButton}
                aria-label={
                  index === 0 || index === items.length - 1
                    ? `Remove the ${label(index).toLowerCase()} stop`
                    : `Remove ${label(index).toLowerCase()}`
                }
                title="Remove"
                disabled={disabled || items.length <= minColorStops}
                onClick={() =>
                  onChange(
                    items.filter((candidate) => candidate.uid !== item.uid),
                  )
                }
              >
                <CloseIcon />
              </button>
            </div>
            <div className={styles.stopLevel}>
              <input
                className={styles.input}
                aria-label={`Level name, ${label(index).toLowerCase()}`}
                placeholder="Level, such as alto"
                value={item.level}
                maxLength={40}
                disabled={disabled}
                aria-invalid={
                  (!!levelsIssue && item.level.trim() === "") || undefined
                }
                aria-describedby={
                  levelsIssue ? "index-levels-issue" : undefined
                }
                onChange={(event) =>
                  set(item.uid, { level: event.target.value })
                }
              />
              <textarea
                className={styles.input}
                aria-label={`Recommendation, ${label(index).toLowerCase()}`}
                placeholder="What to do and whom to call, such as: Si necesitas ayuda, llama al 911"
                value={item.recommendation}
                maxLength={500}
                rows={2}
                disabled={disabled}
                onChange={(event) =>
                  set(item.uid, { recommendation: event.target.value })
                }
              />
            </div>
            <ContactsField
              contacts={item.contacts}
              stopLabel={label(index).toLowerCase()}
              disabled={disabled}
              onChange={(contacts) => set(item.uid, { contacts })}
            />
          </li>
        ))}
      </ol>
      <div className={styles.stopsActions}>
        <button
          type="button"
          className={styles.linkButton}
          disabled={disabled || items.length >= maxColorStops}
          onClick={() => onChange(withStopAdded(items))}
        >
          Add a stop
        </button>
        <button
          type="button"
          className={styles.linkButton}
          disabled={disabled}
          onClick={() => onChange(reversed(items))}
        >
          Reverse
        </button>
        {canClear && (
          <button
            type="button"
            className={styles.linkButton}
            disabled={disabled}
            onClick={() => onChange([])}
          >
            Remove the colour scale
          </button>
        )}
      </div>
      {levelsIssue && (
        <span id="index-levels-issue" className={styles.errorText}>
          {levelsIssue}
        </span>
      )}
      {issue ? (
        <span id="color-stops-issue" className={styles.errorText}>
          {issue}
        </span>
      ) : (
        <span id="color-stops-hint" className={styles.hint}>
          From {minColorStops} to {maxColorStops} stops, from low to high, or
          from high to low when a higher index is better. An index beyond the
          first or last stop takes its colour. A region is at the level of the
          last stop its index reached. Changing them only repaints the map.
        </span>
      )}
    </div>
  );
}

interface ContactsFieldProps {
  contacts: ContactItem[];
  /** Which stop they belong to, to name the fields for screen readers. */
  stopLabel: string;
  disabled: boolean;
  onChange: (contacts: ContactItem[]) => void;
}

/** Whom a region at this level can call or write to on WhatsApp. The map shows each as a link. */
function ContactsField({ contacts, stopLabel, disabled, onChange }: ContactsFieldProps) {
  const set = (uid: string, patch: Partial<ContactItem>) =>
    onChange(contacts.map((contact) => (contact.uid === uid ? { ...contact, ...patch } : contact)));
  return (
    <div className={styles.levelContacts}>
      {contacts.length > 0 && (
        <ul className={styles.contactList} aria-label={`Contacts, ${stopLabel}`}>
          {contacts.map((contact) => (
            <li key={contact.uid} className={styles.contactRow} data-testid="level-contact">
              <select
                className={styles.input}
                aria-label="Channel"
                value={contact.channel}
                disabled={disabled}
                onChange={(event) => set(contact.uid, { channel: event.target.value as ContactItem["channel"] })}
              >
                <option value="phone">Phone</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
              <input
                className={styles.input}
                aria-label="Contact name"
                placeholder="Such as Emergencias"
                value={contact.label}
                maxLength={60}
                disabled={disabled}
                onChange={(event) => set(contact.uid, { label: event.target.value })}
              />
              <input
                className={styles.input}
                aria-label="Number"
                inputMode="tel"
                placeholder={contact.channel === "whatsapp" ? "+52 33 5164 4440" : "911"}
                value={contact.number}
                maxLength={20}
                disabled={disabled}
                onChange={(event) => set(contact.uid, { number: event.target.value })}
              />
              <button
                type="button"
                className={styles.iconButton}
                aria-label={`Remove the contact ${contact.label || "without a name"}`}
                title="Remove"
                disabled={disabled}
                onClick={() => onChange(contacts.filter((candidate) => candidate.uid !== contact.uid))}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <button
          type="button"
          className={styles.linkButton}
          disabled={disabled || contacts.length >= maxLevelContacts}
          onClick={() => onChange([...contacts, newContact()])}
        >
          Add a phone or WhatsApp contact
        </button>
      </div>
    </div>
  );
}
