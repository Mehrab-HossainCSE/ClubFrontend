import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';

const FORBIDDEN = 'Your account does not have access to this page.';
const VAT_MAX = 100;

/**
 * VAT Setup: legacy FrmVATSetup (GlobalSetup.VATPrcnt). A number from 0 to 100 with at most 4 decimals,
 * the money column's precision. The API checks the same rules again.
 */
@Component({
  selector: 'app-vat-setup',
  imports: [ReactiveFormsModule],
  templateUrl: './vat-setup.component.html',
})
export class VatSetupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);

  readonly form = this.fb.nonNullable.group({
    VatPercent: ['', [Validators.required, Validators.pattern(/^\s*\d+(\.\d{1,4})?\s*$/), Validators.max(VAT_MAX)]],
  });
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getVatSetup().subscribe({
      next: (data) => {
        // Shown with 4 decimals, as legacy.
        this.form.reset({ VatPercent: (data.VatPercent ?? 0).toFixed(4) });
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the VAT percent. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  hasError(): boolean {
    const control = this.form.controls.VatPercent;
    return control.invalid && (control.touched || this.submitted());
  }

  vatMessage(): string {
    const control = this.form.controls.VatPercent;
    if (control.hasError('required')) return 'Enter the VAT percent.';
    if (control.hasError('pattern')) return 'Enter a number such as 15 or 7.5 (up to 4 decimals).';
    return `Enter ${VAT_MAX} or less.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      return;
    }
    const vat = Number(this.form.getRawValue().VatPercent.trim());
    this.isSaving.set(true);
    this.api.saveVatSetup({ VatPercent: vat }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.form.reset({ VatPercent: vat.toFixed(4) });
        this.submitted.set(false);
        this.message.set(result.Messages?.[0] ?? 'VAT Percent Set');
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the VAT percent. Try again.", FORBIDDEN));
      },
    });
  }
}
