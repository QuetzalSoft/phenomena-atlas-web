"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useMutation } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ui from "@/components/ui.module.css";
import { call } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import { failureKey } from "./phenomenon-copy";
import { StatusBadge } from "./status-badge";
import styles from "./phenomenon.module.css";

type Phenomenon = components["schemas"]["Phenomenon"];
type Category = components["schemas"]["Category"];

/** Every phenomenon, by name, and a way to start a new one. */
export function PhenomenaList({ phenomena, categories }: { phenomena: Phenomenon[]; categories: Category[] | undefined }) {
  const t = useTranslations("Phenomena");
  const failures = useTranslations("PhenomenonFailure");
  const format = useFormatter();
  const categoryNames = new Map(categories?.map((category) => [category.id, category.name]));
  const api = useSessionApi();
  const router = useRouter();
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: () =>
      call(() =>
        api.POST("/phenomena", {
          body: { name: name.trim(), description: "", characteristics: [], weightingFunction: { kind: "blank" } },
        }),
      ),
    onSuccess: (created) => router.push(`/admin/phenomena/${created.id}`),
  });

  return (
    <div className={styles.sections}>
      <section className={styles.card} aria-labelledby="new-phenomenon-title">
        <h2 id="new-phenomenon-title" className={styles.cardTitle}>{t("newTitle")}</h2>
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
              maxLength={200}
              placeholder={t("namePlaceholder")}
              disabled={create.isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button type="submit" className={`${ui.button} ${styles.primary}`} disabled={create.isPending || name.trim() === ""}>
            {create.isPending ? t("creating") : t("createDraft")}
          </button>
        </form>
        <p className={styles.hint}>{t("hint")}</p>
        {create.isError && (
          <p className={styles.errorText} role="alert">
            {failures(failureKey(create.error, "createFailed"))}
          </p>
        )}
      </section>

      <section aria-label={t("tableLabel")} className={styles.tableCard}>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="phenomena-table">
            <thead>
              <tr>
                <th scope="col">{t("colPhenomenon")}</th>
                <th scope="col">{t("colCategory")}</th>
                <th scope="col" className={styles.shrink}>{t("colStatus")}</th>
                <th scope="col" className={styles.numeric}>{t("colCharacteristics")}</th>
                <th scope="col" className={styles.numeric}>{t("colUpdated")}</th>
              </tr>
            </thead>
            <tbody>
              {phenomena.length === 0 ? (
                <tr>
                  <td colSpan={5} className={styles.emptyState}>{t("empty")}</td>
                </tr>
              ) : (
                phenomena.map((phenomenon) => (
                  <tr key={phenomenon.id} data-testid="phenomenon-row">
                    <td>
                      <Link href={`/admin/phenomena/${phenomenon.id}`}>{phenomenon.name}</Link>
                    </td>
                    <td data-testid="phenomenon-category">
                      <CategoryName id={phenomenon.categoryId} names={categories && categoryNames} />
                    </td>
                    <td className={styles.shrink}>
                      <StatusBadge status={phenomenon.status} />
                    </td>
                    <td className={styles.numeric}>{phenomenon.characteristics.filter((characteristic) => !characteristic.retired).length}</td>
                    <td className={styles.numeric}>
                      <time dateTime={phenomenon.updatedAt}>{format.dateTime(new Date(phenomenon.updatedAt), { dateStyle: "medium", timeZone: "UTC" })}</time>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** A phenomenon's category by name, or why there is none to show. */
function CategoryName({ id, names }: { id: number | undefined; names: Map<number, string> | undefined }) {
  const t = useTranslations("Phenomena");
  if (id === undefined) {
    return <span className={styles.muted}>{t("none")}</span>;
  }
  const name = names?.get(id);
  return name === undefined ? <span className={styles.muted}>{t("unavailable")}</span> : <>{name}</>;
}
