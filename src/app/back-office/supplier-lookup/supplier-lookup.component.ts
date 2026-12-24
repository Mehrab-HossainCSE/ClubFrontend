import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { BackOfficeResult, SaveSupplierLookupRequest, SupplierLookup } from '../shared/back-office.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** SupplierType.SupplierTypeName and PaymentTypeManagement.Name are both nvarchar(50). */
const NAME_MAX = 50;

/** Which list the page edits; set by the route's data.kind. */
export type SupplierLookupKind = 'supplierType' | 'paymentType';

interface LookupPage {
  title: string;
  /** Form heading word: New / Edit …. */
  heading: string;
  /** "supplier type" / "payment type", for headings and messages. */
  noun: string;
  plural: string;
  fieldLabel: string;
  savedMessage: string;
  deletedMessage: string;
  load: (api: BackOfficeApiService) => Observable<SupplierLookup[]>;
  save: (api: BackOfficeApiService, request: SaveSupplierLookupRequest) => Observable<BackOfficeResult<SupplierLookup>>;
  remove: (api: BackOfficeApiService, id: number) => Observable<BackOfficeResult>;
}

const PAGES: Record<SupplierLookupKind, LookupPage> = {
  supplierType: {
    title: 'Supplier Type',
    heading: 'Supplier Type',
    noun: 'supplier type',
    plural: 'Supplier Types',
    fieldLabel: 'Supplier type',
    savedMessage: 'Saved Successfully',
    deletedMessage: 'Deleted Successfully',
    load: (api) => api.getSupplierTypes(),
    save: (api, request) => api.saveSupplierType(request),
    remove: (api, id) => api.deleteSupplierType(id),
  },
  paymentType: {
    title: 'Supplier Payment Type',
    heading: 'Payment Type',
    noun: 'payment type',
    plural: 'Payment Types',
    fieldLabel: 'Payment type name',
    savedMessage: 'Saved Successfully',
    deletedMessage: 'Deleted Successfully',
    load: (api) => api.getSupplierPaymentTypes(),
    save: (api, request) => api.saveSupplierPaymentType(request),
    remove: (api, id) => api.deleteSupplierPaymentType(id),
  },
};

/**
 * Supplier Type (legacy SupplierTypeManagement) and Supplier Payment Type (legacy SupplierPaymentTypeManagement):
 * one name per row, edited from the list. Delete is open to every user of the page, as legacy; a row that
 * suppliers use can't be deleted (the button says why, and the API refuses it too). The API checks every rule again.
 */
@Component({
  selector: 'app-supplier-lookup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './supplier-lookup.component.html',
})
export class SupplierLookupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly page: LookupPage = PAGES[(inject(ActivatedRoute).snapshot.data['kind'] as SupplierLookupKind) ?? 'supplierType'];
  readonly nameMax = NAME_MAX;
  readonly rows = signal<SupplierLookup[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The row being edited; null while adding a new one. */
  readonly editing = signal<SupplierLookup | null>(null);
  /** Suppliers using the row being edited (it can't be deleted while any do). */
  readonly inUse = computed(() => this.editing()?.SupplierCount ?? 0);

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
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
    this.page.load(this.api).subscribe({
      next: (rows) => {
        this.rows.set(rows ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, `Couldn't load the ${this.page.noun}s. Try again.`, FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: SupplierLookup): void {
    this.editing.set(row);
    this.form.reset({ Name: row.Name });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(): boolean {
    const control = this.form.controls.Name;
    return control.invalid && (control.touched || this.submitted());
  }

  nameMessage(): string {
    const control = this.form.controls.Name;
    if (control.hasError('required')) return `Enter the ${this.page.noun}.`;
    if (control.hasError('duplicate')) return `A ${this.page.noun} with this name already exists.`;
    return `Use ${NAME_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      this.nameInput()?.nativeElement.focus();
      return;
    }
    this.isSaving.set(true);
    this.page.save(this.api, { Id: this.editing()?.Id ?? null, Name: this.form.getRawValue().Name.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? this.page.savedMessage);
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, `Couldn't save the ${this.page.noun}. Try again.`, FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || this.inUse() > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name}"?`, {
      title: `Delete ${this.page.noun}`,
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
    this.page.remove(this.api, row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? this.page.deletedMessage);
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, `Couldn't delete the ${this.page.noun}. Try again.`, FORBIDDEN));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the row being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.rows) {
      return null;
    }
    return nameTaken(this.rows(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
