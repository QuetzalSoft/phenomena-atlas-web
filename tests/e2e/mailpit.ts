import { expect } from "@playwright/test";

/** The Mailpit that playwright.config.ts starts, which catches the mail Keycloak sends. */
const mailpitUrl = "http://localhost:8125";

interface Message {
  Subject: string;
  Text: string;
}

/**
 * Waits for the newest mail to the address with that subject, and returns the first link in it
 * that points at Keycloak's login actions, such as a verification or a password reset link.
 */
export async function linkInMailTo(address: string, subject: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${address}" subject:"${subject}"`);
        const search = (await (await fetch(`${mailpitUrl}/api/v1/search?query=${query}`)).json()) as { messages: { ID: string }[] };
        const newest = search.messages[0];
        if (!newest) {
          return undefined;
        }
        const message = (await (await fetch(`${mailpitUrl}/api/v1/message/${newest.ID}`)).json()) as Message;
        link = message.Text.match(/https?:\/\/\S+\/login-actions\/action-token\S+/)?.[0];
        return link;
      },
      { message: `a "${subject}" mail to ${address}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return link as string;
}
