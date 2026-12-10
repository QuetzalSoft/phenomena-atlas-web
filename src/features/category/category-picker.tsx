"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { SearchSelect } from "@/components/search-select";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import styles from "@/features/phenomenon/phenomenon.module.css";
import { categoryFailureKey, takenCategoryId } from "./category-copy";

type Category = components["schemas"]["Category"];

interface CategoryPickerProps {
  id?: string;
  categories: readonly Category[];
  value: number | undefined;
  onChange: (categoryId: number) => void;
  /** The list as the API has it now, after a category was created or found to exist. */
  onCategories: (categories: Category[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  "aria-describedby"?: string;
  /** Where to say that a category could not be created. */
  errorId: string;
}

/**
 * Picks the category of a phenomenon, searching the existing ones first. When nothing has
 * the name typed, it offers to create that category. If the API answers that the name is
 * taken after all, ignoring case, accents and spaces, the category that has it is chosen.
 */
export function CategoryPicker({ id, categories, value, onChange, onCategories, disabled, invalid, errorId, ...aria }: CategoryPickerProps) {
  const t = useTranslations("CategoryPicker");
  const failures = useTranslations("CategoryFailure");
  const api = useSessionApi();
  const options = useMemo(() => categories.map((category) => ({ value: category.id, label: category.name })), [categories]);

  const reload = async () => onCategories((await call(() => api.GET("/categories"))).items);

  const create = useMutation({
    mutationFn: (name: string) => call(() => api.POST("/categories", { body: { name, description: "" } })),
    onSuccess: async (created) => {
      onCategories([...categories, created].sort((a, b) => a.name.localeCompare(b.name)));
      onChange(created.id);
      create.reset();
    },
    onError: async (error) => {
      const existing = takenCategoryId(error);
      if (existing === undefined) {
        return;
      }
      // Someone else may have created it since this page loaded.
      await reload().catch(() => undefined);
      onChange(existing);
      create.reset();
    },
  });

  return (
    <>
      <SearchSelect
        id={id}
        options={options}
        value={value}
        onChange={onChange}
        onCreate={(name) => create.mutate(name)}
        placeholder={create.isPending ? t("creating") : t("placeholder")}
        searchLabel={t("searchLabel")}
        disabled={disabled || create.isPending}
        invalid={invalid || create.isError}
        aria-describedby={[aria["aria-describedby"], create.isError ? errorId : undefined].filter(Boolean).join(" ") || undefined}
        testId="category-picker"
      />
      {create.isError && takenCategoryId(create.error) === undefined && (
        <span id={errorId} className={styles.errorText} role="alert">
          {failures(categoryFailureKey(create.error, "createFailed"))}
        </span>
      )}
    </>
  );
}
