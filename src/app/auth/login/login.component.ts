import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { APP_MODULES, ApiResult, AppModuleKey, getAppModule } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfig } from '../../core/services/app-config';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly clubName = AppConfig.clubName;
  readonly systemName = AppConfig.systemName;
  readonly modules = APP_MODULES;
  readonly year = new Date().getFullYear();

  readonly isSubmitting = signal(false);
  readonly showPassword = signal(false);
  readonly errorMessage = signal('');
  readonly sessionExpired = signal(this.route.snapshot.queryParamMap.get('reason') === 'expired');

  readonly loginForm = this.fb.nonNullable.group({
    userName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    password: ['', [Validators.required, Validators.maxLength(100)]],
    module: [(this.authService.getLastModule() ?? '') as AppModuleKey | '', Validators.required],
  });

  get f() {
    return this.loginForm.controls;
  }

  hasError(controlName: 'userName' | 'password' | 'module'): boolean {
    const control = this.loginForm.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  togglePassword(): void {
    this.showPassword.update((value) => !value);
  }

  submit(): void {
    if (this.isSubmitting()) {
      return;
    }

    this.errorMessage.set('');
    this.sessionExpired.set(false);

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { userName, password, module } = this.loginForm.getRawValue();
    this.isSubmitting.set(true);

    this.authService
      .login({ UserName: userName.trim(), Password: password, Module: module as AppModuleKey })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (user) => this.router.navigateByUrl(this.getRedirectUrl(user.Module)),
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(this.getErrorMessage(error));
          this.f.password.reset();
        },
      });
  }

  /** Goes back to the page the user was on, but only if it belongs to the module they signed in to. */
  private getRedirectUrl(module: AppModuleKey): string {
    const appModule = getAppModule(module);
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    return returnUrl && returnUrl.startsWith(appModule.basePath) ? returnUrl : appModule.homeUrl;
  }

  private getErrorMessage(error: HttpErrorResponse): string {
    const serverMessage = (error.error as ApiResult | null)?.Messages?.[0];

    switch (error.status) {
      case 0:
        return "Can't reach the server. Check your network connection and try again.";
      case 400:
      case 401:
      case 403:
        return serverMessage ?? (error.status === 403
          ? 'You do not have permission to access this module.'
          : 'Invalid username or password.');
      default:
        return 'Something went wrong on the server. Please try again.';
    }
  }
}
