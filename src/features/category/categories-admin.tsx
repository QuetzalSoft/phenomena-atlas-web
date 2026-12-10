"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import ui from "@/components/ui.module.css";
import styles from "@/features/phenomenon/phenomenon.module.css";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { categoryFailureKey } from "./category-copy";

type Category = components["schemas"]["Category"];

const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);

/** Every category, by name: create, rename, describe and delete them. */
export function CategoriesAdmin({ initial }: { initial: Category[] }) {
  const t = useTranslations("Categories");
  const failures = useTranslations("CategoryFailure");
  const api = useSessionApi();
  const [categories, setCategories] = useState(initial);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const create = useMutation({
    mutationFn: () => call(() => api.POST("/categories", { body: { name: name.trim(), description: description.trim() } })),
    onSuccess: (created) => {
      setCategories((current) => [...current, created].sort(byName));
      setName("");
      setDescription("");
    },
  });

  const replace = (updated: Category) => setCategories((current) => current.map((category) => (category.id === updated.id ? updated : category)).sort(byName));
  const remove = (id: number) => setCategories((current) => current.filter((category) => category.id !== id));

  return (
    <div className={styles.sections}>
      <section className={styles.card} aria-labelledby="new-category-title">
        <h2 id="new-category-title" className={styles.cardTitle}>{t("newTitle")}</h2>
        <form
          className={styles.createForm}
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <label className={styles.field}>
            {t("name")}
            <input
              className={styles.input}
              value={name}
              maxLength={100}
              placeholder={t("namePlaceholder")}
              disabled={create.isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            {t("description")}
            <input
              className={styles.input}
              value={description}
              maxLength={500}
              placeholder={t("descriptionPlaceholder")}
              disabled={create.isPending}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <button type="submit" className={`${ui.button} ${styles.primary}`} disabled={create.isPending || name.trim() === ""}>
            {create.isPending ? t("creating") : t("create")}
          </button>
        </form>
        <p className={styles.hint}>
          {t("hint")}
        </p>
        {create.isError && (
          <p className={styles.errorText} role="alert">
            {failures(categoryFailureKey(create.error, "createFailed"))}
          </p>
        )}
      </section>

      <section aria-label={t("tableLabel")} className={styles.tableCard}>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="categories-table">
            <thead>
              <tr>
                <th scope="col">{t("colCategory")}</th>
                <th scope="col">{t("colDescription")}</th>
                <th scope="col" className={styles.shrink}>
                  <span className={styles.visuallyHidden}>{t("colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={3} className={styles.emptyState}>{t("empty")}</td>
                </tr>
              ) : (
                categories.map((category) => <CategoryRow key={category.id} category={category} onSaved={replace} onDeleted={remove} />)
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function CategoryRow({ category, onSaved, onDeleted }: { category: Category; onSaved: (category: Category) => void; onDeleted: (id: number) => void }) {
  const t = useTranslations("Categories");
  const failures = useTranslations("CategoryFailure");
  const api = useSessionApi();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description);

  const save = useMutation({
    mutationFn: () =>
      call(() =>
        api.PUT("/categories/{categoryId}", {
          params: { path: { categoryId: category.id } },
          body: { name: name.trim(), description: description.trim() },
        }),
      ),
    onSuccess: (updated) => {
      onSaved(updated);
      setEditing(false);
    },
  });

  const remove = useMutation({
    mutationFn: () => call(() => api.DELETE("/categories/{categoryId}", { params: { path: { categoryId: category.id } } })),
    onSuccess: () => onDeleted(category.id),
    onSettled: () => setConfirmingDelete(false),
  });

  const failure = save.isError
    ? failures(categoryFailureKey(save.error, "saveFailed"))
    : remove.isError
      ? failures(categoryFailureKey(remove.error, "deleteFailed"))
      : undefined;

  if (editing) {
    return (
      <tr data-testid="category-row" data-editing>
        <td>
          <input
            className={styles.input}
            aria-label={t("name")}
            value={name}
            maxLength={100}
            disabled={save.isPending}
            onChange={(event) => setName(event.target.value)}
          />
        </td>
        <td>
          <input
            className={styles.input}
            aria-label={t("description")}
            value={description}
            maxLength={500}
            disabled={save.isPending}
            onChange={(event) => setDescription(event.target.value)}
          />
          {failure && (
            <p className={styles.errorText} role="alert">
              {failure}
            </p>
          )}
        </td>
        <td className={styles.shrink}>
          <div className={styles.actions}>
            <button
              type="button"
              className={ui.button}
              disabled={save.isPending}
              onClick={() => {
                setName(category.name);
                setDescription(category.description);
                save.reset();
                setEditing(false);
              }}
            >
              {t("cancel")}
            </button>
            <button type="button" className={`${ui.button} ${styles.primary}`} disabled={save.isPending || name.trim() === ""} onClick={() => save.mutate()}>
              {save.isPending ? t("saving") : t("save")}
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr data-testid="category-row">
      <td>{category.name}</td>
      <td>
        {category.description || <span className={styles.muted}>{t("noDescription")}</span>}
        {failure && (
          <p className={styles.errorText} role="alert">
            {failure}
          </p>
        )}
      </td>
      <td className={styles.shrink}>
        {confirmingDelete ? (
          <div className={styles.confirm} role="group" aria-label={t("deleteGroup", { name: category.name })}>
            <span>{t("confirmDelete")}</span>
            <button type="button" className={`${ui.button} ${styles.danger}`} onClick={() => remove.mutate()} disabled={remove.isPending}>
              {remove.isPending ? t("deleting") : t("delete")}
            </button>
            <button type="button" className={ui.button} onClick={() => setConfirmingDelete(false)} disabled={remove.isPending}>
              {t("cancel")}
            </button>
          </div>
        ) : (
          <div className={styles.actions}>
            <button
              type="button"
              className={ui.button}
              onClick={() => {
                remove.reset();
                setEditing(true);
              }}
            >
              {t("edit")}
            </button>
            <button
              type="button"
              className={`${ui.button} ${styles.danger}`}
              onClick={() => {
                save.reset();
                remove.reset();
                setConfirmingDelete(true);
              }}
            >
              {t("delete")}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
