"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useQueryStates } from "nuqs";
import { useCallback, useState, type ReactNode } from "react";
import ui from "@/components/ui.module.css";
import type { ApiClient } from "@/lib/api";
import { call, RequestFailed } from "@/lib/api/request";
import { useSessionApi } from "@/lib/api/use-session-api";
import {
  accountFilterParsers,
  hasFilters,
  isInvertedRange,
  noAccountFilters,
  toListParams,
  type AccountFilters,
} from "./account-filters";
import { AccountsFilters } from "./accounts-filters";
import { accountsPageSize, accountsQueryKey } from "./accounts-query";
import { displayName } from "./display-name";
import { type AccountFailureKey } from "./profile-failure";
import { ProfileForm } from "./profile-form";
import { roles, type Role } from "./role";
import { SignInLink } from "./sign-in-link";
import styles from "./account.module.css";

type Account = components["schemas"]["Account"];
type AccountPage = components["schemas"]["AccountPage"];
type QueryKey = ReturnType<typeof accountsQueryKey>;

interface AccountsTableProps {
  me: Account;
  /** The filters the server rendered with, and the first page it loaded for them. */
  initialFilters: AccountFilters;
  firstPage: AccountPage | undefined;
}

/**
 * Every account with its role, oldest first, narrowed by the filters in the URL. Admins
 * change other accounts' roles here.
 */
export function AccountsTable({ me, initialFilters, firstPage }: AccountsTableProps) {
  const t = useTranslations("AccountsTable");
  const failures = useTranslations("AccountFailure");
  const filtersText = useTranslations("AccountFilters");
  const api = useSessionApi();
  // Shallow: changing a filter fetches from the browser instead of re-rendering the page.
  const [filters, setFilters] = useQueryStates(accountFilterParsers, { history: "replace" });
  const changeFilters = useCallback((patch: Partial<AccountFilters>) => void setFilters(patch), [setFilters]);
  const clearFilters = () => changeFilters(noAccountFilters);

  const params = toListParams(filters);
  const queryKey = accountsQueryKey(params);
  const inverted = isInvertedRange(filters);
  const filtered = hasFilters(filters);
  const renderedByServer =
    firstPage !== undefined && JSON.stringify(queryKey) === JSON.stringify(accountsQueryKey(toListParams(initialFilters)));

  const accounts = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      call(() => api.GET("/accounts", { params: { query: { ...params, limit: accountsPageSize, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor,
    ...(renderedByServer && { initialData: { pages: [firstPage], pageParams: [undefined] } }),
    // Keep showing the previous results while the next filters load, instead of an empty table.
    placeholderData: keepPreviousData,
    enabled: !inverted,
    // The server just loaded the first page. Do not load it again straight away.
    staleTime: 30_000,
  });

  const rows = inverted ? [] : (accounts.data?.pages.flatMap((page) => page.items) ?? []);
  const refreshing = accounts.isFetching && accounts.isPlaceholderData;

  let emptyState: ReactNode;
  if (inverted) {
    emptyState = t("fixRange");
  } else if (accounts.isPending) {
    emptyState = t("loading");
  } else if (accounts.isError && !accounts.isFetchNextPageError) {
    emptyState = failures(failureKey(accounts.error, "loadFailed"));
  } else if (rows.length === 0) {
    emptyState = filtered ? (
      <>
        {t("noMatch")}{" "}
        <button type="button" className={styles.linkButton} onClick={clearFilters}>{filtersText("clear")}</button>
      </>
    ) : (
      t("none")
    );
  }

  return (
    <section aria-label={t("ariaLabel")}>
      <AccountsFilters filters={filters} onChange={changeFilters} />

      {accounts.data && !inverted && (
        <p className={styles.resultCount} data-testid="accounts-count" aria-live="polite">
          {t(countKey(filtered, accounts.hasNextPage), { count: rows.length })}
        </p>
      )}

      <div className={styles.tableCard} data-refreshing={refreshing || undefined} aria-busy={refreshing || undefined}>
        <div className={styles.tableScroll}>
          <table className={styles.table} data-testid="accounts-table">
            <thead>
              <tr>
                <th scope="col">{t("colAccount")}</th>
                <th scope="col">{t("colRole")}</th>
                <th scope="col" className={styles.createdColumn}>{t("colCreated")}</th>
              </tr>
            </thead>
            <tbody>
              {emptyState ? (
                <tr>
                  <td colSpan={3} className={styles.emptyState} data-testid="accounts-empty">
                    {emptyState}
                  </td>
                </tr>
              ) : (
                rows.map((account) => (
                  <AccountRow key={account.id} account={account} isMe={account.id === me.id} api={api} queryKey={queryKey} />
                ))
              )}
            </tbody>
          </table>
        </div>

        {!emptyState && (accounts.hasNextPage || accounts.isFetchNextPageError) && (
          <footer className={styles.tableFooter}>
            {accounts.isFetchNextPageError && (
              <p className={styles.errorText} role="alert">
                {failures(failureKey(accounts.error, "nextLoadFailed"))}
              </p>
            )}
            <button
              type="button"
              className={ui.button}
              onClick={() => void accounts.fetchNextPage()}
              disabled={accounts.isFetchingNextPage}
            >
              {accounts.isFetchingNextPage ? t("loadingMore") : t("loadMore")}
            </button>
          </footer>
        )}
      </div>
    </section>
  );
}

function AccountRow({ account, isMe, api, queryKey }: { account: Account; isMe: boolean; api: ApiClient; queryKey: QueryKey }) {
  const t = useTranslations("AccountsTable");
  const roleNames = useTranslations("Roles");
  const failures = useTranslations("AccountFailure");
  const profile = useTranslations("ProfileForm");
  const format = useFormatter();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<RequestFailed | undefined>();
  const [editing, setEditing] = useState(false);
  const change = useMutation({
    mutationFn: (role: Role) =>
      call(() => api.PUT("/accounts/{accountId}/role", { params: { path: { accountId: account.id } }, body: { role } })),
    onMutate: () => setFailure(undefined),
    // Updated in place, even when the new role no longer matches the role filter: a row that
    // vanished from under the pointer would look like a failure. It leaves on the next load.
    onSuccess: (updated) => replaceAccount(queryClient, queryKey, updated),
    onError: (error) => setFailure(error instanceof RequestFailed ? error : new RequestFailed(undefined, undefined)),
  });

  const name = displayName(account);
  const detail = [account.username, account.email].filter((value) => value && value !== name);
  const selectId = `role-${account.id}`;
  const pendingRole = change.isPending ? change.variables : undefined;

  return (
    <tr data-testid="account-row" data-account-id={account.id}>
      <td>
        <div className={styles.accountName}>
          {name ?? <span className={styles.muted}>{t("neverSignedIn")}</span>}
          {isMe && <span className={styles.youTag}>{t("you")}</span>}
        </div>
        {detail.length > 0 && <div className={styles.accountDetail}>{detail.join(" · ")}</div>}
        {isMe ? (
          <Link href="/account" className={styles.rowAction}>{t("editYourDetails")}</Link>
        ) : editing ? (
          <ProfileForm
            testId="account-edit-form"
            account={account}
            save={async (values) => {
              const updated = await call(() =>
                api.PUT("/accounts/{accountId}/profile", { params: { path: { accountId: account.id } }, body: values }),
              );
              replaceAccount(queryClient, queryKey, updated);
              return updated;
            }}
            onSaved={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <button type="button" className={`${styles.linkButton} ${styles.rowAction}`} onClick={() => setEditing(true)}>
            {t("editDetails")}
          </button>
        )}
      </td>
      <td>
        <label htmlFor={selectId} className={styles.visuallyHidden}>
          {t("roleOf", { name: name ?? t("thisAccount") })}
        </label>
        <select
          id={selectId}
          className={styles.roleSelect}
          data-role={pendingRole ?? account.role}
          value={pendingRole ?? account.role}
          disabled={isMe || change.isPending}
          aria-describedby={isMe || failure ? `${selectId}-note` : undefined}
          onChange={(event) => change.mutate(event.target.value as Role)}
        >
          {roles.map((role) => (
            <option key={role} value={role}>{roleNames(`${role}.label`)}</option>
          ))}
        </select>
        {isMe && (
          <p id={`${selectId}-note`} className={styles.rowNote}>
            {t("anotherAdmin")}
          </p>
        )}
        {!isMe && failure && (
          <p id={`${selectId}-note`} className={styles.errorText} role="alert">
            {failures(failureKey(failure, "roleChangeFailed"))}
            {failure.status === 401 && <> <SignInLink label={profile("signInAgain")} /></>}
          </p>
        )}
      </td>
      <td className={styles.createdColumn}>
        <time dateTime={account.createdAt}>{format.dateTime(new Date(account.createdAt), { dateStyle: "medium", timeZone: "UTC" })}</time>
      </td>
    </tr>
  );
}

/** Puts an updated account in the cached list, wherever it is, so its row changes in place. */
function replaceAccount(queryClient: ReturnType<typeof useQueryClient>, queryKey: QueryKey, updated: Account) {
  queryClient.setQueryData<InfiniteData<AccountPage, string | undefined>>(queryKey, (data) =>
    data && {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (item.id === updated.id ? updated : item)),
      })),
    },
  );
}

function countKey(filtered: boolean, loadedOnly: boolean) {
  if (filtered) {
    return loadedOnly ? "countMatchingLoaded" : "countMatching";
  }
  return loadedOnly ? "countPlainLoaded" : "countPlain";
}

/** Which message explains a failed request, or `fallback` when nothing more specific is known. */
function failureKey(error: unknown, fallback: AccountFailureKey): AccountFailureKey {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "unreachable";
  }
  switch (error.code) {
    case "own_role_change_forbidden":
      return "ownRoleChange";
    case "account_not_found":
      return "notFound";
    case "unauthorized":
      return "sessionExpired";
    case "invalid_date_range":
      return "invalidDateRange";
    case "forbidden":
      return "adminRoleLost";
    default:
      return fallback;
  }
}
