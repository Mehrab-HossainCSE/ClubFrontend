import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { SetupOption, Supplier } from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Supplier column sizes; QBVendors.VendorName is nvarchar(max), capped at QuickBooks Online's 100. */
const MAX = { Name: 80, AccountCode: 30, Address: 150, Phone: 33, Email: 50, ContactPerson: 50, QbAccountName: 100 } as const;
/** Same rules as the API (SupplierRules). */
const PHONE_PATTERN = /^[0-9+()\-\s,/]*$/;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

type Field = 'SupplierTypeId' | 'Name' | 'PaymentTypeId' | 'ContactPerson' | 'Phone' | 'Email' | 'Doe' | 'Address' | 'AccountCode' | 'QbAccountName';

/** Today as yyyy-MM-dd in local time (the date input's format). */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Supplier Management: legacy FrmSupplierEntry (Supplier, plus the QuickBooks vendor name in QBVendors).
 * Required as legacy: supplier type, name, payment type; the e-mail must be valid when given; DOE is always
 * sent (legacy's date picker always had one, today by default). Delete is open to every user of the page,
 * as legacy; the API refuses a supplier that purchase, receiving or return records refer to.
 */
@Component({
  selector: 'app-supplier-management',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './supplier-management.component.html',
})
export class SupplierManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly max = MAX;
  readonly suppliers = signal<Supplier[]>([]);
  readonly supplierTypes = signal<SetupOption[]>([]);
  readonly paymentTypes = signal<SetupOption[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const rows = this.suppliers();
    if (!term) {
      return rows;
    }
    return rows.filter((s) =>
      [s.Name, s.SupplierTypeName, s.PaymentTypeName, s.Phone, s.AccountCode, s.ContactPerson, s.Email, s.QbAccountName].some((v) =>
        (v ?? '').toLowerCase().includes(term),
      ),
    );
  });

  /** The supplier being edited; null while adding a new one. */
  readonly editing = signal<Supplier | null>(null);

  readonly form = this.fb.group({
    SupplierTypeId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.supplierTypes)]),
    Name: this.fb.nonNullable.control('', [requiredText, Validators.maxLength(MAX.Name), (c: AbstractControl) => this.uniqueName(c)]),
    PaymentTypeId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.paymentTypes)]),
    ContactPerson: this.fb.nonNullable.control('', Validators.maxLength(MAX.ContactPerson)),
    Phone: this.fb.nonNullable.control('', [Validators.maxLength(MAX.Phone), Validators.pattern(PHONE_PATTERN)]),
    Email: this.fb.nonNullable.control('', [Validators.maxLength(MAX.Email), (c: AbstractControl) => this.email(c)]),
    Doe: this.fb.nonNullable.control(today(), [Validators.required, (c: AbstractControl) => this.date(c)]),
    Address: this.fb.nonNullable.control('', Validators.maxLength(MAX.Address)),
    AccountCode: this.fb.nonNullable.control('', Validators.maxLength(MAX.AccountCode)),
    QbAccountName: this.fb.nonNullable.control('', Validators.maxLength(MAX.QbAccountName)),
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getSuppliers().subscribe({
      next: (data) => {
        this.suppliers.set(data.Suppliers ?? []);
        this.supplierTypes.set(data.SupplierTypes ?? []);
        this.paymentTypes.set(data.PaymentTypes ?? []);
        this.form.controls.SupplierTypeId.updateValueAndValidity();
        this.form.controls.PaymentTypeId.updateValueAndValidity();
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the suppliers. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  edit(supplier: Supplier): void {
    this.editing.set(supplier);
    this.form.reset({
      SupplierTypeId: supplier.SupplierTypeId || null,
      Name: supplier.Name.trim(),
      PaymentTypeId: supplier.PaymentTypeId || null,
      ContactPerson: supplier.ContactPerson,
      Phone: supplier.Phone,
      Email: supplier.Email,
      // Legacy's picker showed today when it had no date to show.
      Doe: supplier.Doe || today(),
      Address: supplier.Address,
      AccountCode: supplier.AccountCode,
      QbAccountName: supplier.QbAccountName,
    });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new supplier. */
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
      case 'SupplierTypeId':
        return control.hasError('required') ? 'Choose the supplier type.' : 'This supplier type no longer exists. Choose another.';
      case 'PaymentTypeId':
        return control.hasError('required') ? 'Choose the payment type.' : 'This payment type no longer exists. Choose another.';
      case 'Name':
        if (control.hasError('required')) return 'Enter the supplier name.';
        if (control.hasError('duplicate')) return 'A supplier with this name already exists.';
        return `Use ${MAX.Name} characters or fewer.`;
      case 'Phone':
        return control.hasError('pattern') ? 'Use digits, spaces and + - ( ) , / only.' : `Use ${MAX.Phone} characters or fewer.`;
      case 'Email':
        return control.hasError('email') ? 'Enter an e-mail such as name@example.com.' : `Use ${MAX.Email} characters or fewer.`;
      case 'Doe':
        return 'Choose a date.';
      default:
        return `Use ${MAX[field]} characters or fewer.`;
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-supplier-management form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveSupplier({
        Id: this.editing()?.Id ?? null,
        SupplierTypeId: v.SupplierTypeId,
        Name: v.Name.trim(),
        AccountCode: v.AccountCode.trim(),
        Address: v.Address.trim(),
        Phone: v.Phone.trim(),
        Email: v.Email.trim(),
        ContactPerson: v.ContactPerson.trim(),
        Doe: v.Doe,
        PaymentTypeId: v.PaymentTypeId,
        QbAccountName: v.QbAccountName.trim(),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Saved Successfully');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the supplier. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const supplier = this.editing();
    if (!supplier || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${supplier.Name.trim()}"?`, {
      title: 'Delete supplier',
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
    this.api.deleteSupplier(supplier.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Delete Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the supplier. Try again.", FORBIDDEN));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the supplier being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').trim().toLowerCase();
    if (!name || !this.suppliers) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.suppliers().some((s) => s.Id !== editingId && s.Name.trim().toLowerCase() === name) ? { duplicate: true } : null;
  }

  /** A chosen id must still be one of the options (an edited supplier may point at a deleted type). */
  private inList(control: AbstractControl, options: (() => SetupOption[]) | undefined): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !options || this.isLoading?.()) {
      return null;
    }
    return options().some((o) => o.Id === id) ? null : { missing: true };
  }

  private email(control: AbstractControl): ValidationErrors | null {
    const value = (control.value ?? '').trim();
    return value === '' || EMAIL_PATTERN.test(value) ? null : { email: true };
  }

  /** A real yyyy-MM-dd date from 1900 on (the API's range). */
  private date(control: AbstractControl): ValidationErrors | null {
    const value = (control.value ?? '') as string;
    if (value === '') {
      return null;
    }
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && value >= '1900-01-01';
    return ok ? null : { date: true };
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      SupplierTypeId: null,
      Name: '',
      PaymentTypeId: null,
      ContactPerson: '',
      Phone: '',
      Email: '',
      Doe: today(),
      Address: '',
      AccountCode: '',
      QbAccountName: '',
    });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
