import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayPeriod, isoDate } from '../shared/report-format';
import { ALL_ID, ReportFilter } from '../shared/report.models';
import {
  ALL_TEXT,
  SalesReportApiService,
  SalesReportKind,
  SalesReportLookups,
  SalesReportMember,
  SalesReportMemberLookups,
  SalesReportQuery,
} from '../shared/sales-report-api.service';
import { SalesReportChartComponent } from './sales-report-chart.component';
import { SALES_REPORTS, SalesReportConfig, SalesReportField } from './sales-report.config';

const FORBIDDEN = 'Your account does not have access to this report.';

/** Members listed at once under the find box; type more to narrow it. */
const MEMBER_LIST_MAX = 100;

/** Start must not be after the end (legacy: "Start Date Can not be greater than End Date..."). */
function periodValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('FromDate')?.value as string;
  const to = group.get('ToDate')?.value as string;
  return from && to && from > to ? { period: true } : null;
}

/**
 * Reports > Sales Report: all 14 reports (legacy R008 - R019, R027, R031), chosen by the route's data.kind.
 * The API groups, totals and pages the rows; this page has the report's filters, app-paged-report shows it.
 */
@Component({
  selector: 'app-sales-report',
  imports: [ReactiveFormsModule, PagedReportComponent, SalesReportChartComponent],
  templateUrl: './sales-report.component.html',
  styleUrl: './sales-report.component.scss',
})
export class SalesReportComponent implements OnInit {
  private readonly api = inject(SalesReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly kind = inject(ActivatedRoute).snapshot.data['kind'] as SalesReportKind;
  readonly config: SalesReportConfig = SALES_REPORTS[this.kind];

  readonly ALL = ALL_ID;
  readonly ALL_TEXT = ALL_TEXT;

  readonly form = this.fb.nonNullable.group(
    {
      Type: [this.config.types?.[0].value ?? ''],
      FromDate: [this.startDate(), Validators.required],
      ToDate: [isoDate(), Validators.required],
      FromTime: ['00:00', Validators.required],
      ToTime: ['23:59', Validators.required],
      CategoryId: [ALL_TEXT],
      ItemId: [{ value: ALL_TEXT, disabled: true }],
      KitchenId: [ALL_ID],
      ServiceTypeId: [ALL_ID],
      WaiterId: [ALL_TEXT],
      Area: [ALL_TEXT],
      MemberTypeId: [ALL_ID],
      ActiveStatusId: [ALL_ID],
      MemberSearch: [''],
      MemberId: [ALL_TEXT],
      CardNo: [''],
      InvoiceStatus: [ALL_TEXT],
    },
    { validators: periodValidator },
  );
  readonly submitted = signal(false);

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  // ---------- Filters ----------
  readonly lookups = signal<SalesReportLookups | null>(null);
  readonly memberLookups = signal<SalesReportMemberLookups | null>(null);
  readonly isLoadingLookups = signal(false);
  readonly lookupError = signal('');

  /** Filters of the chosen layout. */
  private readonly fields = computed(() => this.fieldsOf(this.value().Type ?? ''));

  readonly items = computed(() => {
    const categoryId = this.value().CategoryId;
    return !categoryId || categoryId === ALL_TEXT ? [] : (this.lookups()?.Items ?? []).filter((i) => i.CategoryId === categoryId);
  });

  /** Members of the chosen category and status that match the find box; the chosen member always stays in the list. */
  readonly memberMatches = computed(() => {
    const { MemberTypeId, ActiveStatusId, MemberSearch, MemberId } = this.value();
    const text = (MemberSearch ?? '').trim().toLowerCase();
    const found = (this.memberLookups()?.Members ?? []).filter(
      (m) =>
        (MemberTypeId === ALL_ID || m.MemberTypeId === MemberTypeId) &&
        (ActiveStatusId === ALL_ID || m.ActiveStatusId === ActiveStatusId) &&
        (!text || m.CusName.toLowerCase().includes(text) || m.MembershipNo.toLowerCase().includes(text) || m.CardNo.toLowerCase().includes(text)),
    );
    const shown = found.slice(0, MEMBER_LIST_MAX);
    const chosen = MemberId === ALL_TEXT ? undefined : this.memberLookups()?.Members.find((m) => m.PrvCusId === MemberId);
    if (chosen && !shown.includes(chosen)) {
      shown.unshift(chosen);
    }
    return { shown, total: found.length };
  });

  ngOnInit(): void {
    this.loadLookups();
    const controls = this.form.controls;
    controls.CategoryId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((categoryId) => {
      controls.ItemId.setValue(ALL_TEXT);
      if (categoryId === ALL_TEXT) {
        controls.ItemId.disable();
      } else {
        controls.ItemId.enable();
      }
    });
    // Another member category or status lists other members (legacy LoadMember).
    for (const control of [controls.MemberTypeId, controls.ActiveStatusId]) {
      control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => controls.MemberId.setValue(ALL_TEXT));
    }
  }

  uses(field: SalesReportField): boolean {
    return this.fields().includes(field);
  }

  loadLookups(): void {
    const all = [...this.config.fields, ...(this.config.types ?? []).flatMap((t) => t.fields ?? [])];
    const needsLists = all.some((f) => ['category', 'kitchen', 'serviceType', 'waiter', 'area'].includes(f));
    if (!needsLists) {
      return;
    }
    this.isLoadingLookups.set(true);
    this.lookupError.set('');
    forkJoin({ lookups: this.api.getLookups(), members: all.includes('member') ? this.api.getMemberLookups() : of(null) }).subscribe({
      next: ({ lookups, members }) => {
        this.lookups.set(lookups);
        this.memberLookups.set(members);
        this.isLoadingLookups.set(false);
      },
      error: (error) => {
        this.lookupError.set(apiErrorMessage(error, "Couldn't load the report filters. Try again.", FORBIDDEN));
        this.isLoadingLookups.set(false);
      },
    });
  }

  memberLabel(member: SalesReportMember): string {
    const numbers = [member.MembershipNo, member.CardNo && member.CardNo !== member.MembershipNo ? `card ${member.CardNo}` : '']
      .filter(Boolean)
      .join(', ');
    return numbers ? `${member.CusName} (${numbers})` : member.CusName;
  }

  fieldError(field: 'FromDate' | 'ToDate' | 'FromTime' | 'ToTime'): string {
    const control = this.form.controls[field];
    if (!(control.touched || this.submitted())) {
      return '';
    }
    if (control.hasError('required')) {
      return { FromDate: 'Choose the start date.', ToDate: 'Choose the end date.', FromTime: 'Enter the start time.', ToTime: 'Enter the end time.' }[field];
    }
    if (field === 'ToDate' && this.form.hasError('period')) {
      return "End date can't be earlier than start date.";
    }
    if (field === 'ToTime' && this.isTimeReversed()) {
      return "End time can't be earlier than start time.";
    }
    return '';
  }

  generate(): void {
    this.submitted.set(true);
    const controls = this.form.controls;
    if (this.form.invalid || this.isTimeReversed()) {
      const first = controls.FromDate.invalid
        ? 'sales-report-from'
        : controls.ToDate.invalid || this.form.hasError('period')
          ? 'sales-report-to'
          : controls.FromTime.invalid
            ? 'sales-report-from-time'
            : 'sales-report-to-time';
      this.document.getElementById(first)?.focus();
      return;
    }
    const query = this.readQuery();
    this.view().generate((paging) => this.api.getReport(this.kind, query, paging), this.describe());
  }

  // ---------- Private ----------

  private startDate(): string {
    const today = new Date();
    switch (this.config.startsOn) {
      case 'year':
        return isoDate(new Date(today.getFullYear(), 0, 1));
      case 'month':
        return isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
      default:
        return isoDate(today);
    }
  }

  private fieldsOf(type: string): SalesReportField[] {
    return this.config.types?.find((t) => t.value === type)?.fields ?? this.config.fields;
  }

  /** The times only have an order when the report covers one day. */
  private isTimeReversed(): boolean {
    const { FromDate, ToDate, FromTime, ToTime } = this.form.getRawValue();
    return this.config.fields.includes('time') && FromDate === ToDate && !!FromTime && !!ToTime && FromTime > ToTime;
  }

  private readQuery(): SalesReportQuery {
    const value = this.form.getRawValue();
    const fields = this.fieldsOf(value.Type);
    const query: SalesReportQuery = { FromDate: value.FromDate, ToDate: value.ToDate };
    if (value.Type) {
      query['Type'] = value.Type;
    }
    const add = (field: SalesReportField, filters: SalesReportQuery) => fields.includes(field) && Object.assign(query, filters);
    add('time', { FromTime: value.FromTime, ToTime: value.ToTime });
    add('category', { CategoryId: value.CategoryId, ItemId: value.ItemId });
    add('kitchen', { KitchenId: value.KitchenId });
    add('serviceType', { ServiceTypeId: value.ServiceTypeId });
    add('waiter', { WaiterId: value.WaiterId });
    add('area', { Area: value.Area });
    add('memberType', { MemberTypeId: value.MemberTypeId });
    add('activeStatus', { ActiveStatusId: value.ActiveStatusId });
    add('member', { MemberId: value.MemberId });
    add('cardNo', { CardNo: value.CardNo.trim() });
    add('invoiceStatus', { InvoiceStatus: value.InvoiceStatus });
    return query;
  }

  /** The filters as printed under the report title. */
  private describe(): ReportFilter[] {
    const value = this.form.getRawValue();
    const fields = this.fieldsOf(value.Type);
    const lookups = this.lookups();
    const members = this.memberLookups();
    const name = <T extends string | number>(list: { Id: T; Name: string }[] | undefined, id: T) =>
      id === ALL_ID || id === ALL_TEXT ? 'All' : (list?.find((o) => o.Id === id)?.Name ?? String(id));

    const result: ReportFilter[] = [{ label: 'Period', value: displayPeriod(value.FromDate, value.ToDate) }];
    const add = (field: SalesReportField, label: string, text: () => string) => fields.includes(field) && result.push({ label, value: text() });
    add('time', 'Time', () => `${value.FromTime} to ${value.ToTime}`);
    add('waiter', 'Waiter', () => name(lookups?.Waiters, value.WaiterId));
    add('area', 'Area', () => (value.Area === ALL_TEXT ? 'All' : value.Area));
    add('category', 'Category', () => name(lookups?.Categories, value.CategoryId));
    if (fields.includes('category') && value.ItemId !== ALL_TEXT) {
      result.push({ label: 'Product', value: name(lookups?.Items, value.ItemId) });
    }
    add('kitchen', 'Kitchen', () => name(lookups?.Kitchens, value.KitchenId));
    add('serviceType', 'Type', () => name(lookups?.ServiceTypes, value.ServiceTypeId));
    add('memberType', 'Member category', () => name(members?.MemberTypes, value.MemberTypeId));
    add('activeStatus', 'Active status', () => name(members?.ActiveStatuses, value.ActiveStatusId));
    add('member', 'Member', () => {
      const member = members?.Members.find((m) => m.PrvCusId === value.MemberId);
      return member ? this.memberLabel(member) : 'All';
    });
    if (fields.includes('cardNo') && value.CardNo.trim()) {
      result.push({ label: 'Card or membership no', value: value.CardNo.trim() });
    }
    add('invoiceStatus', 'Invoices', () => ({ PAID: 'Paid', UNPAID: 'Unpaid' })[value.InvoiceStatus] ?? 'All');
    return result;
  }
}
