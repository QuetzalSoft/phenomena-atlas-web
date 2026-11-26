import { RequestFailed } from "@/lib/api/request";

/** What to tell the admin when the API refuses a category change, by error code. */
export function categoryFailureCopy(error: unknown, fallback: string): string {
  if (!(error instanceof RequestFailed)) {
    return fallback;
  }
  if (error.status === undefined) {
    return "The API did not answer. Check your connection and try again.";
  }
  switch (error.code) {
    case "category_name_taken":
      return "Another category already has that name. Names are compared ignoring case, accents and extra spaces.";
    case "category_not_found":
      return "This category no longer exists. Reload the page.";
    case "category_in_use":
      return "A phenomenon belongs to this category. Move every phenomenon to another category before deleting it.";
    case "invalid_request":
      return "Give the category a name of at most 100 characters, and a description of at most 500.";
    case "unauthorized":
      return "Your session has expired.";
    case "forbidden":
      return "You no longer have the admin role. Reload the page.";
    default:
      return fallback;
  }
}

/** The category that already has a name, when the API refused a new one for it. */
export function takenCategoryId(error: unknown): number | undefined {
  if (error instanceof RequestFailed && error.code === "category_name_taken") {
    const id = error.details?.categoryId;
    return typeof id === "number" ? id : undefined;
  }
  return undefined;
}
