import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable, map } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeResult } from '../shared/back-office.models';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import { ALL_ID, ReportCompany, ReportFilter, StockOutReportFilter, StockReportLookups } from '../shared/report.models';
import { StockReportApiService } from '../shared/stock-report-api.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';
import { groupedRows } from '../shared/grid/grouped-rows';

const FORBIDDEN = 'Your account does not have access to this report.';

/** Which report the route opens: legacy R004 (damage & lost) or R005 (return to supplier). */
export type StockOutKind = 'damage' | 'return';
type StockOutType = 'Details' | 'Summary';

/** A line of either report. */
interface StockOutLine {
  challanNo: string;
  /** Return report only: the receive challan the goods came in on. */
  receiveChallan: string;
  date: string;
  materialId: number;
  name: string;
  group: string;
  unit: string;
  supplier: string;
  expiry: string | null;
  cpu: number;
  qty: number;
  remarks: string;
}

interface StockOutReport {
  Company: ReportCompany;
  GeneratedAt: string;
  GeneratedBy: string;
  lines: StockOutLine[];
}

interface ChallanGroup {
  challanNo: string;
  date: string;
  supplier: string;
  receiveChallans: string;
  lines: StockOutLine[];
  amount: number;
}

interface SummaryRow {
  name: string;
  group: string;
  unit: string;
  qty: number;
  amount: number;
}

interface KindSettings {
  title: string;
  idPrefix: string;
  load: (filter: StockOutReportFilter) => Observable<BackOfficeResult<StockOutReport>>;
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
 * Reports > Stock Report > Raw Material Damage & Lost Report (legacy DamageLostReportRestuarantController, R004)
 * and Raw Material Return Report (legacy SupplierReturnReportController, R005). Both read the same kind of lines;
 * Details lists them by challan, Summary adds them up per raw material.
 */
@Component({
  selector: 'app-raw-material-stock-out-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-stock-out-report.component.html',
})
export class RawMaterialStockOutReportComponent implements OnInit {
  private readonly api = inject(StockReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly kind: StockOutKind = inject(ActivatedRoute).snapshot.data['kind'] === 'return' ? 'return' : 'damage';
  readonly settings: KindSettings =
    this.kind === 'return'
      ? {
          title: 'Raw Material Return',
          idPrefix: 'return',
          load: (filter) =>
            this.api.getSupplierReturn(filter).pipe(
              map((result) => ({
                ...result,
                Data: result.Data && {
                  ...result.Data,
                  lines: result.Data.Rows.map((r) => ({
                    challanNo: r.ReturnChallanNo,
                    receiveChallan: r.ChallanSL,
                    date: r.ReturnDate ?? '',
                    materialId: r.RawMeterialID,
                    name: r.Name,
                    group: r.GroupName,
                    unit: r.UnitName,
                    supplier: r.SupplierName,
                    expiry: r.ExpireDate,
                    cpu: r.ReturnStockCPU,
                    qty: r.ReturnQty,
                    remarks: r.Remarks,
                  })),
                },
              })),
            ),
        }
      : {
          title: 'Raw Material Damage & Lost',
          idPrefix: 'damage',
          load: (filter) =>
            this.api.getDamageLost(filter).pipe(
              map((result) => ({
                ...result,
                Data: result.Data && {
                  ...result.Data,
                  lines: result.Data.Rows.map((r) => ({
                    challanNo: r.ChallanNo,
                    receiveChallan: '',
                    date: r.ReturnDate ?? '',
                    materialId: r.RawMeterialID,
                    name: r.Name,
                    group: r.GroupName,
                    unit: r.UnitName,
                    supplier: r.SupplierName,
                    expiry: r.ExpireDate,
                    cpu: r.ReturnStockCPU,
                    qty: r.DamgeQty,
                    remarks: r.Remarks,
                  })),
                },
              })),
            ),
        };

  readonly ALL = ALL_ID;
  readonly displayDate = displayDate;
  readonly types: StockOutType[] = ['Details', 'Summary'];

  readonly form = this.fb.nonNullable.group(
    {
      Type: ['Details' as StockOutType],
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
  readonly report = signal<StockOutReport | null>(null);
  readonly reportType = signal<StockOutType>('Details');
  readonly reportFilters = signal<ReportFilter[]>([]);

  private readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });

  readonly materials = computed(() => {
    const groupId = Number(this.groupId());
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((m) => m.GroupId === groupId);
  });

  /** Details: one block per challan, in date order. */
  readonly challans = computed<ChallanGroup[]>(() => {
    const byChallan = new Map<string, ChallanGroup>();
    for (const line of this.report()?.lines ?? []) {
      let group = byChallan.get(line.challanNo);
      if (!group) {
        group = { challanNo: line.challanNo, date: line.date, supplier: line.supplier, receiveChallans: '', lines: [], amount: 0 };
        byChallan.set(line.challanNo, group);
      }
      group.lines.push(line);
      group.amount += this.amount(line);
    }
    for (const group of byChallan.values()) {
      group.receiveChallans = [...new Set(group.lines.map((l) => l.receiveChallan).filter((c) => c))].join(', ');
    }
    return [...byChallan.values()];
  });

  /** The rows of every group in one list, for the pages. */
  readonly reportRows = computed(() => groupedRows(this.challans(), (group) => group.lines));

  /** Summary: per raw material and unit, by name. */
  readonly summary = computed<SummaryRow[]>(() => {
    const byMaterial = new Map<string, SummaryRow>();
    for (const line of this.report()?.lines ?? []) {
      const key = `${line.materialId}|${line.unit}`;
      let row = byMaterial.get(key);
      if (!row) {
        row = { name: line.name, group: line.group, unit: line.unit, qty: 0, amount: 0 };
        byMaterial.set(key, row);
      }
      row.qty += line.qty;
      row.amount += this.amount(line);
    }
    return [...byMaterial.values()].sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly total = computed(() => (this.report()?.lines ?? []).reduce((sum, line) => sum + this.amount(line), 0));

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

  amount(line: StockOutLine): number {
    return line.qty * line.cpu;
  }

  /** Average cost per unit of a summary row. */
  averageCpu(row: SummaryRow): number {
    return row.qty === 0 ? 0 : row.amount / row.qty;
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
      const first = this.form.controls.FromDate.invalid ? 'from' : 'to';
      document.getElementById(`${this.settings.idPrefix}-${first}`)?.focus();
      return;
    }
    const value = this.form.getRawValue();
    const groupId = Number(value.GroupId);
    const filter: StockOutReportFilter = {
      FromDate: value.FromDate,
      ToDate: value.ToDate,
      SupplierId: Number(value.SupplierId),
      GroupId: groupId,
      RawMaterialId: groupId === ALL_ID ? ALL_ID : Number(value.RawMaterialId),
    };
    const printed = this.describe(filter);
    this.error.set('');
    this.isGenerating.set(true);
    this.settings.load(filter).subscribe({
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

  private describe(filter: StockOutReportFilter): ReportFilter[] {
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
