import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { Waiter } from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** WaiterSetup column sizes. */
const LOGIN_MAX = 50;
const NAME_MAX = 250;
const ADDRESS_MAX = 500;
const PHONE_MAX = 50;
const PASSWORD_MAX = 255;
/** The default "N/A" waiter sales fall back to; it can't be deleted. */
const DEFAULT_WAITER_ID = '9999';

type Field = 'LogInName' | 'Name' | 'Address' | 'Phone' | 'Password' | 'ConfirmPassword';

/**
 * Waiter Setup: legacy frmWaiterSetup (WaiterSetup). The password is never loaded into the form: a new waiter
 * needs one, and on edit an empty password keeps the stored one. Delete shows only to users with delete
 * permission, as legacy; the API refuses 9999 and waiters that bills or sale lines refer to.
 */
@Component({
  selector: 'app-waiter-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './waiter-setup.component.html',
})
export class WaiterSetupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly loginInput = viewChild<ElementRef<HTMLInputElement>>('loginInput');

  readonly loginMax = LOGIN_MAX;
  readonly nameMax = NAME_MAX;
  readonly addressMax = ADDRESS_MAX;
  readonly phoneMax = PHONE_MAX;
  readonly passwordMax = PASSWORD_MAX;

  readonly waiters = signal<Waiter[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The waiter being edited; null while adding a new one. */
  readonly editing = signal<Waiter | null>(null);
  /** Editing a waiter that already has a password: an empty one keeps it. */
  readonly keepsPassword = computed(() => !!this.editing()?.HasPassword);
  readonly deletable = computed(() => this.canDelete() && !!this.editing() && this.editing()!.Id !== DEFAULT_WAITER_ID);

  readonly form = this.fb.nonNullable.group({
    LogInName: ['', [requiredText, Validators.maxLength(LOGIN_MAX), (c: AbstractControl) => this.unique(c, 'LogInName')]],
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.unique(c, 'Name')]],
    Address: ['', Validators.maxLength(ADDRESS_MAX)],
    Phone: ['', Validators.maxLength(PHONE_MAX)],
    Password: ['', [(c: AbstractControl) => this.passwordRequired(c), Validators.maxLength(PASSWORD_MAX)]],
    ConfirmPassword: ['', (c: AbstractControl) => this.passwordsMatch(c)],
    IsActive: [true],
    IsVoidPermission: [false],
    IsReprintPermission: [false],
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
    this.api.getWaiters().subscribe({
      next: (data) => {
        this.waiters.set(data.Waiters ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.form.controls.LogInName.updateValueAndValidity();
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the waiters. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(waiter: Waiter): void {
    this.editing.set(waiter);
    this.form.reset({
      LogInName: waiter.LogInName,
      Name: waiter.Name,
      Address: waiter.Address,
      Phone: waiter.Phone,
      Password: '',
      ConfirmPassword: '',
      IsActive: waiter.IsActive,
      IsVoidPermission: waiter.IsVoidPermission,
      IsReprintPermission: waiter.IsReprintPermission,
    });
    this.clearStatus();
    this.loginInput()?.nativeElement.focus();
  }

  /** Back to adding a new waiter. */
  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'LogInName':
        if (control.hasError('required')) return 'Enter the login name.';
        if (control.hasError('duplicate')) return 'Another waiter already uses this login name.';
        return `Use ${LOGIN_MAX} characters or fewer.`;
      case 'Name':
        if (control.hasError('required')) return 'Enter the waiter name.';
        if (control.hasError('duplicate')) return 'A waiter with this name already exists.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'Address':
        return `Use ${ADDRESS_MAX} characters or fewer.`;
      case 'Phone':
        return `Use ${PHONE_MAX} characters or fewer.`;
      case 'Password':
        return control.hasError('required') ? 'Enter a password.' : `Use ${PASSWORD_MAX} characters or fewer.`;
      default:
        return "The passwords don't match.";
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-waiter-setup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveWaiter({
        Id: this.editing()?.Id ?? null,
        LogInName: v.LogInName.trim(),
        Name: v.Name.trim(),
        Address: v.Address.trim(),
        Phone: v.Phone.trim(),
        Password: v.Password,
        ConfirmPassword: v.ConfirmPassword,
        IsActive: v.IsActive,
        IsVoidPermission: v.IsVoidPermission,
        IsReprintPermission: v.IsReprintPermission,
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Data Save Successfully');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the waiter. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const waiter = this.editing();
    if (!waiter || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${waiter.Name}"?`, {
      title: 'Delete waiter',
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
    this.api.deleteWaiter(waiter.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the waiter. Try again.", "You don't have permission to delete."));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the waiter being edited. */
  private unique(control: AbstractControl, field: 'LogInName' | 'Name'): ValidationErrors | null {
    const value = (control.value ?? '').trim().toLowerCase();
    if (!value || !this.waiters) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.waiters().some((w) => w.Id !== editingId && w[field].trim().toLowerCase() === value) ? { duplicate: true } : null;
  }

  /** Needed for a new waiter, and for one with no stored password; kept exactly as typed. */
  private passwordRequired(control: AbstractControl): ValidationErrors | null {
    return control.value === '' && !this.keepsPassword?.() ? { required: true } : null;
  }

  private passwordsMatch(control: AbstractControl): ValidationErrors | null {
    const password = this.form?.controls.Password.value ?? '';
    return control.value !== password ? { mismatch: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      LogInName: '',
      Name: '',
      Address: '',
      Phone: '',
      Password: '',
      ConfirmPassword: '',
      IsActive: true,
      IsVoidPermission: false,
      IsReprintPermission: false,
    });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
