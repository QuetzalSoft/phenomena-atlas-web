// A phenomenon's index color stops as an admin edits them. See ADR 0022 in the system
// repository; how they become colours is in features/index-map/color-scale.ts.

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { colorStopsIssue, maxColorStops } from "@/features/index-map/color-scale";

type IndexLevel = components["schemas"]["IndexLevel"];
type ContactChannel = components["schemas"]["ContactChannel"];

/** A contact's number, as the contract accepts it: digits and spaces, with an optional leading +. */
export const contactNumberPattern = /^\+?[0-9][0-9 ]{1,18}[0-9]$/;

/** The most contacts a level has. From `IndexLevel` in the contract. */
export const maxLevelContacts = 5;

/** One contact being edited. */
export interface ContactItem {
  uid: string;
  label: string;
  channel: ContactChannel;
  number: string;
}

/**
 * One stop being edited, with the level its regions are at (ADR 0026). `value` is undefined
 * while empty, NaN while not a number. `level` and `recommendation` are empty when unset.
 */
export interface StopItem {
  uid: string;
  value: number | undefined;
  level: string;
  recommendation: string;
  contacts: ContactItem[];
}

let uidCounter = 0;
const nextUid = () => `s${(uidCounter += 1)}`;

/** The stops of a saved phenomenon, with their levels, as rows to edit; none when it has no colour scale. */
export function stopItemsOf(stops: readonly number[] | null, levels: readonly IndexLevel[] | null = null): StopItem[] {
  return (stops ?? []).map((value, index) => ({
    uid: nextUid(),
    value,
    level: levels?.[index]?.name ?? "",
    recommendation: levels?.[index]?.recommendation ?? "",
    contacts: (levels?.[index]?.contacts ?? []).map((contact) => ({ uid: nextUid(), ...contact })),
  }));
}

/** What a change sends: null for no colour scale, NaN where a stop holds no number. */
export function stopsOf(items: readonly StopItem[]): number[] | null {
  return items.length === 0 ? null : items.map((item) => item.value ?? Number.NaN);
}

const emptyStop = (value: number | undefined = undefined): StopItem => ({ uid: nextUid(), value, level: "", recommendation: "", contacts: [] });

/** A new contact to fill in, by phone unless chosen otherwise. */
export const newContact = (): ContactItem => ({ uid: nextUid(), label: "", channel: "phone", number: "" });

/**
 * What a change sends as levels: null when no stop has a level or a recommendation, so a
 * phenomenon can be painted without them; otherwise one per stop, trimmed.
 */
export function levelsOf(items: readonly StopItem[]): IndexLevel[] | null {
  if (items.every((item) => item.level.trim() === "" && item.recommendation.trim() === "" && item.contacts.length === 0)) {
    return null;
  }
  return items.map((item) => ({
    name: item.level.trim(),
    recommendation: item.recommendation.trim(),
    contacts: item.contacts.map((contact) => ({ label: contact.label.trim(), channel: contact.channel, number: contact.number.trim() })),
  }));
}

/** What is wrong with the levels a change sends, or undefined. */
export function indexLevelsIssue(levels: readonly IndexLevel[] | null): string | undefined {
  if (levels?.some((level) => level.name === "")) {
    return "Name the level of every stop, or leave every level and recommendation empty.";
  }
  if (levels?.some((level) => level.name.length > 40 || level.recommendation.length > 500)) {
    return "Keep level names to 40 characters and recommendations to 500.";
  }
  const contacts = levels?.flatMap((level) => level.contacts) ?? [];
  if (contacts.some((contact) => contact.label === "" || contact.number === "")) {
    return "Give every contact a name and a number.";
  }
  if (contacts.some((contact) => !contactNumberPattern.test(contact.number))) {
    return "Write a number with digits and spaces, and + only at the start, such as 911 or +52 33 5164 4440.";
  }
  if (contacts.some((contact) => contact.channel === "whatsapp" && !contact.number.startsWith("+"))) {
    return "Start every WhatsApp number with + and its country code, such as +52 33 5164 4440.";
  }
  return undefined;
}

/** A first colour scale: two empty stops to fill in. */
export function newScale(): StopItem[] {
  return [emptyStop(), emptyStop()];
}

/**
 * The stops with one more at the red end, continuing the step between the last two, or empty
 * when that step is not known yet. Unchanged at the most stops allowed.
 */
export function withStopAdded(items: readonly StopItem[]): StopItem[] {
  if (items.length >= maxColorStops) {
    return [...items];
  }
  const last = items.at(-1)?.value;
  const before = items.at(-2)?.value;
  const known = last !== undefined && before !== undefined && Number.isFinite(last) && Number.isFinite(before) && last !== before;
  return [...items, emptyStop(known ? last + (last - before) : undefined)];
}

/** The stops in the other order, so that the other end is green. */
export function reversed(items: readonly StopItem[]): StopItem[] {
  return [...items].reverse();
}

/** What is wrong with the stops a change sends, or undefined. None at all is a problem only once published. */
export function indexColorStopsIssue(stops: number[] | null, status: "draft" | "published" | "archived"): string | undefined {
  if (stops === null) {
    return status === "draft" ? undefined : "Add a colour scale. A published or archived phenomenon needs one.";
  }
  return colorStopsIssue(stops.map((stop) => (Number.isNaN(stop) ? undefined : stop)));
}
