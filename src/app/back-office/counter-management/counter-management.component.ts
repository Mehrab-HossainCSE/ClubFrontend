import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { Counter } from '../shared/back-office.models';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** The API's range for invoice print copies (the largest value in use is 100). */
const MAX_COPIES = 100;

/** ':', '-', '.' and spaces are allowed while typing; the API stores the 12 hex digits in upper case. */
function normalizeMac(value: string): string {
  return (value ?? '').replace(/[\s:.\-]/g, '').toUpperCase();
}

function macAddress(control: AbstractControl): ValidationErrors | null {
  const mac = normalizeMac(control.value);
  return mac === '' || /^[0-9A-F]{12}$/.test(mac) ? null : { mac: true };
}

/**
 * Counter Management: legacy FrmCounterManagement (CounterList). New counters get the next id;
 * a counter is edited from the list. There is no delete, as legacy. The API checks the same rules again.
 */
@Component({
  selector: 'app-counter-management',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './counter-management.component.html',
})
export class CounterManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);
  private readonly macInput = viewChild<ElementRef<HTMLInputElement>>('macInput');

  readonly maxCopies = MAX_COPIES;

  readonly counters = signal<Counter[]>([]);
  readonly nextCounterId = signal('');
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The counter being edited; null while adding a new one. */
  readonly editingId = signal<string | null>(null);
  readonly form = this.fb.nonNullable.group({
    MacAddress: ['', [Validators.required, macAddress]],
    // Empty is allowed: the API saves it as 1, as legacy.
    InvoicePrintCopy: ['', [Validators.pattern(/^\d+$/), Validators.min(1), Validators.max(MAX_COPIES)]],
  });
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
    this.api.getCounters().subscribe({
      next: (data) => {
        this.counters.set(data.Counters ?? []);
        this.nextCounterId.set(data.NextCounterId ?? '');
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the counters. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(counter: Counter): void {
    this.editingId.set(counter.CounterId);
    this.form.reset({
      MacAddress: counter.MacAddress,
      InvoicePrintCopy: counter.InvoicePrintCopy == null ? '' : String(counter.InvoicePrintCopy),
    });
    this.clearStatus();
    this.macInput()?.nativeElement.focus();
  }

  /** Back to adding a new counter. */
  cancelEdit(): void {
    this.editingId.set(null);
    this.form.reset({ MacAddress: '', InvoicePrintCopy: '' });
    this.clearStatus();
  }

  hasError(field: 'MacAddress' | 'InvoicePrintCopy'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  macMessage(): string {
    return this.form.controls.MacAddress.hasError('required')
      ? 'Enter the MAC address.'
      : 'Enter 12 characters, 0–9 and A–F (dashes or colons are fine).';
  }

  copiesMessage(): string {
    return this.form.controls.InvoicePrintCopy.hasError('pattern')
      ? 'Enter a whole number.'
      : `Enter a number from 1 to ${MAX_COPIES}.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      this.macInput()?.nativeElement.focus();
      return;
    }
    const v = this.form.getRawValue();
    const copies = v.InvoicePrintCopy.trim();
    this.isSaving.set(true);
    this.api
      .saveCounter({
        CounterId: this.editingId(),
        MacAddress: normalizeMac(v.MacAddress),
        InvoicePrintCopy: copies === '' ? null : Number(copies),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          // As legacy: after a save the form is ready for a new counter and the list is reloaded.
          this.editingId.set(null);
          this.form.reset({ MacAddress: '', InvoicePrintCopy: '' });
          this.submitted.set(false);
          this.message.set(result.Messages?.[0] ?? 'Saved Successfully...');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the counter. Try again.", FORBIDDEN));
        },
      });
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
