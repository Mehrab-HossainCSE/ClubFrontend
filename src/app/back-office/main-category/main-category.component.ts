import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { CategorySetupApiService } from '../shared/category-setup-api.service';
import { MainCategory } from '../shared/category-setup.models';
import { IMAGE_ACCEPT, THUMB_HEIGHT, THUMB_WIDTH, makeThumbnail } from '../shared/setup-image';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** MainCategory.MainCategory_Name is nvarchar(100). */
const NAME_MAX = 100;

/**
 * Main Category: legacy MainCategoryUI ("Add Main Category"). The code ("M2") is given by the API on save, as legacy.
 * Legacy has no Delete, so neither does this page. An image is optional; choosing none keeps the stored one.
 * The API checks every rule again.
 */
@Component({
  selector: 'app-main-category',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './main-category.component.html',
})
export class MainCategoryComponent implements OnInit, OnDestroy {
  private readonly api = inject(CategorySetupApiService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly nameMax = NAME_MAX;
  readonly imageAccept = IMAGE_ACCEPT;
  readonly thumbWidth = THUMB_WIDTH;
  readonly thumbHeight = THUMB_HEIGHT;
  readonly rows = signal<MainCategory[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The main category being edited; null while adding a new one. */
  readonly editing = signal<MainCategory | null>(null);

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    AllowDiscount: [false],
  });

  /** The new image chosen (base64 JPEG), or null to keep the stored one. */
  readonly newImage = signal<string | null>(null);
  /** What the preview shows: the new image, else the stored one. */
  readonly preview = signal<string | null>(null);
  readonly imageError = signal('');
  readonly isReadingImage = signal(false);
  readonly hasImage = computed(() => !!this.preview());

  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  /** Object URL of the stored image shown, revoked when replaced. */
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
    this.api.getMainCategories().subscribe({
      next: (rows) => {
        this.rows.set(rows ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the main categories. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: MainCategory): void {
    this.editing.set(row);
    this.form.reset({ Name: row.Name.trim(), AllowDiscount: row.AllowDiscount });
    this.clearImage();
    this.clearStatus();
    if (row.HasImage) {
      const request = ++this.imageRequest;
      this.api.mainCategoryImage(row.Id).subscribe((url) => {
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

  /** Drops the newly chosen image; the stored one stays. */
  undoImage(): void {
    this.newImage.set(null);
    this.preview.set(this.storedUrl);
    this.imageError.set('');
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  hasError(): boolean {
    const control = this.form.controls.Name;
    return control.invalid && (control.touched || this.submitted());
  }

  nameMessage(): string {
    const control = this.form.controls.Name;
    if (control.hasError('required')) return 'Enter the main category name.';
    if (control.hasError('duplicate')) return 'A main category with this name already exists.';
    return `Use ${NAME_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isReadingImage()) {
      this.nameInput()?.nativeElement.focus();
      return;
    }
    const value = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveMainCategory({
        Id: this.editing()?.Id ?? null,
        Name: value.Name.trim(),
        AllowDiscount: value.AllowDiscount,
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
          this.error.set(apiErrorMessage(error, "Couldn't save the main category. Try again.", FORBIDDEN));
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
    this.form.reset({ Name: '', AllowDiscount: false });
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
