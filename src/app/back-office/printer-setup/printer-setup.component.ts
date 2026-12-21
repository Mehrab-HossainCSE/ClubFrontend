import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { requiredText } from '../shared/setup-validators';
import { AreaPrinter } from '../shared/back-office.models';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Area.PrinterName is nvarchar(500). */
const PRINTER_MAX = 500;

/**
 * Printer Setup: legacy PrinterManagement (Area.PrinterName). Every area needs a printer, as legacy;
 * legacy's form reached the first three areas, this lists them all. The API checks the same rules again.
 */
@Component({
  selector: 'app-printer-setup',
  imports: [ReactiveFormsModule],
  templateUrl: './printer-setup.component.html',
})
export class PrinterSetupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);

  readonly printerMax = PRINTER_MAX;
  readonly areas = signal<AreaPrinter[]>([]);
  readonly printerNames = signal<string[]>([]);
  /** One printer field per area, in the order of areas(). */
  readonly printers: FormArray<FormControl<string>> = this.fb.nonNullable.array<string>([]);
  readonly form = this.fb.group({ printers: this.printers });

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
    this.api.getPrinterSetup().subscribe({
      next: (data) => {
        const areas = data.Areas ?? [];
        this.areas.set(areas);
        this.printerNames.set(data.PrinterNames ?? []);
        this.printers.clear();
        for (const a of areas) {
          this.printers.push(this.fb.nonNullable.control(a.PrinterName ?? '', [requiredText, Validators.maxLength(PRINTER_MAX)]));
        }
        this.submitted.set(false);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the areas. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  hasError(index: number): boolean {
    const control = this.printers.at(index);
    return control.invalid && (control.touched || this.submitted());
  }

  printerMessage(index: number): string {
    return this.printers.at(index).hasError('required') ? 'Enter the printer name.' : `Use ${PRINTER_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      setTimeout(() => (document.querySelector('app-printer-setup .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const request = {
      Areas: this.areas().map((a, i) => ({ AreaId: a.AreaId, PrinterName: this.printers.at(i).value.trim() })),
    };
    this.isSaving.set(true);
    this.api.savePrinterSetup(request).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.submitted.set(false);
        this.form.markAsPristine();
        this.message.set(result.Messages?.[0] ?? 'Saved Successfully...');
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the printers. Try again.", FORBIDDEN));
      },
    });
  }
}
