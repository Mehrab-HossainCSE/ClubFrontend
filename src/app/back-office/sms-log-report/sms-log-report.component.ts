import { DOCUMENT } from '@angular/common';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { MemberLedgerMember } from '../shared/member-statement-api.service';
import { MessageLogFilter, OtherReportApiService } from '../shared/other-report-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayPeriod, isoDate } from '../shared/report-format';
import { ReportFilter } from '../shared/report.models';

const ALL = 'ALL';

/** Members listed at once under the find box; type more to narrow it. */
const MEMBER_LIST_MAX = 100;

/** Reports > SMS Log Report: legacy frmSMSLogReport (R034), its SMS log and e-mail log. */
@Component({
  selector: 'app-sms-log-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './sms-log-report.component.html',
})
export class SmsLogReportComponent implements OnInit {
  private readonly api = inject(OtherReportApiService);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly ALL = ALL;

  readonly form = inject(FormBuilder).nonNullable.group({
    Email: [false],
    FromDate: [isoDate(), Validators.required],
    ToDate: [isoDate(), Validators.required],
    Status: [ALL as MessageLogFilter['Status']],
    CardNo: [''],
    MemberSearch: [''],
    MemberId: [ALL],
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly submitted = signal(false);

  private readonly members = signal<MemberLedgerMember[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** Members that match the find box; the chosen member always stays in the list. */
  readonly memberMatches = computed(() => {
    const { MemberSearch, MemberId } = this.value();
    const members = this.members();
    const text = (MemberSearch ?? '').trim().toLowerCase();
    const found = members.filter((m) => !text || [m.CusName, m.MembershipNo, m.CardNo].some((v) => v.toLowerCase().includes(text)));
    const shown = found.slice(0, MEMBER_LIST_MAX);
    const chosen = MemberId === ALL ? undefined : members.find((m) => m.PrvCusId === MemberId);
    if (chosen && !shown.includes(chosen)) {
      shown.unshift(chosen);
    }
    return { shown, total: found.length };
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getMessageLogMembers().subscribe({
      next: (members) => {
        this.members.set(members);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the members. Try again.", 'Your account does not have access to this page.'));
        this.isLoading.set(false);
      },
    });
  }

  memberLabel(member: MemberLedgerMember): string {
    const card = member.CardNo && member.CardNo !== member.MembershipNo ? `card ${member.CardNo}` : '';
    const numbers = [member.MembershipNo, card].filter(Boolean).join(', ');
    return member.CusName ? (numbers ? `${member.CusName} (${numbers})` : member.CusName) : numbers || member.PrvCusId;
  }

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
      this.document.getElementById(FromDate.invalid ? 'sms-log-from' : 'sms-log-to')?.focus();
      return;
    }
    const { MemberSearch: _, ...value } = this.form.getRawValue();
    const filter: MessageLogFilter = { ...value, CardNo: value.CardNo.trim() };
    this.view().generate((paging) => this.api.getMessageLog(filter, paging), this.printedFilters(filter));
  }

  // ---------- Private ----------

  private isPeriodReversed(): boolean {
    const { FromDate, ToDate } = this.form.getRawValue();
    return !!FromDate && !!ToDate && FromDate > ToDate;
  }

  /** The filters in use, printed under the title. */
  private printedFilters(filter: MessageLogFilter): ReportFilter[] {
    const result: ReportFilter[] = [{ label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) }];
    if (filter.Status !== ALL) {
      result.push({ label: 'Status', value: filter.Status });
    }
    const member = this.members().find((m) => m.PrvCusId === filter.MemberId);
    if (member) {
      result.push({ label: 'Member', value: this.memberLabel(member) });
    }
    if (filter.CardNo) {
      result.push({ label: 'Card or membership no', value: filter.CardNo });
    }
    return result;
  }
}
