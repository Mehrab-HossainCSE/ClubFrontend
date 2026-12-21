import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../shared/api-error';
import { FrontOfficeApiService } from '../shared/front-office-api.service';
import { ReprintSearchItem, ReprintType } from '../shared/front-office.models';

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateRange(group: AbstractControl): ValidationErrors | null {
  const from = group.get('from')?.value as string;
  const to = group.get('to')?.value as string;
  return from && to && from > to ? { range: true } : null;
}

/** Legacy ReprintInvoice: invoices by date and card; the print service prints them again. */
@Component({
  selector: 'app-reprint',
  imports: [ReactiveFormsModule],
  templateUrl: './reprint.component.html',
  styleUrl: './reprint.component.scss',
})
export class ReprintComponent {
  private readonly api = inject(FrontOfficeApiService);
  private readonly fb = inject(FormBuilder);

  readonly types = [
    { value: ReprintType.Both, label: 'Invoice and KOT' },
    { value: ReprintType.Invoice, label: 'Invoice' },
    { value: ReprintType.Kot, label: 'KOT' },
  ];

  readonly searchForm = this.fb.nonNullable.group(
    {
      from: [today(), Validators.required],
      to: [today(), Validators.required],
      card: ['', Validators.maxLength(20)],
    },
    { validators: dateRange }
  );
  readonly submitted = signal(false);
  readonly isSearching = signal(false);
  readonly searchError = signal('');
  readonly results = signal<ReprintSearchItem[] | null>(null);

  readonly invoice = signal('');
  readonly type = signal(ReprintType.Both);
  readonly isSending = signal(false);
  readonly sendMessage = signal('');
  readonly sendError = signal('');

  hasError(field: 'from' | 'to'): boolean {
    const control = this.searchForm.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  rangeError(): boolean {
    return this.searchForm.hasError('range') && this.submitted();
  }

  search(): void {
    this.submitted.set(true);
    this.searchError.set('');
    this.sendMessage.set('');
    this.sendError.set('');
    if (this.searchForm.invalid || this.isSearching()) {
      return;
    }
    const { from, to, card } = this.searchForm.getRawValue();
    this.isSearching.set(true);
    this.api.searchReprint(from, to, card).subscribe({
      next: (items) => {
        this.isSearching.set(false);
        this.results.set(items);
        this.invoice.set(items[0]?.Invoice ?? '');
      },
      error: (error) => {
        this.isSearching.set(false);
        this.results.set(null);
        this.searchError.set(apiErrorMessage(error, "Couldn't search the invoices. Try again."));
      },
    });
  }

  reprint(): void {
    this.sendMessage.set('');
    this.sendError.set('');
    if (!this.invoice()) {
      this.sendError.set('Select an invoice.');
      return;
    }
    this.isSending.set(true);
    this.api.reprint(this.invoice(), this.type()).subscribe({
      next: (result) => {
        this.isSending.set(false);
        this.sendMessage.set(result.Messages?.[0] ?? 'Print Command Send');
      },
      error: (error) => {
        this.isSending.set(false);
        this.sendError.set(apiErrorMessage(error, "Couldn't send the print command. Try again."));
      },
    });
  }
}
