import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { SetupOption } from '../shared/back-office.models';
import { ItemSetupApiService } from '../shared/item-setup-api.service';
import { NonSalebleItem } from '../shared/item-setup.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** NonSalebleInventory.ItemName nvarchar(50). */
const NAME_MAX = 50;
/** Same limit as the API (NonSalebleItemRules.CostMax). */
const COST_MAX = 10_000_000;
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

type Field = 'Name' | 'CategoryId' | 'CostValue';

/** A cost typed as text: a number with at most 2 decimals, from 0 to COST_MAX. Error keys: number, max. */
function cost(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '').toString().trim();
  if (value === '') return null;
  if (!DECIMAL_PATTERN.test(value)) return { number: true };
  return Number(value) > COST_MAX ? { max: true } : null;
}

/**
 * Non Saleble Item: legacy frmNonSalebleInventory. Things the club keeps but does not sell (plates, blenders...).
 * Required: item name and category, as legacy, and the cost price (legacy crashed without one). Names are unique.
 * Delete shows only with the delete permission, as legacy; the API refuses an item with purchases, damages or stock.
 */
@Component({
  selector: 'app-non-saleble-item',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './non-saleble-item.component.html',
})
export class NonSalebleItemComponent implements OnInit {
  private readonly api = inject(ItemSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly items = signal<NonSalebleItem[]>([]);
  readonly categories = signal<SetupOption[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const rows = this.items();
    if (!term) {
      return rows;
    }
    return rows.filter((r) => [r.Name, r.CategoryName].some((v) => (v ?? '').toLowerCase().includes(term)));
  });

  /** The item being edited; null while adding a new one. */
  readonly editing = signal<NonSalebleItem | null>(null);

  readonly form = this.fb.group({
    Name: this.fb.nonNullable.control('', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.nameUnique(c)]),
    CategoryId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.categoryInList(c)]),
    CostValue: this.fb.nonNullable.control('', [requiredText, cost]),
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
    this.api.getNonSalebleItems().subscribe({
      next: (data) => {
        this.items.set(data.Items ?? []);
        this.categories.set(data.Categories ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.isLoading.set(false);
        this.form.controls.CategoryId.updateValueAndValidity();
        this.form.controls.Name.updateValueAndValidity();
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the items. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  edit(row: NonSalebleItem): void {
    this.editing.set(row);
    this.form.reset({
      Name: row.Name.trim(),
      CategoryId: row.CategoryId > 0 ? row.CategoryId : null,
      CostValue: String(row.CostValue ?? ''),
    });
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

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'Name':
        if (control.hasError('required')) return 'Enter the item name.';
        if (control.hasError('taken')) return 'An item with this name already exists.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'CategoryId':
        return control.hasError('required') ? 'Choose the category.' : 'This category no longer exists. Choose another.';
      case 'CostValue':
        if (control.hasError('required')) return 'Enter the cost price.';
        if (control.hasError('number')) return 'Enter a number such as 120 or 120.50 (up to 2 decimals).';
        return `Enter ${COST_MAX.toLocaleString('en-US')} or less.`;
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-non-saleble-item form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const editing = this.editing();
    this.isSaving.set(true);
    this.api
      .saveNonSalebleItem({
        Id: editing?.Id ?? null,
        Name: v.Name.trim(),
        CategoryId: v.CategoryId,
        CostValue: Number(v.CostValue.trim()),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? (editing ? 'Updated Successfully' : 'Saved Successfully'));
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the item. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || !this.canDelete() || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: 'Delete item',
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
    this.api.deleteNonSalebleItem(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Item Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the item. Try again.", FORBIDDEN));
      },
    });
  }

  /** Names are unique (trimmed, any case), as the API checks. */
  private nameUnique(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').toString().trim().toLowerCase();
    if (!name || !this.items) {
      return null;
    }
    const exceptId = this.editing?.()?.Id;
    return this.items().some((r) => r.Id !== exceptId && r.Name.trim().toLowerCase() === name) ? { taken: true } : null;
  }

  private categoryInList(control: AbstractControl): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !this.categories || this.isLoading?.()) {
      return null;
    }
    return this.categories().some((c) => c.Id === id) ? null : { missing: true };
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', CategoryId: null, CostValue: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
