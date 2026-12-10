/**
 * A same-site path to return to after signing in. Anything else falls back to the home page,
 * so a crafted sign-in link cannot send a person to another site. Control characters are
 * refused too: browsers drop tabs and line breaks from URLs, so "/\t/host" would read "//host".
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return /[\u0000-\u001f\u007f]/.test(value) ? "/" : value;
}
