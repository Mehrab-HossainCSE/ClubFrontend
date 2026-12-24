import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import {
  ALL_ID,
  RawMaterialReceiveDetailRow,
  RawMaterialReceiveReport,
  ReceiveReportType,
  ReportFilter,
  StockReportLookups,
} from '../shared/report.models';
import { StockReportApiService } from '../shared/stock-report-api.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';
import { groupedRows } from '../shared/grid/grouped-rows';

const FORBIDDEN = 'Your account does not have access to this report.';

interface ChallanGroup {
  challanNo: string;
  date: string;
  supplier: string;
  reference: string;
  rows: RawMaterialReceiveDetailRow[];
  amount: number;
}

function periodValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('FromDate')?.value as string;
  const to = group.get('ToDate')?.value as string;
  return from && to && from > to ? { period: true } : null;
}

/** Legacy LoadDates: the first day of this month to today. */
function firstOfMonth(): string {
  const today = new Date();
  return isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
}

/**
 * Reports > Stock Report > Raw Material Receive Report (legacy ReceiveReportRestuarantController, R003).
 * Details (by challan, with supplier returns as negative lines), Summary (per raw material and supplier) or
 * Supplier Summary (amount per supplier).
 */
@Component({
  selector: 'app-raw-material-receive-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-receive-report.component.html',
})
export class RawMaterialReceiveReportComponent implements OnInit {
  private readonly api = inject(StockReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly ALL = ALL_ID;
  readonly displayDate = displayDate;

  readonly typeLabels: Record<ReceiveReportType, string> = {
    Details: 'Details',
    Summary: 'Summary',
    SupplierSummary: 'Supplier Summary',
  };
  readonly types: ReceiveReportType[] = ['Details', 'Summary', 'SupplierSummary'];

  readonly form = this.fb.nonNullable.group(
    {
      Type: ['Details' as ReceiveReportType],
      FromDate: [firstOfMonth(), Validators.required],
      ToDate: [isoDate(), Validators.required],
      SupplierId: [ALL_ID],
      GroupId: [ALL_ID],
      RawMaterialId: [{ value: ALL_ID, disabled: true }],
    },
    { validators: periodValidator },
  );
  readonly submitted = signal(false);

  readonly lookups = signal<StockReportLookups | null>(null);
  readonly isLoadingLookups = signal(true);
  readonly lookupError = signal('');

  readonly isGenerating = signal(false);
  readonly error = signal('');
  readonly report = signal<RawMaterialReceiveReport | null>(null);
  readonly reportType = signal<ReceiveReportType>('Details');
  readonly reportFilters = signal<ReportFilter[]>([]);

  private readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });

  readonly materials = computed(() => {
    const groupId = Number(this.groupId());
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((m) => m.GroupId === groupId);
  });

  /** Details: one block per challan, in the procedure's order (challan, date, receive before return). */
  readonly challans = computed<ChallanGroup[]>(() => {
    const byChallan = new Map<string, ChallanGroup>();
    for (const row of this.report()?.Details ?? []) {
      let group = byChallan.get(row.ChallanNo);
      if (!group) {
        group = { challanNo: row.ChallanNo, date: row.RecDT ?? '', supplier: row.SupplierName, reference: row.Ref, rows: [], amount: 0 };
        byChallan.set(row.ChallanNo, group);
      }
      group.rows.push(row);
      group.amount += this.lineAmount(row);
    }
    return [...byChallan.values()];
  });

  /** The rows of every group in one list, for the pages. */
  readonly reportRows = computed(() => groupedRows(this.challans(), (group) => group.rows));

  readonly detailsTotal = computed(() => this.challans().reduce((sum, c) => sum + c.amount, 0));
  readonly summaryTotal = computed(() => (this.report()?.Summary ?? []).reduce((sum, r) => sum + r.ItemTotalAmt, 0));
  readonly suppliersTotal = computed(() => (this.report()?.Suppliers ?? []).reduce((sum, r) => sum + r.ItemTotalAmt, 0));

  readonly isEmpty = computed(() => {
    const data = this.report();
    return !data || data.Details.length + data.Summary.length + data.Suppliers.length === 0;
  });

  ngOnInit(): void {
    this.loadLookups();
    this.form.controls.GroupId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((groupId) => {
      const material = this.form.controls.RawMaterialId;
      material.setValue(ALL_ID);
      if (Number(groupId) === ALL_ID) {
        material.disable();
      } else {
        material.enable();
      }
    });
  }

  loadLookups(): void {
    this.isLoadingLookups.set(true);
    this.lookupError.set('');
    this.api.getLookups().subscribe({
      next: (lookups) => {
        this.lookups.set(lookups);
        this.isLoadingLookups.set(false);
      },
      error: (error) => {
        this.lookupError.set(apiErrorMessage(error, "Couldn't load the report filters. Try again.", FORBIDDEN));
        this.isLoadingLookups.set(false);
      },
    });
  }

  /** Amount of a line with its added cost (the summaries add it the same way). */
  lineAmount(row: RawMaterialReceiveDetailRow): number {
    return row.ItemTotalAmt + row.AddCost;
  }

  /** Legacy stores never-expiring lots as 3000-01-01. */
  expiry(date: string | null): string {
    if (!date) {
      return '';
    }
    const year = Number(date.substring(0, 4));
    return year >= 2999 || year <= 1900 ? 'No expiry' : displayDate(date);
  }

  dateError(field: 'FromDate' | 'ToDate'): string {
    const control = this.form.controls[field];
    if (!(control.touched || this.submitted())) {
      return '';
    }
    if (control.hasError('required')) {
      return field === 'FromDate' ? 'Choose the start date.' : 'Choose the end date.';
    }
    if (field === 'ToDate' && this.form.hasError('period')) {
      return "End date can't be earlier than start date.";
    }
    return '';
  }

  generate(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.isGenerating()) {
      const first = this.form.controls.FromDate.invalid ? 'receive-from' : 'receive-to';
      document.getElementById(first)?.focus();
      return;
    }
    const value = this.form.getRawValue();
    const groupId = Number(value.GroupId);
    const filter = {
      FromDate: value.FromDate,
      ToDate: value.ToDate,
      SupplierId: Number(value.SupplierId),
      GroupId: groupId,
      RawMaterialId: groupId === ALL_ID ? ALL_ID : Number(value.RawMaterialId),
      Type: value.Type,
    };
    const printed = this.describe(filter);
    this.error.set('');
    this.isGenerating.set(true);
    this.api.getRawMaterialReceive(filter).subscribe({
      next: (result) => {
        this.isGenerating.set(false);
        if (!result.Data) {
          this.error.set(result.Messages?.[0] ?? "Couldn't make the report. Try again.");
          return;
        }
        this.reportType.set(value.Type);
        this.reportFilters.set(printed);
        this.report.set(result.Data);
      },
      error: (error) => {
        this.isGenerating.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't make the report. Try again.", FORBIDDEN));
      },
    });
  }

  private describe(filter: { FromDate: string; ToDate: string; SupplierId: number; GroupId: number; RawMaterialId: number }): ReportFilter[] {
    const lookups = this.lookups();
    const name = (list: { Id: number; Name: string }[] | undefined, id: number) => list?.find((o) => o.Id === id)?.Name ?? String(id);
    const result: ReportFilter[] = [
      { label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) },
      { label: 'Supplier', value: filter.SupplierId === ALL_ID ? 'All' : name(lookups?.ReceiveSuppliers, filter.SupplierId) },
      { label: 'Material group', value: filter.GroupId === ALL_ID ? 'All' : name(lookups?.Groups, filter.GroupId) },
    ];
    if (filter.RawMaterialId !== ALL_ID) {
      result.push({ label: 'Raw material', value: name(lookups?.Materials, filter.RawMaterialId) });
    }
    return result;
  }
}
