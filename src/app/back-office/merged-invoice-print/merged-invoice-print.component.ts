import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { MergeableInvoice, OtherReportApiService } from '../shared/other-report-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayPeriod, isoDate } from '../shared/report-format';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

/** The API takes at most this many invoices in one print. */
const MAX_INVOICES = 1000;

type Field = 'CardNo' | 'FromDate' | 'ToDate';

const FIELD_IDS: Record<Field, string> = { CardNo: 'merged-invoice-card', FromDate: 'merged-invoice-from', ToDate: 'merged-invoice-to' };

/** Spaces only is empty too. */
function requiredText(control: AbstractControl): ValidationErrors | null {
  return String(control.value ?? '').trim() ? null : { required: true };
}

/**
 * Reports > Merged Invoice Print: legacy frmMergedInvoiceReprint (R025). Load lists a member's unpaid invoices;
 * View shows the chosen ones as one invoice.
 */
@Component({
  selector: 'app-merged-invoice-print',
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, PagedReportComponent, GridDirective, GridPagerComponent],
  templateUrl: './merged-invoice-print.component.html',
})
export class MergedInvoicePrintComponent {
  private readonly api = inject(OtherReportApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly form = inject(FormBuilder).nonNullable.group({
    CardNo: ['', requiredText],
    FromDate: [isoDate(), Validators.required],
    ToDate: [isoDate(), Validators.required],
  });
  private readonly submitted = signal(false);

  readonly isLoading = signal(false);
  readonly loadError = signal('');
  /** null until invoices are loaded. */
  readonly invoices = signal<MergeableInvoice[] | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  /** View was pressed with nothing (or too much) chosen. */
  readonly selectionError = signal('');

  /** Period of the list on screen, printed under the title. */
  private loadedPeriod = '';

  readonly isAllSelected = computed(() => this.selected().size > 0 && this.selected().size === this.invoices()?.length);
  readonly selectedTotal = computed(() =>
    (this.invoices() ?? []).filter((i) => this.selected().has(i.Invoice)).reduce((sum, i) => sum + i.NetAmount, 0),
  );

  fieldError(field: Field): string {
    const control = this.form.controls[field];
    if (!(control.touched || this.submitted())) {
      return '';
    }
    if (control.hasError('required')) {
      return { CardNo: 'Enter the card or membership no.', FromDate: 'Choose the start date.', ToDate: 'Choose the end date.' }[field];
    }
    return field === 'ToDate' && this.isPeriodReversed() ? "End date can't be earlier than start date." : '';
  }

  load(): void {
    this.submitted.set(true);
    const invalid = (['CardNo', 'FromDate', 'ToDate'] as const).find(
      (f) => this.form.controls[f].invalid || (f === 'ToDate' && this.isPeriodReversed()),
    );
    if (invalid) {
      this.document.getElementById(FIELD_IDS[invalid])?.focus();
      return;
    }
    const { CardNo, FromDate, ToDate } = this.form.getRawValue();
    this.loadError.set('');
    this.isLoading.set(true);
    this.api
      .getUnpaidInvoices(CardNo.trim(), FromDate, ToDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.isLoading.set(false);
          this.loadedPeriod = displayPeriod(FromDate, ToDate);
          this.select([]);
          this.invoices.set(result.Data ?? []);
        },
        error: (error) => {
          this.isLoading.set(false);
          this.loadError.set(apiErrorMessage(error, "Couldn't load the invoices. Try again.", 'Your account does not have access to this page.'));
        },
      });
  }

  toggle(invoice: string): void {
    const chosen = new Set(this.selected());
    if (!chosen.delete(invoice)) {
      chosen.add(invoice);
    }
    this.select(chosen);
  }

  toggleAll(): void {
    this.select(this.isAllSelected() ? [] : (this.invoices() ?? []).map((i) => i.Invoice));
  }

  showReport(): void {
    const chosen = [...this.selected()];
    if (chosen.length === 0 || chosen.length > MAX_INVOICES) {
      this.selectionError.set(
        chosen.length === 0 ? 'Choose at least one invoice.' : `Choose at most ${MAX_INVOICES.toLocaleString('en-US')} invoices at once.`,
      );
      return;
    }
    this.view().generate(
      (paging) => this.api.getMergedInvoice(chosen, paging),
      [
        { label: 'Period', value: this.loadedPeriod },
        { label: 'Invoices', value: String(chosen.length) },
      ],
    );
  }

  // ---------- Private ----------

  private select(invoices: Iterable<string>): void {
    this.selected.set(new Set(invoices));
    this.selectionError.set('');
  }

  private isPeriodReversed(): boolean {
    const { FromDate, ToDate } = this.form.getRawValue();
    return !!FromDate && !!ToDate && FromDate > ToDate;
  }
}
