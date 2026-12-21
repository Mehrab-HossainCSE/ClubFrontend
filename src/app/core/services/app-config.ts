// Values come from web.settings.js, which is loaded before the app starts
// (public/ for development, settings/production/ for the production build).
const env = (window as any).__env ?? {};

export const AppConfig = {
  // Always ends in one slash, however the address was typed.
  apiUrl: ((env.apiUrl as string) ?? '/api/').replace(/\/*$/, '/'),
  clubName: (env.clubName as string) ?? 'Club',
  /** Default Front Office counter ID; a device may override it (see CounterSettingsService). */
  counterId: (env.counterId as string) ?? '',
  systemName: 'Club Management System',
};
