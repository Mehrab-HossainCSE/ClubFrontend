import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BackOfficeApiService } from './back-office-api.service';
import { MyMenu } from './back-office.models';

/**
 * The Back Office pages the signed-in user may open (api/BackOffice/MyMenus), for the sidebar and the route guard.
 * Loaded once per session token; refresh() reloads after a change in User Management.
 * The API checks the same permission on every request; this only decides what is shown.
 */
@Injectable({ providedIn: 'root' })
export class BackOfficeMenuService {
  private readonly api = inject(BackOfficeApiService);
  private readonly auth = inject(AuthService);

  private readonly menusSignal = signal<MyMenu[]>([]);
  readonly menus = this.menusSignal.asReadonly();
  readonly loadFailed = signal(false);

  private request: Observable<MyMenu[]> | null = null;
  private requestToken: string | null = null;

  /** Route fallbacks for newly implemented entries while FB_UserMenu is awaiting Menu Sync. */
  routeFor(menu: MyMenu): string {
    if (menu.Route) return menu.Route;
    switch (menu.MenuId) {
      case 59: return '/back-office/preparation-item';
      case 60: return '/back-office/preparation-item-donation';
      case 53: return '/back-office/stock-reconciliation';
      case 61: return '/back-office/non-saleable-inventory-purchase';
      case 62: return '/back-office/non-saleable-inventory-damage';
      default: return '';
    }
  }

  /** The menus, from the server the first time for this session. */
  load(): Observable<MyMenu[]> {
    const token = this.auth.getToken();
    if (!this.request || this.requestToken !== token) {
      this.requestToken = token;
      this.loadFailed.set(false);
      this.request = this.api.getMyMenus().pipe(
        tap((menus) => this.menusSignal.set(menus)),
        catchError(() => {
          this.loadFailed.set(true);
          this.menusSignal.set([]);
          this.request = null;
          return of([] as MyMenu[]);
        }),
        shareReplay(1)
      );
    }
    return this.request;
  }

  refresh(): void {
    this.request = null;
    this.load().subscribe();
  }

  /** True when `url` is one of the user's menu pages (or a page below one). */
  allows(url: string): Observable<boolean> {
    const path = url.split(/[?#]/)[0];
    return this.load().pipe(map((menus) => menus.some((m) => {
      const route = this.routeFor(m);
      return !!route && (path === route || path.startsWith(route + '/'));
    })));
  }
}
