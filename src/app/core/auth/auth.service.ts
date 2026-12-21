import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { AppConfig } from '../services/app-config';
import { AppModuleKey, LoginRequest, LoginResponse, getAppModule } from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly userStorageKey = 'currentClubUser';
  private readonly lastModuleStorageKey = 'lastClubModule';

  private readonly currentUserSignal = signal<LoginResponse | null>(this.loadUser());
  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly currentModule = computed(() => {
    const user = this.currentUserSignal();
    return user ? getAppModule(user.Module) : null;
  });

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${AppConfig.apiUrl}Auths/Authenticate`, request).pipe(
      tap((user) => {
        localStorage.setItem(this.userStorageKey, JSON.stringify(user));
        localStorage.setItem(this.lastModuleStorageKey, user.Module);
        this.currentUserSignal.set(user);
      })
    );
  }

  /** True while a session exists and its token has not expired. */
  isLoggedIn(): boolean {
    const user = this.currentUserSignal();
    if (!user) {
      return false;
    }
    if (new Date(user.ExpiresAt).getTime() <= Date.now()) {
      this.clearSession();
      return false;
    }
    return true;
  }

  getToken(): string | null {
    return this.currentUserSignal()?.AccessToken ?? null;
  }

  /** The module chosen at the last successful login, to preselect it on this device. */
  getLastModule(): AppModuleKey | null {
    return localStorage.getItem(this.lastModuleStorageKey) as AppModuleKey | null;
  }

  logout(reason?: 'expired'): void {
    this.clearSession();
    this.router.navigate(['/login'], { queryParams: reason ? { reason } : {} });
  }

  private clearSession(): void {
    localStorage.removeItem(this.userStorageKey);
    this.currentUserSignal.set(null);
  }

  private loadUser(): LoginResponse | null {
    try {
      const value = localStorage.getItem(this.userStorageKey);
      return value ? (JSON.parse(value) as LoginResponse) : null;
    } catch {
      return null;
    }
  }
}
