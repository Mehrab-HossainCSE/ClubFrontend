export type AppModuleKey = 'FrontOffice' | 'BackOffice' | 'CustomerDisplay';

export interface AppModuleOption {
  key: AppModuleKey;
  name: string;
  homeUrl: string;
  basePath: string;
}

// Same keys as ClubManagement.Models.Common.AppModules on the API.
export const APP_MODULES: AppModuleOption[] = [
  { key: 'FrontOffice', name: 'Front Office', basePath: '/front-office', homeUrl: '/front-office/dashboard' },
  { key: 'BackOffice', name: 'Back Office', basePath: '/back-office', homeUrl: '/back-office/dashboard' },
  { key: 'CustomerDisplay', name: 'Customer Display', basePath: '/customer-display', homeUrl: '/customer-display' },
];

export function getAppModule(key: AppModuleKey): AppModuleOption {
  return APP_MODULES.find((m) => m.key === key) ?? APP_MODULES[0];
}

export interface LoginRequest {
  UserName: string;
  Password: string;
  Module: AppModuleKey;
}

export interface LoginResponse {
  UserId: string;
  UserName: string;
  Module: AppModuleKey;
  AccessToken: string;
  ExpiresAt: string;
  /** Development super user (API in Development only): may open every module. */
  IsSuperUser?: boolean;
}

/** Error body returned by the API (Result). */
export interface ApiResult {
  Succeeded: boolean;
  HasError: boolean;
  Messages: string[];
}
