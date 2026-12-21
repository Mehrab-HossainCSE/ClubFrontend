import { DOCUMENT } from '@angular/common';
import { Component, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { OtherReportApiService, QbLogFilter } from '../shared/other-report-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayPeriod, isoDate } from '../shared/report-format';
import { ReportFilter } from '../shared/report.models';

const ALL = 'ALL';

/** Reports > QB Log Report: legacy frmQBLogReport (R032), both of its reports. */
@Component({
  selector: 'app-qb-log-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './qb-log-report.component.html',
})
export class QbLogReportComponent {
  private readonly api = inject(OtherReportApiService);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly ALL = ALL;

  /** What the QuickBooks posting screen sends. */
  readonly transactionTypes = [
    'Sales',
    'Purchase',
    'COGS',
    'TOPUP',
    'Venue Booking',
    'Venue Booking Refund',
    'Services',
    'Services Refund',
    'Event Tickets',
    'Event Tickets Refund',
    'Subscription',
  ];
  readonly statusCodes = [
    { code: '0', label: '0 (OK)' },
    { code: '3140', label: '3140 (Invalid Reference)' },
    { code: '3180', label: '3180 (Imbalance Transaction)' },
  ];

  /** Starts with this year up to today, as legacy. */
  readonly form = inject(FormBuilder).nonNullable.group({
    Summary: [false],
    FromDate: [`${new Date().getFullYear()}-01-01`, Validators.required],
    ToDate: [isoDate(), Validators.required],
    TransactionType: [ALL],
    StatusCode: [''],
  });
  private readonly submitted = signal(false);

  fieldError(field: 'FromDate' | 'ToDate'): string {
    const control = this.form.controls[field];
    if (!(control.touched || this.submitted())) {
      return '';
    }
    if (control.hasError('required')) {
      return field === 'FromDate' ? 'Choose the start date.' : 'Choose the end date.';
    }
    return field === 'ToDate' && this.isPeriodReversed() ? "End date can't be earlier than start date." : '';
  }

  generate(): void {
    this.submitted.set(true);
    const { FromDate, ToDate } = this.form.controls;
    if (FromDate.invalid || ToDate.invalid || this.isPeriodReversed()) {
      this.document.getElementById(FromDate.invalid ? 'qb-log-from' : 'qb-log-to')?.focus();
      return;
    }
    const filter: QbLogFilter = this.form.getRawValue();
    this.view().generate((paging) => this.api.getQbLog(filter, paging), this.printedFilters(filter));
  }

  // ---------- Private ----------

  private isPeriodReversed(): boolean {
    const { FromDate, ToDate } = this.form.getRawValue();
    return !!FromDate && !!ToDate && FromDate > ToDate;
  }

  /** The filters in use, printed under the title. */
  private printedFilters(filter: QbLogFilter): ReportFilter[] {
    const result: ReportFilter[] = [{ label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) }];
    if (filter.TransactionType !== ALL) {
      result.push({ label: 'Transaction type', value: filter.TransactionType });
    }
    const status = this.statusCodes.find((s) => s.code === filter.StatusCode);
    if (status) {
      result.push({ label: 'Status code', value: status.label });
    }
    return result;
  }
}
