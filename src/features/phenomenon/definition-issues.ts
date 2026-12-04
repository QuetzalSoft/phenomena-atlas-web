import type { DefinitionT } from "@/i18n/definition-translator";
import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { keyPattern } from "./characteristic-draft";
import { indexColorStopsIssue } from "./index-color-stops";
import { halfLifeIssue, restValueIssue } from "./index-smoothing";
import { formalComplaintIssues } from "./formal-complaint";
import { notificationIssues } from "./notification-settings";
import { refreshIntervalIssue } from "./refresh-interval";
import { aggregateInfo, maxDepth, maxNodes, rootPath, size, type WeightingExpression } from "./weighting-tree";

/** What a change sends, but the revision it is based on. */
type Definition = Omit<components["schemas"]["PhenomenonChange"], "baseRevision">;
type Status = components["schemas"]["PhenomenonStatus"];

/** Something to fix before saving, at a path the API would use for the same problem. */
export interface Issue {
  path: string;
  message: string;
  /** It comes from an edit elsewhere, such as the window from the refresh interval, so it shows straight away. */
  follows?: boolean;
}

/**
 * The problems the API would refuse, found before asking it, so the admin sees them where
 * they are. A convenience only: the API checks everything again.
 */
export function findIssues(definition: Definition, status: Status, t: DefinitionT): Issue[] {
  const issues: Issue[] = [];
  if (definition.name.trim() === "") {
    issues.push({ path: "/name", message: t("giveName") });
  }
  if (definition.categoryId == null && status !== "draft") {
    issues.push({ path: "/categoryId", message: t("chooseCategory") });
  }
  if (definition.refreshIntervalMinutes !== undefined) {
    const message = refreshIntervalIssue(definition.refreshIntervalMinutes, t);
    if (message) {
      issues.push({ path: "/refreshIntervalMinutes", message });
    }
  }
  if (definition.indexColorStops !== undefined) {
    const message = indexColorStopsIssue(definition.indexColorStops, status, t);
    if (message) {
      issues.push({ path: "/indexColorStops", message });
    }
  }
  if (definition.indexSmoothing) {
    const halfLife = halfLifeIssue(definition.indexSmoothing.halfLifeMinutes, t);
    if (halfLife) {
      issues.push({ path: "/indexSmoothing/halfLifeMinutes", message: halfLife });
    }
    const rest = restValueIssue(definition.indexSmoothing.restValue, t);
    if (rest) {
      issues.push({ path: "/indexSmoothing/restValue", message: rest });
    }
  }
  if (definition.notifications) {
    issues.push(...notificationIssues(definition.notifications, definition.refreshIntervalMinutes, definition.indexColorStops, t));
  }
  if (definition.formalComplaint) {
    issues.push(...formalComplaintIssues(definition.formalComplaint, t));
  }

  const keys = new Set<string>();
  for (const [index, characteristic] of definition.characteristics.entries()) {
    const path = `/characteristics/${index}`;
    if (characteristic.label.trim() === "") {
      issues.push({ path: `${path}/label`, message: t("giveCharacteristicLabel") });
    }
    if (!keyPattern.test(characteristic.key)) {
      issues.push({ path: `${path}/key`, message: t("keyFormat") });
    } else if (keys.has(characteristic.key)) {
      issues.push({ path: `${path}/key`, message: t("keyTaken") });
    }
    keys.add(characteristic.key);

    if (characteristic.type === "number" && characteristic.minimum !== undefined && characteristic.maximum !== undefined && characteristic.minimum > characteristic.maximum) {
      issues.push({ path: `${path}/maximum`, message: t("maxBelowMin") });
    }
    if (characteristic.type === "text" && !(Number.isInteger(characteristic.maxLength) && characteristic.maxLength >= 1 && characteristic.maxLength <= 5000)) {
      issues.push({ path: `${path}/maxLength`, message: t("textLength") });
    }
    if (characteristic.type === "choice") {
      const optionKeys = new Set<string>();
      for (const [optionIndex, option] of characteristic.options.entries()) {
        const optionPath = `${path}/options/${optionIndex}`;
        if (option.label.trim() === "") {
          issues.push({ path: `${optionPath}/label`, message: t("giveOptionLabel") });
        }
        if (!Number.isFinite(option.weight)) {
          issues.push({ path: `${optionPath}/weight`, message: t("giveOptionWeight") });
        }
        if (optionKeys.has(option.key)) {
          issues.push({ path: `${optionPath}/label`, message: t("optionLabelTaken") });
        }
        optionKeys.add(option.key);
      }
      if (characteristic.options.every((option) => option.retired)) {
        issues.push({ path: `${path}/options`, message: t("keepOption") });
      }
    }
  }

  issues.push(...functionIssues(definition, status, t));
  return issues;
}

function functionIssues(definition: Definition, status: Status, t: DefinitionT): Issue[] {
  const { nodes, depth } = size(definition.weightingFunction);
  if (nodes > maxNodes || depth > maxDepth) {
    return [{ path: rootPath, message: t("tooLarge", { nodes: maxNodes, depth: maxDepth }) }];
  }
  const byKey = new Map(definition.characteristics.map((characteristic) => [characteristic.key, characteristic]));
  const issues: Issue[] = [];
  const visit = (node: WeightingExpression, path: string) => {
    if (node.kind === "blank" && status !== "draft") {
      issues.push({ path, message: t("fillIn") });
    }
    if (node.kind === "number" && !Number.isFinite(node.value)) {
      issues.push({ path, message: t("enterNumber") });
    }
    if (node.kind === "operation") {
      visit(node.left, `${path}/left`);
      visit(node.right, `${path}/right`);
    }
    if (node.kind === "aggregate" && aggregateInfo[node.function].needsCharacteristic) {
      const characteristic = node.characteristicKey === undefined ? undefined : byKey.get(node.characteristicKey);
      if (!characteristic) {
        issues.push({ path, message: t("chooseCharacteristic") });
      } else if (characteristic.retired) {
        issues.push({ path, message: t("characteristicRetired", { label: characteristic.label || characteristic.key }) });
      } else if (characteristic.type === "text" || characteristic.type === "date") {
        issues.push({ path, message: t("notAggregable", { label: characteristic.label || characteristic.key }) });
      }
    }
  };
  visit(definition.weightingFunction, rootPath);
  return issues;
}
