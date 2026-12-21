import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { BackOfficeMenuService } from './back-office-menu.service';

/**
 * Opens a Back Office page only when its route is one of the user's menus (api/BackOffice/MyMenus);
 * otherwise back to the dashboard. For navigation only: the API checks [MenuPermission] on every call.
 */
export const backOfficeMenuGuard: CanActivateFn = (_route, state) => {
  const menus = inject(BackOfficeMenuService);
  const router = inject(Router);
  return menus.allows(state.url).pipe(map((allowed) => allowed || router.createUrlTree(['/back-office/dashboard'])));
};
