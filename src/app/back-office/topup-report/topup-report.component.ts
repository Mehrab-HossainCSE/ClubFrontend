import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { BackOfficeResult } from '../shared/back-office.models';
import {
  TopupCashCardRow,
  TopupDetailRow,
  TopupReportApiService,
  TopupReportFilter,
  TopupReportResponse,
  TopupReportUser,
  TopupSummaryRow,
} from '../shared/topup-report-api.service';
import { ReportFilter } from '../shared/report.models';

type ReportType = 'Details' | 'Summary' | 'CashCard';
const PAGE_SIZE = 25;

@Component({
  selector: 'app-topup-report',
  imports: [ReactiveFormsModule, DecimalPipe, NgTemplateOutlet, ReportSheetComponent],
  templateUrl: './topup-report.component.html',
})
export class TopupReportComponent {
  private readonly api = inject(TopupReportApiService);
  private readonly fb = inject(FormBuilder);

  readonly types: ReportType[] = ['Details', 'Summary', 'CashCard'];
  readonly users = signal<TopupReportUser[]>([]);
  readonly isLoadingUsers = signal(true);
  readonly userError = signal('');
  readonly isGenerating = signal(false);
  readonly error = signal('');
  readonly reportType = signal<ReportType>('Details');
  readonly details = signal<TopupReportResponse<TopupDetailRow> | null>(null);
  readonly summary = signal<TopupReportResponse<TopupSummaryRow> | null>(null);
  readonly cashCard = signal<TopupReportResponse<TopupCashCardRow> | null>(null);
  readonly reportFilters = signal<ReportFilter[]>([]);
  readonly page = signal(1);
  readonly displayDate = displayDate;

  readonly form = this.fb.nonNullable.group({
    FromDate: [isoDate(), Validators.required],
    ToDate: [isoDate(), Validators.required],
    UserId: ['ALL', Validators.required],
  });

  readonly activeRowCount = computed(() => {
    switch (this.reportType()) {
      case 'Summary': return this.summary()?.Rows.length ?? 0;
      case 'CashCard': return this.cashCard()?.Rows.length ?? 0;
      default: return this.details()?.Rows.length ?? 0;
    }
  });
  readonly pages = computed(() => Math.max(1, Math.ceil(this.activeRowCount() / PAGE_SIZE)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, index) => index + 1));
  readonly visibleDetails = computed(() => this.details()?.Rows.slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE) ?? []);
  readonly visibleSummary = computed(() => this.summary()?.Rows.slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE) ?? []);
  readonly visibleCashCard = computed(() => this.cashCard()?.Rows.slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE) ?? []);
  readonly detailsTotal = computed(() => (this.details()?.Rows ?? []).reduce((total, row) => total + row.Amount, 0));
  readonly summaryTotal = computed(() => (this.summary()?.Rows ?? []).reduce((total, row) => total + row.TotalAmount, 0));
  readonly summaryCountTotal = computed(() => (this.summary()?.Rows ?? []).reduce((total, row) => total + row.TopupCount, 0));
  readonly cashCardTotal = computed(() => (this.cashCard()?.Rows ?? []).reduce((total, row) => total + row.Amount, 0));

  constructor() {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoadingUsers.set(true);
    this.userError.set('');
    this.api.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.isLoadingUsers.set(false);
      },
      error: (error) => {
        this.userError.set(apiErrorMessage(error, "Couldn't load the user list. Try again.", 'Your account does not have access to this report.'));
        this.isLoadingUsers.set(false);
      },
    });
  }

  generate(type: ReportType): void {
    const { FromDate, ToDate, UserId } = this.form.getRawValue();
    if (this.isGenerating()) return;
    if (this.form.invalid) {
      this.error.set('Choose a start date, end date and user.');
      return;
    }
    if (FromDate > ToDate) {
      this.error.set("End date can't be earlier than start date.");
      return;
    }

    const filter: TopupReportFilter = { FromDate, ToDate, UserId };
    const user = this.users().find((item) => item.UserId === UserId);
    this.reportFilters.set([
      { label: 'Period', value: displayPeriod(FromDate, ToDate) },
      { label: 'User', value: user?.Name ?? 'ALL' },
    ]);
    this.reportType.set(type);
    this.page.set(1);
    this.error.set('');
    this.isGenerating.set(true);
    this.details.set(null);
    this.summary.set(null);
    this.cashCard.set(null);

    if (type === 'Details') {
      this.loadReport(type, this.api.getDetails(filter), (report) => this.details.set(report));
    } else if (type === 'Summary') {
      this.loadReport(type, this.api.getSummary(filter), (report) => this.summary.set(report));
    } else {
      this.loadReport(type, this.api.getCashCard(filter), (report) => this.cashCard.set(report));
    }
  }

  private loadReport<T>(
    type: ReportType,
    request: Observable<BackOfficeResult<TopupReportResponse<T>>>,
    setReport: (report: TopupReportResponse<T>) => void,
  ): void {
    request.subscribe({
      next: (result) => {
        this.isGenerating.set(false);
        if (!result.Data) {
          this.error.set(result.Messages?.[0] ?? "Couldn't generate the report. Try again.");
          return;
        }
        setReport(result.Data);
      },
      error: (error) => {
        this.isGenerating.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't generate the report. Try again.", 'Your account does not have access to this report.'));
      },
    });
  }

  setPage(page: number): void {
    this.page.set(Math.max(1, Math.min(this.pages(), page)));
  }
}
