import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { requiredText } from '../shared/setup-validators';
import { USER_PASSWORD_MAX, userPassword, userPasswordMessage } from '../shared/user-password';
import { UserSetupApiService } from '../shared/user-setup-api.service';
import { SetupUser } from '../shared/user-setup.models';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** A new user id is 1-4 letters or digits (legacy also writes it into Userid2 nvarchar(4)). */
const USER_ID_MAX = 4;
const NAME_MAX = 40;
const DESIGNATION_MAX = 50;

type Field = 'UserId' | 'UserName' | 'Designation' | 'Password' | 'ConfirmPassword';

/**
 * User Setup: legacy Settings > User Management (UsersSM). The user id is set once; passwords are set only when the
 * user is added (Change Password changes them later) and are never loaded. Delete shows only to users with delete
 * permission, and never on your own row. The API also keeps at least one admin who can sign in to Back Office.
 */
@Component({
  selector: 'app-user-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './user-setup.component.html',
})
export class UserSetupComponent implements OnInit {
  private readonly api = inject(UserSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly idInput = viewChild<ElementRef<HTMLInputElement>>('idInput');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly userIdMax = USER_ID_MAX;
  readonly nameMax = NAME_MAX;
  readonly designationMax = DESIGNATION_MAX;
  readonly passwordMax = USER_PASSWORD_MAX;

  readonly users = signal<SetupUser[]>([]);
  readonly kitchens = signal<{ Id: number; Name: string }[]>([]);
  readonly canDelete = signal(false);
  readonly currentUserId = signal('');
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly search = signal('');

  /** The user being edited; null while adding a new one. */
  readonly editing = signal<SetupUser | null>(null);
  readonly isSelf = computed(() => this.same(this.editing()?.UserId, this.currentUserId()));
  readonly deletable = computed(() => this.canDelete() && !!this.editing() && !this.isSelf());
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return term
      ? this.users().filter((u) => [u.UserId, u.UserName, u.Designation].some((v) => v.toLowerCase().includes(term)))
      : this.users();
  });

  readonly form = this.fb.nonNullable.group({
    UserId: ['', [requiredText, Validators.maxLength(USER_ID_MAX), Validators.pattern(/^\s*[A-Za-z0-9]*\s*$/), (c: AbstractControl) => this.unique(c)]],
    UserName: ['', [requiredText, Validators.maxLength(NAME_MAX)]],
    Designation: ['', Validators.maxLength(DESIGNATION_MAX)],
    KitchenId: [null as number | null],
    Password: ['', (c: AbstractControl) => (this.editing?.() ? null : userPassword(c))],
    ConfirmPassword: ['', (c: AbstractControl) => this.passwordsMatch(c)],
    IsAdmin: [false],
    IsDeletePermission: [false],
    HasBackOfficeAccess: [true],
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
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
    this.api.getUsers().subscribe({
      next: (data) => {
        this.users.set(data.Users ?? []);
        this.kitchens.set(data.Kitchens ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.currentUserId.set(data.CurrentUserId ?? '');
        this.form.controls.UserId.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the users. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(user: SetupUser): void {
    this.editing.set(user);
    this.form.reset({
      UserId: user.UserId,
      UserName: user.UserName,
      Designation: user.Designation,
      // A kitchen that is no longer in the list shows as none.
      KitchenId: this.kitchens().some((k) => k.Id === user.KitchenId) ? user.KitchenId : null,
      Password: '',
      ConfirmPassword: '',
      IsAdmin: user.IsAdmin,
      IsDeletePermission: user.IsDeletePermission,
      HasBackOfficeAccess: user.HasBackOfficeAccess,
    });
    this.form.controls.UserId.disable();
    this.lockSelf(user);
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new user. */
  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
    this.idInput()?.nativeElement.focus();
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'UserId':
        if (control.hasError('required')) return 'Enter the user ID.';
        if (control.hasError('duplicate')) return 'Another user already has this ID.';
        if (control.hasError('pattern')) return 'Use English letters and digits only.';
        return `Use ${USER_ID_MAX} characters or fewer.`;
      case 'UserName':
        return control.hasError('required') ? 'Enter the user name.' : `Use ${NAME_MAX} characters or fewer.`;
      case 'Designation':
        return `Use ${DESIGNATION_MAX} characters or fewer.`;
      case 'Password':
        return userPasswordMessage(control);
      default:
        return "The passwords don't match.";
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-user-setup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const isNew = !this.editing();
    this.isSaving.set(true);
    this.api
      .saveUser({
        IsNew: isNew,
        UserId: v.UserId.trim(),
        UserName: v.UserName.trim(),
        Designation: v.Designation.trim(),
        KitchenId: v.KitchenId,
        Password: isNew ? v.Password : '',
        ConfirmPassword: isNew ? v.ConfirmPassword : '',
        IsAdmin: v.IsAdmin,
        IsDeletePermission: v.IsDeletePermission,
        HasBackOfficeAccess: v.HasBackOfficeAccess,
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? (isNew ? 'User Creation Successful' : 'User Update Successful'));
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the user. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const user = this.editing();
    if (!user || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete user ${user.UserId} (${user.UserName})?`, {
      title: 'Delete user',
      yesLabel: 'Delete',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.message.set('');
    this.error.set('');
    this.isDeleting.set(true);
    this.api.deleteUser(user.UserId).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the user. Try again.", "You don't have permission to delete."));
      },
    });
  }

  /** Same as the API: trimmed, any case (UsersSM.userid is case-insensitive). Only checked for a new user. */
  private unique(control: AbstractControl): ValidationErrors | null {
    const value = (control.value ?? '').trim().toLowerCase();
    if (!value || !this.users || this.editing?.()) {
      return null;
    }
    return this.users().some((u) => u.UserId.trim().toLowerCase() === value) ? { duplicate: true } : null;
  }

  private passwordsMatch(control: AbstractControl): ValidationErrors | null {
    if (this.editing?.()) return null;
    const password = this.form?.controls.Password.value ?? '';
    return control.value !== password ? { mismatch: true } : null;
  }

  /** On your own row you can't take away your own admin rights or Back Office access (the API refuses it too). */
  private lockSelf(user: SetupUser): void {
    const self = this.same(user.UserId, this.currentUserId());
    const toggle = (name: 'IsAdmin' | 'HasBackOfficeAccess', lock: boolean) =>
      lock ? this.form.controls[name].disable() : this.form.controls[name].enable();
    toggle('IsAdmin', self && user.IsAdmin);
    toggle('HasBackOfficeAccess', self && user.HasBackOfficeAccess);
  }

  private same(a: string | undefined, b: string): boolean {
    return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      UserId: '',
      UserName: '',
      Designation: '',
      KitchenId: null,
      Password: '',
      ConfirmPassword: '',
      IsAdmin: false,
      IsDeletePermission: false,
      HasBackOfficeAccess: true,
    });
    this.form.controls.UserId.enable();
    this.form.controls.IsAdmin.enable();
    this.form.controls.HasBackOfficeAccess.enable();
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
