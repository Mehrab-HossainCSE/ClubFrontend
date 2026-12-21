import { HttpErrorResponse } from '@angular/common/http';
import { ApiResult } from '../auth/auth.models';

/**
 * The message to show for a failed API call: the API's own message (the desktop's wording)
 * when it sent one, otherwise a general one. Same rules as the login page.
 * `forbidden` is shown for a 403 that came without a message; it names the module the page belongs to.
 */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Try again.',
  forbidden = 'Your account does not have access to Front Office.'
): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return "Can't reach the server. Check your connection and try again.";
    }
    const body = error.error as ApiResult | null;
    const message = body?.Messages?.find((m) => !!m?.trim());
    if (message) {
      return message;
    }
    if (error.status === 403) {
      return forbidden;
    }
  }
  return fallback;
}
