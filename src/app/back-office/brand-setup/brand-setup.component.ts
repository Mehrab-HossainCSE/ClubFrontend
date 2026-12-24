import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { CategorySetupApiService } from '../shared/category-setup-api.service';
import { Brand } from '../shared/category-setup.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Brand.BrandName and BrandCountry are nvarchar(100). */
const TEXT_MAX = 100;

type Field = 'Name' | 'Country';

/**
 * Brand Setup: legacy frmBrandSetup. Brand name is required, country optional, as legacy. Delete shows only with the
 * delete permission, as legacy; a brand that items use can't be deleted (the API refuses it too).
 */
@Component({
  selector: 'app-brand-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './brand-setup.component.html',
})
export class BrandSetupComponent implements OnInit {
  private readonly api = inject(CategorySetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly countryInput = viewChild<ElementRef<HTMLInputElement>>('countryInput');

  readonly textMax = TEXT_MAX;
  readonly rows = signal<Brand[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The brand being edited; null while adding a new one. */
  readonly editing = signal<Brand | null>(null);
  /** Items with the brand being edited (it can't be deleted while any are). */
  readonly inUse = computed(() => this.editing()?.ItemCount ?? 0);

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(TEXT_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    Country: ['', [Validators.maxLength(TEXT_MAX)]],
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
    this.api.getBrands().subscribe({
      next: (data) => {
        this.rows.set(data.Brands ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the brands. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: Brand): void {
    this.editing.set(row);
    this.form.reset({ Name: row.Name.trim(), Country: row.Country.trim() });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  fieldMessage(field: Field): string {
    const control = this.form.controls[field];
    if (field === 'Name') {
      if (control.hasError('required')) return 'Enter the brand name.';
      if (control.hasError('duplicate')) return 'A brand with this name already exists.';
    }
    return `Use ${TEXT_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      (this.form.controls.Name.invalid ? this.nameInput() : this.countryInput())?.nativeElement.focus();
      return;
    }
    const value = this.form.getRawValue();
    this.isSaving.set(true);
    this.api.saveBrand({ Id: this.editing()?.Id ?? null, Name: value.Name.trim(), Country: value.Country.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the brand. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || !this.canDelete() || this.inUse() > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: 'Delete brand',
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
    this.api.deleteBrand(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the brand. Try again.", FORBIDDEN));
      },
    });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.rows) {
      return null;
    }
    return nameTaken(this.rows(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', Country: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
