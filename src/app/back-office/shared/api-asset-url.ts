import { AppConfig } from '../../core/services/app-config';

/**
 * Full URL of a file served by the API server (e.g. /uploads/company/logo.png, as CompanyInfo.ImageUrl holds it).
 * The path is relative to the API's host (web.settings.js apiUrl), not to the Angular site.
 */
export function apiAssetUrl(path: string | null | undefined): string {
  if (!path) {
    return '';
  }
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  try {
    return new URL(path, new URL(AppConfig.apiUrl, window.location.href)).href;
  } catch {
    return '';
  }
}
