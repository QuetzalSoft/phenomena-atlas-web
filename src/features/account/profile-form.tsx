"use client";

import type { components } from "@quetzalsoft/phenomena-atlas-contract";
import { useTranslations } from "next-intl";
import { useId, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import ui from "@/components/ui.module.css";
import { RequestFailed } from "@/lib/api/request";
import { profileFailureKey } from "./profile-failure";
import { SignInLink } from "./sign-in-link";
import styles from "./account.module.css";

type Account = components["schemas"]["Account"];
type ProfileValues = components["schemas"]["AccountProfile"];
type NameValues = components["schemas"]["MyProfile"];

const noSubscription = () => () => {};

/**
 * False on the server and while the page hydrates, true after. The fields are controlled, so
 * hydrating would replace anything typed before it with the saved details; they stay disabled
 * until then instead.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

interface CommonProps {
  account: Account;
  /** Called after a successful save, such as to close the form. */
  onSaved?: () => void;
  onCancel?: () => void;
  testId?: string;
}

/**
 * `save` writes the details and answers the account as the API saved it. It throws
 * RequestFailed when the API refuses or cannot be reached.
 */
type ProfileFormProps = CommonProps &
  (
    | {
        /**
         * Where the person changes their own email, instead of in this form: Keycloak keeps the
         * old address until the new one is confirmed. Only the names are saved here.
         */
        changeEmailHref: string;
        save: (values: NameValues) => Promise<Account>;
      }
    | {
        /** An admin editing someone else's details changes the email here. */
        changeEmailHref?: undefined;
        save: (values: ProfileValues) => Promise<Account>;
      }
  );

/**
 * First name, last name and email, saved together: either all of them change or none does. With
 * `changeEmailHref` the email is shown, not edited, and a link leads to where it changes.
 */
export function ProfileForm(props: ProfileFormProps) {
  const { account, changeEmailHref, onSaved, onCancel, testId } = props;
  const t = useTranslations("ProfileForm");
  const failures = useTranslations("AccountFailure");
  const id = useId();
  const [values, setValues] = useState(() => valuesOf(account));
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<RequestFailed | undefined>();
  const hydrated = useHydrated();

  const field = (name: keyof ProfileValues) => ({
    id: `${id}-${name}`,
    value: values[name],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setSaved(false);
      setValues((current) => ({ ...current, [name]: event.target.value }));
    },
    disabled: pending || !hydrated,
    required: true,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim(),
    };
    setValues(trimmed);
    setPending(true);
    setSaved(false);
    setFailure(undefined);
    try {
      // The identity provider may store a value differently, such as an email in lower case.
      const saved =
        props.changeEmailHref === undefined
          ? await props.save(trimmed)
          : await props.save({ firstName: trimmed.firstName, lastName: trimmed.lastName });
      setValues(valuesOf(saved));
      setSaved(true);
      onSaved?.();
    } catch (error) {
      setFailure(error instanceof RequestFailed ? error : new RequestFailed(undefined, undefined));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={styles.profileForm} onSubmit={(event) => void submit(event)} data-testid={testId}>
      <div className={styles.formField}>
        <label htmlFor={`${id}-firstName`} className={styles.filterLabel}>{t("firstName")}</label>
        <input className={styles.input} autoComplete="given-name" maxLength={100} {...field("firstName")} />
      </div>
      <div className={styles.formField}>
        <label htmlFor={`${id}-lastName`} className={styles.filterLabel}>{t("lastName")}</label>
        <input className={styles.input} autoComplete="family-name" maxLength={100} {...field("lastName")} />
      </div>
      <div className={styles.formField}>
        <label htmlFor={`${id}-email`} className={styles.filterLabel}>{t("email")}</label>
        {changeEmailHref ? (
          <>
            <div className={styles.readOnlyField}>
              <input
                id={`${id}-email`}
                className={`${styles.input} ${styles.readOnlyInput}`}
                type="email"
                value={values.email}
                readOnly
                aria-describedby={`${id}-email-hint`}
              />
              {/* A plain link, not next/link: the route answers with a redirect to Keycloak. */}
              <a className={ui.button} href={changeEmailHref}>{t("changeEmail")}</a>
            </div>
            <p id={`${id}-email-hint`} className={styles.fieldHint}>
              {t("changeEmailHint")}
            </p>
          </>
        ) : (
          <input className={styles.input} type="email" autoComplete="email" maxLength={254} {...field("email")} />
        )}
      </div>

      <div className={styles.formActions}>
        <button type="submit" className={ui.button} disabled={pending || !hydrated}>
          {pending ? t("saving") : t("save")}
        </button>
        {onCancel && (
          <button type="button" className={ui.button} onClick={onCancel} disabled={pending}>
            {t("cancel")}
          </button>
        )}
      </div>

      {saved && (
        <p className={styles.successText} role="status">{t("saved")}</p>
      )}
      {failure && (
        <p className={styles.formError} role="alert">
          {failures(profileFailureKey(failure))}
          {failure.status === 401 && <> <SignInLink label={t("signInAgain")} /></>}
        </p>
      )}
    </form>
  );
}

function valuesOf(account: Account): ProfileValues {
  return { firstName: account.firstName ?? "", lastName: account.lastName ?? "", email: account.email ?? "" };
}
