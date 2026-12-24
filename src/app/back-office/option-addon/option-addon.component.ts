import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { OptionAddon, OptionAddonKind, SetupOption } from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limits as the API (OptionAddonRules). */
const PRICE_MAX = 10_000_000;
const SHOT_VALUE_MAX = 10_000;
const PERCENT_MAX = 100;
const PROFIT_MAX = 1_000;
const DECIMAL_PATTERN = /^\d+(\.\d{1,2})?$/;

type Field = 'Name' | 'NameInvoice' | 'KitchenId' | 'Price' | 'HhPrice' | 'ShotValue' | 'VatPercent' | 'SdPercent' | 'ProfitPercent';

interface PageInfo {
  heading: string;
  /** "Option" / "Add-on", for the form heading and messages. */
  noun: string;
  nounLower: string;
  listHeading: string;
  /** Options.OptionsName nvarchar(250), AddonsSetup.AddonsName nvarchar(350). */
  nameMax: number;
  /** Name 2, HH price and shot value: the option form has them, the add-on form does not. */
  isOption: boolean;
}

const PAGES: Record<OptionAddonKind, PageInfo> = {
  OptionSetup: { heading: 'Option', noun: 'Option', nounLower: 'option', listHeading: 'Options', nameMax: 250, isOption: true },
  AddonsSetup: { heading: 'Addons', noun: 'Add-on', nounLower: 'add-on', listHeading: 'Add-ons', nameMax: 350, isOption: false },
};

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

/** A number as the form's text; 0 shows as empty for the optional amounts, as they save empty as 0. */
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
 * Option (legacy frmOptionsManagement) and Addons (legacy frmAddonsSetup): one page for both (route data.kind).
 * Required: name, kitchen and price; empty HH price, shot value, VAT, SD and profit save as 0. Names are unique,
 * as legacy. Delete shows only with the delete permission, as legacy; the API refuses a record still in use.
 */
@Component({
  selector: 'app-option-addon',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './option-addon.component.html',
})
export class OptionAddonComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly kind: OptionAddonKind = (inject(ActivatedRoute).snapshot.data['kind'] as OptionAddonKind) ?? 'OptionSetup';
  readonly page = PAGES[this.kind];

  readonly rows = signal<OptionAddon[]>([]);
  readonly kitchens = signal<SetupOption[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  /** Legacy searched the name, or the exact code. */
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const rows = this.rows();
    if (!term) {
      return rows;
    }
    return rows.filter((r) => [r.Name, r.NameInvoice, r.Id, r.KitchenName].some((v) => (v ?? '').toLowerCase().includes(term)));
  });

  /** The row being edited; null while adding a new one. */
  readonly editing = signal<OptionAddon | null>(null);

  readonly form = this.fb.group({
    Name: this.fb.nonNullable.control('', [
      requiredText,
      Validators.maxLength(this.page.nameMax),
      (c: AbstractControl) => this.nameUnique(c),
    ]),
    NameInvoice: this.fb.nonNullable.control('', [Validators.maxLength(250)]),
    KitchenId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.kitchenInList(c)]),
    Price: this.fb.nonNullable.control('', [requiredText, amount(PRICE_MAX)]),
    HhPrice: this.fb.nonNullable.control('', [amount(PRICE_MAX)]),
    ShotValue: this.fb.nonNullable.control('', [amount(SHOT_VALUE_MAX)]),
    VatPercent: this.fb.nonNullable.control('', [amount(PERCENT_MAX)]),
    SdPercent: this.fb.nonNullable.control('', [amount(PERCENT_MAX)]),
    ProfitPercent: this.fb.nonNullable.control('', [amount(PROFIT_MAX)]),
    IsInventory: this.fb.nonNullable.control(false),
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
    this.api.getOptionAddons(this.kind).subscribe({
      next: (data) => {
        this.rows.set(data.Rows ?? []);
        this.kitchens.set(data.Kitchens ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.isLoading.set(false);
        this.form.controls.KitchenId.updateValueAndValidity();
        this.form.controls.Name.updateValueAndValidity();
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, `Couldn't load the ${this.page.listHeading.toLowerCase()}. Try again.`, FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  edit(row: OptionAddon): void {
    this.editing.set(row);
    this.form.reset({
      Name: row.Name.trim(),
      NameInvoice: (row.NameInvoice ?? '').trim(),
      KitchenId: row.KitchenId ?? null,
      Price: text(row.Price),
      HhPrice: text(row.HhPrice, true),
      ShotValue: text(row.ShotValue, true),
      VatPercent: text(row.VatPercent, true),
      SdPercent: text(row.SdPercent, true),
      ProfitPercent: text(row.ProfitPercent, true),
      IsInventory: row.IsInventory,
    });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new one. */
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
        if (control.hasError('required')) return `Enter the ${this.page.nounLower} name.`;
        if (control.hasError('taken')) return `Another ${this.page.nounLower} already has this name.`;
        return `Use ${this.page.nameMax} characters or fewer.`;
      case 'NameInvoice':
        return 'Use 250 characters or fewer.';
      case 'KitchenId':
        return control.hasError('required') ? 'Choose the kitchen.' : 'This kitchen no longer exists. Choose another.';
      case 'Price':
        return this.amountMessage(control, 'the price', PRICE_MAX);
      case 'HhPrice':
        return this.amountMessage(control, 'the HH price', PRICE_MAX);
      case 'ShotValue':
        return this.amountMessage(control, 'the shot value', SHOT_VALUE_MAX);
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
      setTimeout(() => (document.querySelector('app-option-addon form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const editing = this.editing();
    const isOption = this.page.isOption;
    this.isSaving.set(true);
    this.api
      .saveOptionAddon(this.kind, {
        Id: editing?.Id ?? null,
        Name: v.Name.trim(),
        NameInvoice: isOption ? v.NameInvoice.trim() : '',
        KitchenId: v.KitchenId,
        Price: Number(v.Price.trim()),
        HhPrice: isOption ? optionalNumber(v.HhPrice) : null,
        ShotValue: isOption ? optionalNumber(v.ShotValue) : null,
        VatPercent: optionalNumber(v.VatPercent),
        SdPercent: optionalNumber(v.SdPercent),
        ProfitPercent: optionalNumber(v.ProfitPercent),
        IsInventory: v.IsInventory,
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Data Successfully Saved');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, `Couldn't save the ${this.page.nounLower}. Try again.`, FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || !this.canDelete() || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: `Delete ${this.page.nounLower}`,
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
    this.api.deleteOptionAddon(this.kind, row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, `Couldn't delete the ${this.page.nounLower}. Try again.`, FORBIDDEN));
      },
    });
  }

  private amountMessage(control: AbstractControl, label: string, max: number): string {
    if (control.hasError('required')) return `Enter ${label}.`;
    if (control.hasError('number')) return 'Enter a number such as 120 or 120.50 (up to 2 decimals).';
    return `Enter ${max.toLocaleString('en-US')} or less.`;
  }

  /** Names are unique (trimmed, any case), as the API checks. */
  private nameUnique(control: AbstractControl): ValidationErrors | null {
    const wanted = (control.value ?? '').toString().trim().toLowerCase();
    if (!wanted || !this.rows) {
      return null;
    }
    const exceptId = this.editing?.()?.Id;
    return this.rows().some((r) => r.Id !== exceptId && r.Name.trim().toLowerCase() === wanted) ? { taken: true } : null;
  }

  /** A chosen kitchen must still be listed (an edited row may point at a deleted one). */
  private kitchenInList(control: AbstractControl): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !this.kitchens || this.isLoading?.()) {
      return null;
    }
    return this.kitchens().some((k) => k.Id === id) ? null : { missing: true };
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      Name: '',
      NameInvoice: '',
      KitchenId: null,
      Price: '',
      HhPrice: '',
      ShotValue: '',
      VatPercent: '',
      SdPercent: '',
      ProfitPercent: '',
      IsInventory: false,
    });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
