import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { MemberLedgerMember } from '../shared/member-statement-api.service';
import { MemberBalanceFilter, MemberBalanceLookups, OtherReportApiService } from '../shared/other-report-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { ReportFilter } from '../shared/report.models';

const ALL = 'ALL';

/** Members listed at once under the find box; type more to narrow it. */
const MEMBER_LIST_MAX = 100;

/** Reports > Member Balance Report: legacy frmMemberBalanceReport (R024), both of its reports. */
@Component({
  selector: 'app-member-balance-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './member-balance-report.component.html',
})
export class MemberBalanceReportComponent implements OnInit {
  private readonly api = inject(OtherReportApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly ALL = ALL;

  readonly form = inject(FormBuilder).nonNullable.group({
    WithSales: [false],
    UpToDate: [true],
    FromDate: [isoDate(), Validators.required],
    ToDate: [isoDate(), Validators.required],
    MemberSearch: [''],
    MemberId: [ALL],
    CardNo: [''],
    Category: [ALL],
    Status: [ALL as MemberBalanceFilter['Status']],
    Type: [ALL as MemberBalanceFilter['Type']],
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly submitted = signal(false);

  readonly lookups = signal<MemberBalanceLookups | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** Members that match the find box; the chosen member always stays in the list. */
  readonly memberMatches = computed(() => {
    const { MemberSearch, MemberId } = this.value();
    const members = this.lookups()?.Members ?? [];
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
    this.setDatesEnabled(!this.form.controls.UpToDate.value);
    this.form.controls.UpToDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((upToDate) => this.setDatesEnabled(!upToDate));
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getMemberBalanceLookups().subscribe({
      next: (lookups) => {
        this.lookups.set(lookups);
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

  /** Disabled dates are not checked: they are not used with "Up to date". */
  fieldError(field: 'FromDate' | 'ToDate'): string {
    const control = this.form.controls[field];
    if (control.disabled || !(control.touched || this.submitted())) {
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
      this.document.getElementById(FromDate.invalid ? 'member-balance-from' : 'member-balance-to')?.focus();
      return;
    }
    const { MemberSearch: _, ...value } = this.form.getRawValue();
    const filter: MemberBalanceFilter = { ...value, CardNo: value.CardNo.trim() };
    this.view().generate((paging) => this.api.getMemberBalance(filter, paging), this.printedFilters(filter));
  }

  // ---------- Private ----------

  private setDatesEnabled(enabled: boolean): void {
    const { FromDate, ToDate } = this.form.controls;
    for (const control of [FromDate, ToDate]) {
      if (enabled) {
        control.enable();
      } else {
        control.disable();
      }
    }
  }

  private isPeriodReversed(): boolean {
    const { UpToDate, FromDate, ToDate } = this.form.getRawValue();
    return !UpToDate && !!FromDate && !!ToDate && FromDate > ToDate;
  }

  /** The filters in use, printed under the title. */
  private printedFilters(filter: MemberBalanceFilter): ReportFilter[] {
    const result: ReportFilter[] = [
      filter.UpToDate
        ? { label: 'Up to date', value: displayDate(isoDate()) }
        : { label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) },
    ];
    const member = this.lookups()?.Members.find((m) => m.PrvCusId === filter.MemberId);
    if (member) {
      result.push({ label: 'Member', value: this.memberLabel(member) });
    }
    if (filter.CardNo) {
      result.push({ label: 'Card or membership no', value: filter.CardNo });
    }
    if (filter.Category !== ALL) {
      result.push({ label: 'Category', value: filter.Category });
    }
    if (filter.Status !== ALL) {
      result.push({ label: 'Status', value: filter.Status });
    }
    if (filter.Type !== ALL) {
      result.push({ label: 'Type', value: filter.Type });
    }
    return result;
  }
}
