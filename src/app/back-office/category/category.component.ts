import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { CategorySetupApiService } from '../shared/category-setup-api.service';
import { Category, CategoryMainOption } from '../shared/category-setup.models';
import { IMAGE_ACCEPT, THUMB_HEIGHT, THUMB_WIDTH, makeThumbnail } from '../shared/setup-image';
import { nameTaken, optionalPercent, percentMessage, percentValue, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Category.Category_Name is nvarchar(100). */
const NAME_MAX = 100;

/** Category.ServiceCharge is decimal(18,2): empty, or 0 to 100 with at most 2 decimals. */
function optionalServiceCharge(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '').toString().trim();
  if (value === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return { percentFormat: true };
  return Number(value) > 100 ? { percentMax: true } : null;
}

type Field = 'MainCategoryCode' | 'Name' | 'Vat' | 'ServiceCharge';

/**
 * Category: legacy AddCategory ("Category Management"). The code ("C27") is given by the API on save, as legacy.
 * Legacy hid the main category and always used the first by name; it is chosen here, with that as the default.
 * Empty VAT and service charge save as 0, as legacy. Delete shows only with the delete permission, as legacy; a
 * category with items can't be deleted (legacy's check), and the API also refuses one that sales or other records use.
 */
@Component({
  selector: 'app-category',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './category.component.html',
})
export class CategoryComponent implements OnInit, OnDestroy {
  private readonly api = inject(CategorySetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly mainInput = viewChild<ElementRef<HTMLSelectElement>>('mainInput');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly vatInput = viewChild<ElementRef<HTMLInputElement>>('vatInput');
  private readonly serviceChargeInput = viewChild<ElementRef<HTMLInputElement>>('serviceChargeInput');
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly nameMax = NAME_MAX;
  readonly imageAccept = IMAGE_ACCEPT;
  readonly thumbWidth = THUMB_WIDTH;
  readonly thumbHeight = THUMB_HEIGHT;
  readonly rows = signal<Category[]>([]);
  readonly mainCategories = signal<CategoryMainOption[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The category being edited; null while adding a new one. */
  readonly editing = signal<Category | null>(null);
  /** Items in the category being edited (legacy refused to delete it while any were). */
  readonly inUse = computed(() => this.editing()?.ItemCount ?? 0);

  readonly form = this.fb.nonNullable.group({
    MainCategoryCode: ['', [requiredText]],
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    Vat: ['', [optionalPercent]],
    ServiceCharge: ['', [optionalServiceCharge]],
  });

  readonly newImage = signal<string | null>(null);
  readonly preview = signal<string | null>(null);
  readonly imageError = signal('');
  readonly isReadingImage = signal(false);
  readonly hasImage = computed(() => !!this.preview());

  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  private storedUrl: string | null = null;
  private imageRequest = 0;

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.revokeStored();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getCategories().subscribe({
      next: (data) => {
        this.rows.set(data.Categories ?? []);
        this.mainCategories.set(data.MainCategories ?? []);
        this.canDelete.set(!!data.CanDelete);
        if (!this.editing() && !this.form.controls.MainCategoryCode.value) {
          this.form.controls.MainCategoryCode.setValue(this.defaultMainCategory());
        }
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the categories. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: Category): void {
    this.editing.set(row);
    this.form.reset({
      MainCategoryCode: this.mainCategories().some((m) => m.Code === row.MainCategoryCode) ? row.MainCategoryCode : '',
      Name: row.Name.trim(),
      Vat: row.Vat ? String(row.Vat) : '',
      ServiceCharge: row.ServiceCharge ? String(row.ServiceCharge) : '',
    });
    this.clearImage();
    this.clearStatus();
    if (row.HasImage) {
      const request = ++this.imageRequest;
      this.api.categoryImage(row.Id).subscribe((url) => {
        if (request !== this.imageRequest || this.editing()?.Id !== row.Id) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        this.storedUrl = url;
        if (!this.newImage()) this.preview.set(url);
      });
    }
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  async onImageChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.imageError.set('');
    if (!file) {
      return;
    }
    this.isReadingImage.set(true);
    try {
      const thumb = await makeThumbnail(file);
      this.newImage.set(thumb.base64);
      this.preview.set(thumb.dataUrl);
    } catch (message) {
      this.newImage.set(null);
      this.preview.set(this.storedUrl);
      this.imageError.set(String(message));
      input.value = '';
    } finally {
      this.isReadingImage.set(false);
    }
  }

  undoImage(): void {
    this.newImage.set(null);
    this.preview.set(this.storedUrl);
    this.imageError.set('');
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  fieldMessage(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'MainCategoryCode':
        return 'Select the main category.';
      case 'Name':
        if (control.hasError('required')) return 'Enter the category name.';
        if (control.hasError('duplicate')) return 'A category with this name already exists.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'Vat':
        return percentMessage(control);
      case 'ServiceCharge':
        return control.hasError('percentMax') ? 'Enter 100 or less.' : 'Enter a number such as 5 or 2.5 (up to 2 decimals).';
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting() || this.isReadingImage()) {
      this.focusFirstError();
      return;
    }
    const value = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveCategory({
        Id: this.editing()?.Id ?? null,
        MainCategoryCode: value.MainCategoryCode,
        Name: value.Name.trim(),
        Vat: percentValue(value.Vat),
        ServiceCharge: percentValue(value.ServiceCharge),
        Image: this.newImage(),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Saved Successfully....');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the category. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || !this.canDelete() || this.inUse() > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: 'Delete category',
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
    this.api.deleteCategory(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the category. Try again.", FORBIDDEN));
      },
    });
  }

  private focusFirstError(): void {
    const order: [Field, ElementRef<HTMLElement> | undefined][] = [
      ['MainCategoryCode', this.mainInput()],
      ['Name', this.nameInput()],
      ['Vat', this.vatInput()],
      ['ServiceCharge', this.serviceChargeInput()],
    ];
    const first = order.find(([field]) => this.form.controls[field].invalid);
    first?.[1]?.nativeElement.focus();
  }

  /** Legacy's choice: the first main category by name. */
  private defaultMainCategory(): string {
    return this.mainCategories()[0]?.Code ?? '';
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.rows) {
      return null;
    }
    return nameTaken(this.rows(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ MainCategoryCode: this.defaultMainCategory(), Name: '', Vat: '', ServiceCharge: '' });
    this.clearImage();
    this.submitted.set(false);
  }

  private clearImage(): void {
    this.imageRequest++;
    this.revokeStored();
    this.newImage.set(null);
    this.preview.set(null);
    this.imageError.set('');
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  private revokeStored(): void {
    if (this.storedUrl) {
      URL.revokeObjectURL(this.storedUrl);
      this.storedUrl = null;
    }
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
