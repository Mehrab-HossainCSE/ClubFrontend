import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { BackOfficeResult } from '../shared/back-office.models';
import { RefundReportRow, TopupReportApiService, TopupReportFilter, TopupReportResponse, TopupReportUser } from '../shared/topup-report-api.service';
import { ReportFilter } from '../shared/report.models';

const PAGE_SIZE = 25;

@Component({
  selector: 'app-refund-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent],
  templateUrl: './refund-report.component.html',
})
export class RefundReportComponent {
  private readonly api = inject(TopupReportApiService);
  private readonly fb = inject(FormBuilder);
  readonly users = signal<TopupReportUser[]>([]);
  readonly isLoadingUsers = signal(true);
  readonly userError = signal('');
  readonly isGenerating = signal(false);
  readonly error = signal('');
  readonly report = signal<TopupReportResponse<RefundReportRow> | null>(null);
  readonly reportFilters = signal<ReportFilter[]>([]);
  readonly page = signal(1);
  readonly displayDate = displayDate;
  readonly pages = computed(() => Math.max(1, Math.ceil((this.report()?.Rows.length ?? 0) / PAGE_SIZE)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, index) => index + 1));
  readonly visible = computed(() => this.report()?.Rows.slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE) ?? []);
  readonly total = computed(() => (this.report()?.Rows ?? []).reduce((sum, row) => sum + Math.abs(row.Amount), 0));
  readonly absoluteAmount = (amount: number) => Math.abs(amount);
  readonly form = this.fb.nonNullable.group({ FromDate: [isoDate(), Validators.required], ToDate: [isoDate(), Validators.required], UserId: ['ALL', Validators.required] });

  constructor() { this.loadUsers(); }

  loadUsers(): void {
    this.isLoadingUsers.set(true); this.userError.set('');
    this.api.getUsers().subscribe({
      next: users => { this.users.set(users); this.isLoadingUsers.set(false); },
      error: error => { this.userError.set(apiErrorMessage(error, "Couldn't load the user list. Try again.", 'Your account does not have access to this report.')); this.isLoadingUsers.set(false); },
    });
  }

  generate(): void {
    const { FromDate, ToDate, UserId } = this.form.getRawValue();
    if (this.isGenerating()) return;
    if (this.form.invalid) { this.error.set('Choose a start date, end date and user.'); return; }
    if (FromDate > ToDate) { this.error.set("End date can't be earlier than start date."); return; }
    const filter: TopupReportFilter = { FromDate, ToDate, UserId };
    const user = this.users().find(item => item.UserId === UserId);
    this.reportFilters.set([{ label: 'Period', value: displayPeriod(FromDate, ToDate) }, { label: 'User', value: user?.Name ?? 'ALL' }]);
    this.page.set(1); this.error.set(''); this.report.set(null); this.isGenerating.set(true);
    this.api.getRefunds(filter).subscribe({
      next: (result: BackOfficeResult<TopupReportResponse<RefundReportRow>>) => {
        this.isGenerating.set(false);
        if (!result.Data) { this.error.set(result.Messages?.[0] ?? "Couldn't generate the report. Try again."); return; }
        this.report.set(result.Data);
      },
      error: error => { this.isGenerating.set(false); this.error.set(apiErrorMessage(error, "Couldn't generate the report. Try again.", 'Your account does not have access to this report.')); },
    });
  }

  setPage(page: number): void { this.page.set(Math.max(1, Math.min(this.pages(), page))); }
}
