"use client";

import { useTranslations } from "next-intl";
import { Field } from "@/components/field";
import ui from "@/components/ui.module.css";
import {
  type ChoiceOption,
  type Characteristic,
  characteristicTypes,
  type CharacteristicType,
  newOption,
  uniqueKey,
  withType,
  without,
} from "./characteristic-draft";
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from "./icons";
import { NumberField } from "./number-field";
import styles from "./phenomenon.module.css";

/** A characteristic being edited, with what the editor needs to know about it. */
export interface CharacteristicItem {
  /** Stable across edits, for React. Never sent. */
  uid: string;
  value: Characteristic;
  /** As last saved, when it was: its key and type are then fixed, and it can only be retired. */
  saved: Characteristic | undefined;
  /** Whether the admin typed the key, which stops it following the label. */
  keyEdited: boolean;
}

interface CharacteristicsEditorProps {
  items: CharacteristicItem[];
  onChange: (items: CharacteristicItem[]) => void;
  onAdd: () => void;
  issues: ReadonlyMap<string, string>;
  /** Where the API's last refusal points, such as `/characteristics/2/type`. */
  problemPath: string | undefined;
  disabled: boolean;
}

export function CharacteristicsEditor({ items, onChange, onAdd, issues, problemPath, disabled }: CharacteristicsEditorProps) {
  const t = useTranslations("Characteristics");
  const replace = (index: number, item: CharacteristicItem) => onChange(items.map((current, position) => (position === index ? item : current)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved!);
    onChange(next);
  };

  return (
    <>
      {items.length === 0 ? (
        <p className={styles.muted}>{t("empty")}</p>
      ) : (
        <ol className={styles.characteristics} data-testid="characteristics">
          {items.map((item, index) => (
            <CharacteristicRow
              key={item.uid}
              item={item}
              path={`/characteristics/${index}`}
              taken={items.filter((other) => other.uid !== item.uid).map((other) => other.value.key)}
              position={{ index, count: items.length }}
              onChange={(next) => replace(index, next)}
              onMove={(by) => move(index, by)}
              onRemove={() => onChange(items.filter((other) => other.uid !== item.uid))}
              issues={issues}
              problemPath={problemPath}
              disabled={disabled}
            />
          ))}
        </ol>
      )}
      <div className={styles.actions}>
        <button type="button" className={ui.button} onClick={onAdd} disabled={disabled} data-testid="add-characteristic">
          {t("add")}
        </button>
      </div>
    </>
  );
}

interface RowProps {
  item: CharacteristicItem;
  path: string;
  taken: string[];
  position: { index: number; count: number };
  onChange: (item: CharacteristicItem) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  issues: ReadonlyMap<string, string>;
  problemPath: string | undefined;
  disabled: boolean;
}

function CharacteristicRow({ item, path, taken, position, onChange, onMove, onRemove, issues, problemPath, disabled }: RowProps) {
  const t = useTranslations("Characteristics");
  const typeT = useTranslations("CharacteristicType");
  const { value, saved } = item;
  const name = value.label.trim() || t("newName");
  const problem = problemPath !== undefined && (problemPath === path || problemPath.startsWith(`${path}/`));
  const set = (patch: Partial<Characteristic>) => onChange({ ...item, value: { ...value, ...patch } as Characteristic });

  const setLabel = (label: string) => {
    // A new characteristic's key follows its label until the admin types one.
    const key = saved || item.keyEdited ? value.key : uniqueKey(label, taken, "characteristic");
    onChange({ ...item, value: { ...value, label, key } });
  };

  const fieldIssue = (field: string) => issues.get(`${path}/${field}`);

  return (
    <li className={styles.characteristic} data-retired={value.retired || undefined} data-problem={problem || undefined} data-testid="characteristic" data-key={value.key}>
      <div className={styles.characteristicHeader}>
        <div className={styles.characteristicTitle}>
          <span>{name}</span>
          <span className={styles.tag}>{typeT(`${value.type}.label`)}</span>
          {value.required && <span className={styles.tag}>{t("required")}</span>}
          {value.retired && <span className={styles.tag}>{t("retired")}</span>}
          {!saved && <span className={styles.tag}>{t("notSaved")}</span>}
        </div>
        <div className={styles.rowTools}>
          <button type="button" className={styles.iconButton} aria-label={t("moveUpAria", { name })} title={t("moveUp")} disabled={disabled || position.index === 0} onClick={() => onMove(-1)}>
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={t("moveDownAria", { name })}
            title={t("moveDown")}
            disabled={disabled || position.index === position.count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDownIcon />
          </button>
          {saved ? (
            <button type="button" className={`${ui.button} ${styles.compactButton}`} disabled={disabled} onClick={() => set({ retired: !value.retired })}>
              {value.retired ? t("restore") : t("retire")}
            </button>
          ) : (
            <button type="button" className={styles.iconButton} aria-label={t("removeAria", { name })} title={t("remove")} disabled={disabled} onClick={onRemove}>
              <CloseIcon />
            </button>
          )}
        </div>
      </div>

      <div className={styles.grid}>
        <Field label={t("label")} issue={fieldIssue("label")}>
          {(field) => (
            <input className={styles.input} value={value.label} disabled={disabled} maxLength={100} {...field} aria-invalid={!!fieldIssue("label") || undefined} onChange={(event) => setLabel(event.target.value)} />
          )}
        </Field>
        <Field label={t("key")} issue={fieldIssue("key")} hint={saved ? t("keyFixed") : t("keyHint")}>
          {(field) => (
            <input
              className={`${styles.input} ${styles.mono}`}
              value={value.key}
              disabled={disabled || !!saved}
              maxLength={40}
              spellCheck={false}
              autoCapitalize="none"
              {...field}
              aria-invalid={!!fieldIssue("key") || undefined}
              onChange={(event) => onChange({ ...item, keyEdited: true, value: { ...value, key: event.target.value } })}
            />
          )}
        </Field>
        <Field label={t("type")} issue={fieldIssue("type")} hint={saved ? t("keyFixed") : typeT(`${value.type}.description`)}>
          {(field) => (
            <select
              className={styles.input}
              value={value.type}
              disabled={disabled || !!saved}
              {...field}
              onChange={(event) => onChange({ ...item, value: withType(value, event.target.value as CharacteristicType) })}
            >
              {characteristicTypes.map((type) => (
                <option key={type} value={type}>{typeT(`${type}.label`)}</option>
              ))}
            </select>
          )}
        </Field>
        <div className={styles.checkCell}>
          <label className={styles.check}>
            <input type="checkbox" checked={value.required} disabled={disabled} onChange={(event) => set({ required: event.target.checked })} />
            {t("requiredInNew")}
          </label>
        </div>
        <Field label={t("description")} className={styles.wide} hint={t("descriptionHint")}>
          {(field) => (
            <input
              className={styles.input}
              value={value.description ?? ""}
              disabled={disabled}
              maxLength={500}
              {...field}
              onChange={(event) => onChange({ ...item, value: withDescription(value, event.target.value) })}
            />
          )}
        </Field>
        <TypeSettings item={item} path={path} onChange={onChange} issues={issues} disabled={disabled} />
      </div>
    </li>
  );
}

function withDescription(characteristic: Characteristic, description: string): Characteristic {
  const rest = without(characteristic, "description");
  return (description === "" ? rest : { ...rest, description }) as Characteristic;
}

function TypeSettings({ item, path, onChange, issues, disabled }: { item: CharacteristicItem; path: string; onChange: (item: CharacteristicItem) => void; issues: ReadonlyMap<string, string>; disabled: boolean }) {
  const t = useTranslations("Characteristics");
  const { value } = item;
  const update = (next: Characteristic) => onChange({ ...item, value: next });

  if (value.type === "number") {
    const bound = (field: "minimum" | "maximum", bound: number | undefined) => {
      const rest = without(value, field);
      update(bound === undefined ? rest : { ...rest, [field]: bound });
    };
    return (
      <>
        <div className={styles.checkCell}>
          <label className={styles.check}>
            <input type="checkbox" checked={value.integer} disabled={disabled} onChange={(event) => update({ ...value, integer: event.target.checked })} />
            {t("wholeOnly")}
          </label>
        </div>
        <Field label={t("minimum")} hint={t("optional")}>
          {(field) => <NumberField className={styles.input} value={value.minimum} disabled={disabled} {...field} onValueChange={(next) => bound("minimum", next)} />}
        </Field>
        <Field label={t("maximum")} hint={t("optional")} issue={issues.get(`${path}/maximum`)}>
          {(field) => (
            <NumberField
              className={styles.input}
              value={value.maximum}
              disabled={disabled}
              {...field}
              aria-invalid={!!issues.get(`${path}/maximum`) || undefined}
              onValueChange={(next) => bound("maximum", next)}
            />
          )}
        </Field>
        <Field label={t("unit")} hint={t("unitHint")}>
          {(field) => (
            <input
              className={styles.input}
              value={value.unit ?? ""}
              maxLength={20}
              disabled={disabled}
              {...field}
              onChange={(event) => {
                const rest = without(value, "unit");
                update(event.target.value === "" ? rest : { ...rest, unit: event.target.value });
              }}
            />
          )}
        </Field>
      </>
    );
  }

  if (value.type === "text") {
    const issue = issues.get(`${path}/maxLength`);
    return (
      <Field label={t("maxLength")} hint={t("maxLengthHint")} issue={issue}>
        {(field) => (
          <NumberField
            className={styles.input}
            value={value.maxLength}
            step={1}
            min={1}
            max={5000}
            inputMode="numeric"
            disabled={disabled}
            {...field}
            aria-invalid={!!issue || undefined}
            onValueChange={(next) => update({ ...value, maxLength: next ?? Number.NaN })}
          />
        )}
      </Field>
    );
  }

  if (value.type === "choice") {
    return <ChoiceOptions item={item} path={path} onChange={onChange} issues={issues} disabled={disabled} />;
  }

  return null;
}

function ChoiceOptions({ item, path, onChange, issues, disabled }: { item: CharacteristicItem; path: string; onChange: (item: CharacteristicItem) => void; issues: ReadonlyMap<string, string>; disabled: boolean }) {
  const t = useTranslations("Characteristics");
  const value = item.value as Extract<Characteristic, { type: "choice" }>;
  const savedKeys = new Set(item.saved?.type === "choice" ? item.saved.options.map((option) => option.key) : []);
  const setOptions = (options: ChoiceOption[]) => onChange({ ...item, value: { ...value, options } });
  const setOption = (index: number, option: ChoiceOption) => setOptions(value.options.map((current, position) => (position === index ? option : current)));
  const optionsIssue = issues.get(`${path}/options`);

  return (
    <div className={styles.wide}>
      <div className={styles.optionsHeader} aria-hidden>
        <span>{t("optionHeader")}</span>
        <span>{t("weightHeader")}</span>
        <span />
      </div>
      <ul className={styles.options} aria-label={t("optionsOf", { name: value.label || t("theChoice") })}>
        {value.options.map((option, index) => {
          const optionPath = `${path}/options/${index}`;
          const saved = savedKeys.has(option.key);
          const labelIssue = issues.get(`${optionPath}/label`);
          const weightIssue = issues.get(`${optionPath}/weight`);
          const optionName = option.label.trim() || t("optionN", { n: index + 1 });
          return (
            <li key={index} className={styles.option} data-retired={option.retired || undefined} data-testid="choice-option">
              <div>
                <input
                  className={styles.input}
                  aria-label={t("labelOf", { name: optionName })}
                  value={option.label}
                  maxLength={100}
                  disabled={disabled}
                  aria-invalid={!!labelIssue || undefined}
                  onChange={(event) => {
                    const label = event.target.value;
                    // A new option's key follows its label; a saved one keeps its key.
                    const others = value.options.filter((_, position) => position !== index).map((other) => other.key);
                    const key = saved ? option.key : uniqueKey(label, others, `option_${index + 1}`);
                    setOption(index, { ...option, label, key });
                  }}
                />
                {labelIssue && <p className={styles.errorText}>{labelIssue}</p>}
              </div>
              <div>
                <NumberField
                  className={styles.input}
                  aria-label={t("weightOf", { name: optionName })}
                  value={option.weight}
                  disabled={disabled}
                  aria-invalid={!!weightIssue || undefined}
                  onValueChange={(weight) => setOption(index, { ...option, weight: weight ?? Number.NaN })}
                />
                {weightIssue && <p className={styles.errorText}>{weightIssue}</p>}
              </div>
              {saved ? (
                <button type="button" className={`${ui.button} ${styles.compactButton}`} disabled={disabled} onClick={() => setOption(index, { ...option, retired: !option.retired })}>
                  {option.retired ? t("restore") : t("retire")}
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={t("removeAria", { name: optionName })}
                  title={t("remove")}
                  disabled={disabled || value.options.length === 1}
                  onClick={() => setOptions(value.options.filter((_, position) => position !== index))}
                >
                  <CloseIcon />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {optionsIssue && <p className={styles.errorText}>{optionsIssue}</p>}
      <p className={styles.hint}>{t("weightHint")}</p>
      <button type="button" className={styles.linkButton} disabled={disabled} onClick={() => setOptions([...value.options, newOption(value.options)])}>
        {t("addOption")}
      </button>
    </div>
  );
}

