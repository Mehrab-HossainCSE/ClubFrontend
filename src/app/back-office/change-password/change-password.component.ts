import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { USER_PASSWORD_MAX, userPassword, userPasswordMessage } from '../shared/user-password';
import { UserSetupApiService } from '../shared/user-setup-api.service';
import { ChangePasswordUser } from '../shared/user-setup.models';

const FORBIDDEN = 'Your account does not have access to this page.';

type Field = 'UserId' | 'Password' | 'ConfirmPassword';

/**
 * Change Password: legacy ChangeUserPassword. Admins pick any user; everyone else changes their own password
 * (the API enforces this too). The form asks to confirm before it saves, as legacy.
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule],
  templateUrl: './change-password.component.html',
})
export class ChangePasswordComponent implements OnInit {
  private readonly api = inject(UserSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly passwordMax = USER_PASSWORD_MAX;

  readonly users = signal<ChangePasswordUser[]>([]);
  readonly canChooseUser = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly form = this.fb.nonNullable.group({
    UserId: ['', Validators.required],
    Password: ['', userPassword],
    ConfirmPassword: ['', (c: AbstractControl) => this.passwordsMatch(c)],
  });
  private readonly userId = toSignal(this.form.controls.UserId.valueChanges, { initialValue: '' });
  readonly selected = computed(() => this.users().find((u) => u.UserId === this.userId()) ?? null);

  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  constructor() {
    this.form.controls.Password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.ConfirmPassword.updateValueAndValidity({ emitEvent: false }));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getChangePasswordData().subscribe({
      next: (data) => {
        this.users.set(data.Users ?? []);
        this.canChooseUser.set(!!data.CanChooseUser);
        this.form.reset({ UserId: data.CurrentUserId ?? '', Password: '', ConfirmPassword: '' });
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the users. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'UserId':
        return 'Select a user.';
      case 'Password':
        return userPasswordMessage(control);
      default:
        return "The passwords don't match.";
    }
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      setTimeout(() => (document.querySelector('app-change-password form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const user = this.selected();
    const who = user ? `${user.UserId}${user.UserName ? ' (' + user.UserName + ')' : ''}` : v.UserId;
    const yes = await this.confirm.ask(`The current password of ${who} will be changed. Are you sure?`, {
      title: 'Change password',
      yesLabel: 'Change password',
      noLabel: 'Cancel',
    });
    if (!yes) {
      return;
    }
    this.isSaving.set(true);
    this.api.changePassword({ UserId: v.UserId, Password: v.Password, ConfirmPassword: v.ConfirmPassword }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.form.reset({ UserId: v.UserId, Password: '', ConfirmPassword: '' });
        this.submitted.set(false);
        this.message.set(result.Messages?.[0] ?? 'Password Changed Successfully');
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't change the password. Try again.", 'You can only change your own password.'));
      },
    });
  }

  private passwordsMatch(control: AbstractControl): ValidationErrors | null {
    const password = this.form?.controls.Password.value ?? '';
    return control.value !== password ? { mismatch: true } : null;
  }
}
