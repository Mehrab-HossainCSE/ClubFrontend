import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { GlobalSetupApiService } from '../shared/global-setup-api.service';
import { ServiceChargeSetup } from '../shared/global-setup.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** ServiceCharge.ServiceName nvarchar(50); the percents are decimal(18,2). */
const NAME_MAX = 50;
/** The database refuses Dine In bills without a service charge and Take Away bills with one. */
const DINE_IN_ID = 1;
const TAKE_AWAY_ID = 2;

type Field = 'Name' | 'ChargePercent' | 'VatPercent';

/**
 * Service Charge: legacy frmServiceCharge (ServiceCharge), the service types an order is taken under.
 * Title, charge and VAT are all required, as legacy. Dine In keeps a charge above 0 and Take Away exactly 0,
 * and neither can be deleted; other types can be deleted while no bill uses them (with delete permission).
 */
@Component({
  selector: 'app-service-charge',
  imports: [ReactiveFormsModule, DecimalPipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './service-charge.component.html',
})
export class ServiceChargeComponent implements OnInit {
  private readonly api = inject(GlobalSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly charges = signal<ServiceChargeSetup[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The type being edited; null while adding a new one. */
  readonly editing = signal<ServiceChargeSetup | null>(null);
  readonly isFixedType = computed(() => {
    const id = this.editing()?.Id;
    return id === DINE_IN_ID || id === TAKE_AWAY_ID;
  });

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    ChargePercent: ['', [requiredText, percent2, (c: AbstractControl) => this.fixedCharge(c)]],
    VatPercent: ['', [requiredText, percent2]],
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
    this.api.getServiceCharges().subscribe({
      next: (data) => {
        this.charges.set(data.ServiceCharges ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the service types. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(charge: ServiceChargeSetup): void {
    this.editing.set(charge);
    this.form.reset({ Name: charge.Name, ChargePercent: String(charge.ChargePercent), VatPercent: String(charge.VatPercent) });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  /** A short note on what the database requires of the type being edited. */
  fixedNote(): string {
    switch (this.editing()?.Id) {
      case DINE_IN_ID:
        return 'Dine In bills need a service charge, so this type keeps a charge above 0 and can’t be deleted.';
      case TAKE_AWAY_ID:
        return 'Take Away bills have no service charge, so this type keeps a charge of 0 and can’t be deleted.';
      default:
        return '';
    }
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  errorMessage(field: Field): string {
    const control = this.form.controls[field];
    if (field === 'Name') {
      if (control.hasError('required')) return 'Enter the title.';
      if (control.hasError('duplicate')) return 'A service type with this title already exists.';
      return `Use ${NAME_MAX} characters or fewer.`;
    }
    if (control.hasError('required')) return field === 'ChargePercent' ? 'Enter the service charge percent.' : 'Enter the VAT percent.';
    if (control.hasError('percentMax')) return 'Enter 100 or less.';
    if (control.hasError('dineIn')) return 'Dine In needs a service charge above 0.';
    if (control.hasError('takeAway')) return 'Take Away must have a service charge of 0.';
    return 'Enter a number such as 5 or 7.5 (up to 2 decimals).';
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-service-charge form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveServiceCharge({
        Id: this.editing()?.Id ?? null,
        Name: v.Name.trim(),
        ChargePercent: Number(v.ChargePercent.trim()),
        VatPercent: Number(v.VatPercent.trim()),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the service type. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const charge = this.editing();
    if (!charge || this.isFixedType() || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${charge.Name}"?`, {
      title: 'Delete service type',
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
    this.api.deleteServiceCharge(charge.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the service type. Try again.", "You don't have permission to delete."));
      },
    });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.charges) {
      return null;
    }
    return nameTaken(this.charges(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  /** The trigger on bills: Dine In above 0, Take Away exactly 0. */
  private fixedCharge(control: AbstractControl): ValidationErrors | null {
    const id = this.editing?.()?.Id;
    const text = (control.value ?? '').toString().trim();
    if (text === '' || !/^\d+(\.\d{1,2})?$/.test(text)) {
      return null;
    }
    const value = Number(text);
    if (id === DINE_IN_ID && value === 0) return { dineIn: true };
    if (id === TAKE_AWAY_ID && value !== 0) return { takeAway: true };
    return null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', ChargePercent: '', VatPercent: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}

/** Empty (left to requiredText), or 0 to 100 with at most 2 decimals (decimal(18,2)). */
function percent2(control: AbstractControl): ValidationErrors | null {
  const text = (control.value ?? '').toString().trim();
  if (text === '') {
    return null;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return { percentFormat: true };
  }
  return Number(text) > 100 ? { percentMax: true } : null;
}
