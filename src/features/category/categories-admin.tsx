"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import ui from "@/components/ui.module.css";
import styles from "@/features/phenomenon/phenomenon.module.css";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { categoryFailureCopy } from "./category-copy";

type Category = components["schemas"]["Category"];

const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);

/** Every category, by name: create, rename, describe and delete them. */
export function CategoriesAdmin({ initial }: { initial: Category[] }) {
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
        <h2 id="new-category-title" className={styles.cardTitle}>New category</h2>
        <form
          className={styles.createForm}
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <label className={styles.field}>
            Name
            <input
              className={styles.input}
              value={name}
              maxLength={100}
              placeholder="Such as Violence"
              disabled={create.isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            Description
            <input
              className={styles.input}
              value={description}
              maxLength={500}
              placeholder="Optional"
              disabled={create.isPending}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <button type="submit" className={`${ui.button} ${styles.primary}`} disabled={create.isPending || name.trim() === ""}>
            {create.isPending ? "Creating..." : "Create category"}
          </button>
        </form>
        <p className={styles.hint}>
          A map can show the phenomena of one category together, one layer each. Every published phenomenon belongs to one category. Anyone can see the names.
        </p>
        {create.isError && (
          <p className={styles.errorText} role="alert">
            {categoryFailureCopy(create.error, "The category could not be created. Try again.")}
          </p>
        )}
      </section>

      <section aria-label="Categories" className={styles.tableCard}>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="categories-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Description</th>
                <th scope="col" className={styles.shrink}>
                  <span className={styles.visuallyHidden}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={3} className={styles.emptyState}>No categories yet. Create the first one above.</td>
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
    ? categoryFailureCopy(save.error, "The category could not be saved. Try again.")
    : remove.isError
      ? categoryFailureCopy(remove.error, "The category could not be deleted. Try again.")
      : undefined;

  if (editing) {
    return (
      <tr data-testid="category-row" data-editing>
        <td>
          <input
            className={styles.input}
            aria-label="Name"
            value={name}
            maxLength={100}
            disabled={save.isPending}
            onChange={(event) => setName(event.target.value)}
          />
        </td>
        <td>
          <input
            className={styles.input}
            aria-label="Description"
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
              Cancel
            </button>
            <button type="button" className={`${ui.button} ${styles.primary}`} disabled={save.isPending || name.trim() === ""} onClick={() => save.mutate()}>
              {save.isPending ? "Saving..." : "Save"}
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
        {category.description || <span className={styles.muted}>No description</span>}
        {failure && (
          <p className={styles.errorText} role="alert">
            {failure}
          </p>
        )}
      </td>
      <td className={styles.shrink}>
        {confirmingDelete ? (
          <div className={styles.confirm} role="group" aria-label={`Delete ${category.name}`}>
            <span>Delete it?</span>
            <button type="button" className={`${ui.button} ${styles.danger}`} onClick={() => remove.mutate()} disabled={remove.isPending}>
              {remove.isPending ? "Deleting..." : "Delete"}
            </button>
            <button type="button" className={ui.button} onClick={() => setConfirmingDelete(false)} disabled={remove.isPending}>
              Cancel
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
              Edit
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
              Delete
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
