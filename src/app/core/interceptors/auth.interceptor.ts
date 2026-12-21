import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { AppConfig } from '../services/app-config';

/** Adds the bearer token to API calls and ends the session when the API answers 401. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const isApiUrl = request.url.startsWith(AppConfig.apiUrl);
  const isLoginRequest = request.url.endsWith('Auths/Authenticate');
  const token = authService.getToken();

  if (token && isApiUrl && !isLoginRequest) {
    request = request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && isApiUrl && !isLoginRequest) {
        authService.logout('expired');
      }
      return throwError(() => error);
    })
  );
};
