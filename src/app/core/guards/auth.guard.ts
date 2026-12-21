import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { AppModuleKey, getAppModule } from '../auth/auth.models';

/**
 * Allows a route only for a signed-in user whose session was opened for `module`,
 * or for the development super user, whose token is valid for every module.
 * This is for navigation only: the API checks the module on every request.
 */
export function moduleGuard(module: AppModuleKey): CanActivateFn {
  return (_route, state) => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.isLoggedIn()) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    const user = authService.currentUser()!;
    if (user.Module !== module && !user.IsSuperUser) {
      return router.createUrlTree([getAppModule(user.Module).homeUrl]);
    }

    return true;
  };
}

/** Sends a user who is already signed in to their module instead of the login page. */
export const loginGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn()) {
    return router.createUrlTree([authService.currentModule()!.homeUrl]);
  }
  return true;
};
