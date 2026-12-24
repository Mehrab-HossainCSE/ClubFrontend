import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { Item, ItemCategoryOption, SetupOption } from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Items.Item_name varchar(200), Item_name_invoice nvarchar(200). */
const NAME_MAX = 200;
/** Same as the kitchen printer name. */
const PRINTER_MAX = 255;
/** Same limits as the API (ItemRules). */
const PRICE_MAX = 10_000_000;
const PERCENT_MAX = 100;
const PROFIT_MAX = 1_000;
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;
/**
 * What Items.Item_name (varchar, Windows-1252) can store: printable Latin-1 and the extra Windows-1252 marks.
 * Anything else would be saved as "?".
 */
const ITEM_NAME_PATTERN = /^[\x20-\x7E -ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

type Field =
  | 'CategoryId'
  | 'Name'
  | 'NameInvoice'
  | 'RegularPrice'
  | 'HhPrice'
  | 'KitchenId'
  | 'VatPercent'
  | 'SdPercent'
  | 'ProfitPercent'
  | 'BrandId'
  | 'PrinterName';

/** The Yes/No flags, in the legacy form's order, with their labels. */
const FLAGS = [
  { key: 'IsDiscountApplicable', label: 'Discount available', id: 'item-disc' },
  { key: 'IsOptionsAvailable', label: 'Options available', id: 'item-options' },
  { key: 'IsInventory', label: 'Inventory available', id: 'item-inventory' },
  { key: 'IsHhApplicable', label: 'HH applicable', id: 'item-hh' },
  { key: 'IsActive', label: 'Active', id: 'item-active' },
  { key: 'IsPreProduction', label: 'Pre-production item', id: 'item-pre' },
] as const;

/**
 * An amount typed as text: a number with at most 2 decimals (decimal(18,2)), from 0 to max.
 * Error keys: number, max. Empty passes (pair with requiredText where it is required).
 */
function amount(max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value ?? '').toString().trim();
    if (value === '') return null;
    if (!DECIMAL_PATTERN.test(value)) return { number: true };
    return Number(value) > max ? { max: true } : null;
  };
}

/** Item name characters the varchar column keeps. Error key: charset. */
function itemNameCharset(control: AbstractControl): ValidationErrors | null {
  return ITEM_NAME_PATTERN.test((control.value ?? '').toString()) ? null : { charset: true };
}

/** A number as the form's text; 0 shows as empty for the optional amounts, as legacy saved empty as 0. */
function text(value: number | null | undefined, emptyWhenZero = false): string {
  if (value == null || (emptyWhenZero && value === 0)) return '';
  return String(value);
}

/** The number to send for an optional amount: null when empty (the API saves 0). */
function optionalNumber(value: string): number | null {
  const t = (value ?? '').trim();
  return t === '' ? null : Number(t);
}

/**
 * Item: legacy ItemCreateUI ("Item Management"). Required as legacy: category, kitchen, item name and regular
 * price, and the item printer when item-wise printers are on (the field is hidden otherwise, as legacy).
 * Empty HH price, VAT, SD and profit save as 0. Names may repeat, as legacy. Delete shows only with the delete
 * permission, as legacy; the API refuses an item that sales, recipes, options or other records refer to.
 */
@Component({
  selector: 'app-item',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './item.component.html',
})
export class ItemComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly printerMax = PRINTER_MAX;
  readonly flags = FLAGS;
  readonly items = signal<Item[]>([]);
  readonly categories = signal<ItemCategoryOption[]>([]);
  readonly kitchens = signal<SetupOption[]>([]);
  readonly brands = signal<SetupOption[]>([]);
  readonly printerNames = signal<string[]>([]);
  readonly itemWisePrinter = signal(false);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  /** Legacy searched item and category names. */
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const rows = this.items();
    if (!term) {
      return rows;
    }
    return rows.filter((r) => [r.Name, r.NameInvoice, r.CategoryName, r.ItemId].some((v) => (v ?? '').toLowerCase().includes(term)));
  });

  /** The item being edited; null while adding a new one. */
  readonly editing = signal<Item | null>(null);

  readonly form = this.fb.group({
    CategoryId: this.fb.control<string | null>(null, [Validators.required, (c: AbstractControl) => this.categoryInList(c)]),
    Name: this.fb.nonNullable.control('', [requiredText, Validators.maxLength(NAME_MAX), itemNameCharset]),
    NameInvoice: this.fb.nonNullable.control('', [Validators.maxLength(NAME_MAX)]),
    RegularPrice: this.fb.nonNullable.control('', [requiredText, amount(PRICE_MAX)]),
    HhPrice: this.fb.nonNullable.control('', [amount(PRICE_MAX)]),
    KitchenId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.kitchens)]),
    VatPercent: this.fb.nonNullable.control('', [amount(PERCENT_MAX)]),
    SdPercent: this.fb.nonNullable.control('', [amount(PERCENT_MAX)]),
    ProfitPercent: this.fb.nonNullable.control('', [amount(PROFIT_MAX)]),
    BrandId: this.fb.control<number | null>(0, [Validators.required, (c: AbstractControl) => this.inList(c, this.brands)]),
    PrinterName: this.fb.nonNullable.control('', [Validators.maxLength(PRINTER_MAX), (c: AbstractControl) => this.printerRequired(c)]),
    IsDiscountApplicable: this.fb.nonNullable.control(false),
    IsOptionsAvailable: this.fb.nonNullable.control(false),
    IsInventory: this.fb.nonNullable.control(false),
    IsHhApplicable: this.fb.nonNullable.control(false),
    IsActive: this.fb.nonNullable.control(true),
    IsPreProduction: this.fb.nonNullable.control(false),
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
    this.api.getItems().subscribe({
      next: (data) => {
        this.items.set(data.Items ?? []);
        this.categories.set(data.Categories ?? []);
        this.kitchens.set(data.Kitchens ?? []);
        this.brands.set(data.Brands ?? []);
        this.printerNames.set(data.PrinterNames ?? []);
        this.itemWisePrinter.set(!!data.ItemWisePrinter);
        this.canDelete.set(!!data.CanDelete);
        this.isLoading.set(false);
        for (const name of ['CategoryId', 'KitchenId', 'BrandId', 'PrinterName'] as const) {
          this.form.controls[name].updateValueAndValidity();
        }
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

  edit(row: Item): void {
    this.editing.set(row);
    this.form.reset({
      CategoryId: row.CategoryId || null,
      Name: row.Name.trim(),
      NameInvoice: (row.NameInvoice ?? '').trim(),
      RegularPrice: text(row.RegularPrice),
      HhPrice: text(row.HhPrice, true),
      KitchenId: row.KitchenId ?? null,
      VatPercent: text(row.VatPercent, true),
      SdPercent: text(row.SdPercent, true),
      ProfitPercent: text(row.ProfitPercent, true),
      BrandId: row.BrandId ?? 0,
      PrinterName: (row.PrinterName ?? '').trim(),
      IsDiscountApplicable: row.IsDiscountApplicable,
      IsOptionsAvailable: row.IsOptionsAvailable,
      IsInventory: row.IsInventory,
      IsHhApplicable: row.IsHhApplicable,
      IsActive: row.IsActive,
      IsPreProduction: row.IsPreProduction,
    });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new item. */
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
      case 'CategoryId':
        return control.hasError('required') ? 'Choose the category.' : 'This category no longer exists. Choose another.';
      case 'KitchenId':
        return control.hasError('required') ? 'Choose the kitchen.' : 'This kitchen no longer exists. Choose another.';
      case 'BrandId':
        return control.hasError('required') ? 'Choose the brand.' : 'This brand no longer exists. Choose another.';
      case 'Name':
        if (control.hasError('required')) return 'Enter the item name.';
        if (control.hasError('charset')) return 'Use English letters, numbers and common symbols. Other scripts go in Item name 2.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'NameInvoice':
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'PrinterName':
        return control.hasError('required') ? 'Enter the item printer.' : `Use ${PRINTER_MAX} characters or fewer.`;
      case 'RegularPrice':
        return this.amountMessage(control, 'the regular price', PRICE_MAX);
      case 'HhPrice':
        return this.amountMessage(control, 'the HH price', PRICE_MAX);
      case 'VatPercent':
        return this.amountMessage(control, 'the VAT', PERCENT_MAX);
      case 'SdPercent':
        return this.amountMessage(control, 'the SD', PERCENT_MAX);
      case 'ProfitPercent':
        return this.amountMessage(control, 'the profit percent', PROFIT_MAX);
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-item form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const editing = this.editing();
    this.isSaving.set(true);
    this.api
      .saveItem({
        Id: editing?.Id ?? null,
        CategoryId: v.CategoryId,
        KitchenId: v.KitchenId,
        Name: v.Name.trim(),
        NameInvoice: v.NameInvoice.trim(),
        RegularPrice: Number(v.RegularPrice.trim()),
        HhPrice: optionalNumber(v.HhPrice),
        VatPercent: optionalNumber(v.VatPercent),
        SdPercent: optionalNumber(v.SdPercent),
        ProfitPercent: optionalNumber(v.ProfitPercent),
        BrandId: v.BrandId,
        PrinterName: this.itemWisePrinter() ? v.PrinterName.trim() : '',
        IsDiscountApplicable: v.IsDiscountApplicable,
        IsOptionsAvailable: v.IsOptionsAvailable,
        IsInventory: v.IsInventory,
        IsHhApplicable: v.IsHhApplicable,
        IsActive: v.IsActive,
        IsPreProduction: v.IsPreProduction,
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? (editing ? 'Item is Updated' : 'Item is inserted'));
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
    this.api.deleteItem(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the item. Try again.", FORBIDDEN));
      },
    });
  }

  private amountMessage(control: AbstractControl, label: string, max: number): string {
    if (control.hasError('required')) return `Enter ${label}.`;
    if (control.hasError('number')) return 'Enter a number such as 120 or 120.50 (up to 2 decimals).';
    return `Enter ${max.toLocaleString('en-US')} or less.`;
  }

  /** Required only while item-wise printers are on (legacy hides the field otherwise). */
  private printerRequired(control: AbstractControl): ValidationErrors | null {
    if (!this.itemWisePrinter?.()) {
      return null;
    }
    return (control.value ?? '').toString().trim() === '' ? { required: true } : null;
  }

  /** A chosen id must still be one of the options (an edited row may point at a deleted kitchen or brand). */
  private inList(control: AbstractControl, options: (() => SetupOption[]) | undefined): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !options || this.isLoading?.()) {
      return null;
    }
    return options().some((o) => o.Id === id) ? null : { missing: true };
  }

  private categoryInList(control: AbstractControl): ValidationErrors | null {
    const id = control.value as string | null;
    if (id == null || !this.categories || this.isLoading?.()) {
      return null;
    }
    return this.categories().some((c) => c.Id === id) ? null : { missing: true };
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      CategoryId: null,
      Name: '',
      NameInvoice: '',
      RegularPrice: '',
      HhPrice: '',
      KitchenId: null,
      VatPercent: '',
      SdPercent: '',
      ProfitPercent: '',
      BrandId: 0,
      PrinterName: '',
      IsDiscountApplicable: false,
      IsOptionsAvailable: false,
      IsInventory: false,
      IsHhApplicable: false,
      IsActive: true,
      IsPreProduction: false,
    });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
