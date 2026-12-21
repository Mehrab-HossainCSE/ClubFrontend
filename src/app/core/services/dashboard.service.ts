import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppModuleKey } from '../auth/auth.models';
import { AppConfig } from './app-config';

export interface DashboardInfo {
  UserId: string;
  UserName: string;
  Module: AppModuleKey;
  ServerDate: string;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  /** GET api/{Module}/Dashboard – the API only answers for a token issued for that module. */
  getDashboard(module: AppModuleKey): Observable<DashboardInfo> {
    return this.http.get<DashboardInfo>(`${AppConfig.apiUrl}${module}/Dashboard`);
  }
}
