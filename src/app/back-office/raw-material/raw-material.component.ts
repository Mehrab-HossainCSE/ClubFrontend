import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { RawMaterial, SetupOption } from '../shared/back-office.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** RawMeterial.Name is nvarchar(80). */
const NAME_MAX = 80;
/** Same limits as the API (RawMaterialRules). */
const AMOUNT_MAX = 10_000_000;
const RATE_MAX = 1_000_000;
const DECIMAL_PATTERN = /^\d+(\.\d{1,4})?$/;

type Field = 'GroupId' | 'Name' | 'UnitTypeId' | 'Cpu' | 'Rol' | 'ConversionRate' | 'RecipeUnitTypeId';

/**
 * An amount typed as text: a number with at most 4 decimals, from 0 (or above 0) to max.
 * Error keys: number, max, zero. Empty passes (pair with requiredText).
 */
function amount(max: number, allowZero: boolean): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value ?? '').toString().trim();
    if (value === '') return null;
    if (!DECIMAL_PATTERN.test(value)) return { number: true };
    const n = Number(value);
    if (n > max) return { max: true };
    return !allowZero && n === 0 ? { zero: true } : null;
  };
}

/** A number as the form's text (no trailing zeros). */
function text(value: number | null | undefined): string {
  return value == null ? '' : String(value);
}

/** Legacy's recipe CPU: CPU / conversion rate, to 4 decimals; 0 until both are numbers above 0. */
function recipeCpu(cpu: string, rate: string): number {
  const c = Number((cpu ?? '').trim());
  const r = Number((rate ?? '').trim());
  if (!DECIMAL_PATTERN.test((cpu ?? '').trim()) || !DECIMAL_PATTERN.test((rate ?? '').trim()) || r <= 0) {
    return 0;
  }
  return Math.round((c / r) * 10_000) / 10_000;
}

/**
 * Raw Material: legacy FrmRawMeterialEntry. Required as legacy: group, unit, name, reorder level, cost per unit,
 * conversion rate (legacy refused a recipe CPU of 0) and recipe unit. Recipe CPU = CPU / conversion rate, shown
 * as it is typed and worked out again by the API. The conversion rate can't be changed once saved (legacy locks it).
 * Opening a row fills the cost with the latest receiving's CPU when there is one, as legacy did.
 * Delete is open to every user of the page, as legacy; the API refuses a raw material that records refer to.
 */
@Component({
  selector: 'app-raw-material',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './raw-material.component.html',
})
export class RawMaterialComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly rawMaterials = signal<RawMaterial[]>([]);
  readonly groups = signal<SetupOption[]>([]);
  readonly units = signal<SetupOption[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const rows = this.rawMaterials();
    if (!term) {
      return rows;
    }
    return rows.filter((r) => [r.Name, r.GroupName, r.UnitName, r.RecipeUnitName].some((v) => (v ?? '').toLowerCase().includes(term)));
  });

  /** The raw material being edited; null while adding a new one. */
  readonly editing = signal<RawMaterial | null>(null);

  readonly form = this.fb.group({
    GroupId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.groups)]),
    Name: this.fb.nonNullable.control('', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]),
    UnitTypeId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.units)]),
    Cpu: this.fb.nonNullable.control('', [requiredText, amount(AMOUNT_MAX, false)]),
    Rol: this.fb.nonNullable.control('', [requiredText, amount(AMOUNT_MAX, true)]),
    ConversionRate: this.fb.nonNullable.control('', [requiredText, amount(RATE_MAX, false)]),
    RecipeUnitTypeId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.inList(c, this.units)]),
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
    this.api.getRawMaterials().subscribe({
      next: (data) => {
        this.rawMaterials.set(data.RawMaterials ?? []);
        this.groups.set(data.Groups ?? []);
        this.units.set(data.Units ?? []);
        this.form.controls.GroupId.updateValueAndValidity();
        this.form.controls.UnitTypeId.updateValueAndValidity();
        this.form.controls.RecipeUnitTypeId.updateValueAndValidity();
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the raw materials. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  edit(row: RawMaterial): void {
    this.editing.set(row);
    this.form.reset({
      GroupId: row.GroupId || null,
      Name: row.Name.trim(),
      UnitTypeId: row.UnitTypeId || null,
      Cpu: text(row.LastPurchaseCpu ?? row.Cpu),
      Rol: text(row.Rol),
      ConversionRate: text(row.ConversionRate),
      RecipeUnitTypeId: row.RecipeUnitTypeId || null,
    });
    // Legacy locks the conversion rate once saved: recipes and stock are kept in recipe units.
    this.form.controls.ConversionRate.disable();
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  /** Back to adding a new raw material. */
  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  /** CPU / conversion rate, as it will be saved. */
  recipeCpu(): number {
    const v = this.form.getRawValue();
    return recipeCpu(v.Cpu, v.ConversionRate);
  }

  /** True when the cost field holds the last receiving's CPU and that differs from the stored CPU. */
  showsLastPurchase(): boolean {
    const row = this.editing();
    return !!row && row.LastPurchaseCpu != null && row.LastPurchaseCpu !== row.Cpu;
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'GroupId':
        return control.hasError('required') ? 'Choose the group.' : 'This group no longer exists. Choose another.';
      case 'UnitTypeId':
        return control.hasError('required') ? 'Choose the unit.' : 'This unit no longer exists. Choose another.';
      case 'RecipeUnitTypeId':
        return control.hasError('required') ? 'Choose the recipe unit.' : 'This unit no longer exists. Choose another.';
      case 'Name':
        if (control.hasError('required')) return 'Enter the name.';
        if (control.hasError('duplicate')) return 'A raw material with this name already exists.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'Cpu':
        return this.amountMessage(control, 'the cost per unit', AMOUNT_MAX);
      case 'Rol':
        return this.amountMessage(control, 'the reorder level', AMOUNT_MAX);
      case 'ConversionRate':
        return this.amountMessage(control, 'the conversion rate', RATE_MAX);
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-raw-material form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const editing = this.editing();
    this.isSaving.set(true);
    this.api
      .saveRawMaterial({
        Id: editing?.Id ?? null,
        GroupId: v.GroupId,
        UnitTypeId: v.UnitTypeId,
        Name: v.Name.trim(),
        Rol: Number(v.Rol.trim()),
        Cpu: Number(v.Cpu.trim()),
        ConversionRate: editing ? null : Number(v.ConversionRate.trim()),
        RecipeUnitTypeId: v.RecipeUnitTypeId,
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
          this.error.set(apiErrorMessage(error, "Couldn't save the raw material. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: 'Delete raw material',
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
    this.api.deleteRawMaterial(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the raw material. Try again.", FORBIDDEN));
      },
    });
  }

  private amountMessage(control: AbstractControl, label: string, max: number): string {
    if (control.hasError('required')) return `Enter ${label}.`;
    if (control.hasError('number')) return 'Enter a number such as 12 or 12.5 (up to 4 decimals).';
    if (control.hasError('zero')) return 'Enter more than 0.';
    return `Enter ${max.toLocaleString('en-US')} or less.`;
  }

  /** Same as the API: trimmed, any case, other than the raw material being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.rawMaterials) {
      return null;
    }
    return nameTaken(this.rawMaterials(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  /** A chosen id must still be one of the options (an edited row may point at a deleted group or unit). */
  private inList(control: AbstractControl, options: (() => SetupOption[]) | undefined): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !options || this.isLoading?.()) {
      return null;
    }
    return options().some((o) => o.Id === id) ? null : { missing: true };
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({
      GroupId: null,
      Name: '',
      UnitTypeId: null,
      Cpu: '',
      Rol: '',
      ConversionRate: '',
      RecipeUnitTypeId: null,
    });
    this.form.controls.ConversionRate.enable();
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
