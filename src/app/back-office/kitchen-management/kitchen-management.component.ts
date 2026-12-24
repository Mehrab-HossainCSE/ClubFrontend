import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { requiredText } from '../shared/setup-validators';
import { Kitchen } from '../shared/back-office.models';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Department.DepartmentName is nvarchar(80); the API caps the printer name at 255. */
const NAME_MAX = 80;
const PRINTER_MAX = 255;

/**
 * Kitchen Management: legacy DepartmentManagement (Department). A kitchen is edited from the list;
 * Delete shows only to users with delete permission, as legacy, and the API refuses a kitchen still in use.
 * The API checks every rule again.
 */
@Component({
  selector: 'app-kitchen-management',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './kitchen-management.component.html',
})
export class KitchenManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly printerMax = PRINTER_MAX;

  readonly kitchens = signal<Kitchen[]>([]);
  readonly printerNames = signal<string[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The kitchen being edited; null while adding a new one. */
  readonly editing = signal<Kitchen | null>(null);
  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    PrinterName: ['', [requiredText, Validators.maxLength(PRINTER_MAX)]],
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
    this.api.getKitchens().subscribe({
      next: (data) => {
        this.kitchens.set(data.Kitchens ?? []);
        this.printerNames.set(data.PrinterNames ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the kitchens. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(kitchen: Kitchen): void {
    this.editing.set(kitchen);
    this.form.reset({ Name: kitchen.Name, PrinterName: kitchen.PrinterName });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new kitchen. */
  cancelEdit(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', PrinterName: '' });
    this.clearStatus();
  }

  hasError(field: 'Name' | 'PrinterName'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  nameMessage(): string {
    const control = this.form.controls.Name;
    if (control.hasError('required')) return 'Enter the kitchen name.';
    if (control.hasError('duplicate')) return 'A kitchen with this name already exists.';
    return `Use ${NAME_MAX} characters or fewer.`;
  }

  printerMessage(): string {
    return this.form.controls.PrinterName.hasError('required')
      ? 'Enter the printer name.'
      : `Use ${PRINTER_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      this.focusFirstError();
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api.saveKitchen({ Id: this.editing()?.Id ?? null, Name: v.Name.trim(), PrinterName: v.PrinterName.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the kitchen. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const kitchen = this.editing();
    if (!kitchen || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${kitchen.Name}"?`, {
      title: 'Delete kitchen',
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
    this.api.deleteKitchen(kitchen.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the kitchen. Try again.", "You don't have permission to delete."));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the kitchen being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').trim().toLowerCase();
    if (!name || !this.kitchens) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.kitchens().some((k) => k.Id !== editingId && k.Name.trim().toLowerCase() === name) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', PrinterName: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }

  private focusFirstError(): void {
    setTimeout(() => (document.querySelector('app-kitchen-management form .is-invalid') as HTMLElement | null)?.focus());
  }
}
