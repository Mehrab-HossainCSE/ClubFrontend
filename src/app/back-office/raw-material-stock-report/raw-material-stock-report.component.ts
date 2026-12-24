import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { displayDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import {
  ALL_ID,
  RawMaterialStockRow,
  ReportFilter,
  ReportResponse,
  StockBalanceFilter,
  StockReportLookups,
  WAREHOUSE_ID,
} from '../shared/report.models';
import { StockReportApiService } from '../shared/stock-report-api.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';
import { groupedRows } from '../shared/grid/grouped-rows';

const FORBIDDEN = 'Your account does not have access to this report.';

type ReportType = 'Summary' | 'Details';

interface LocationGroup {
  key: string;
  name: string;
  rows: RawMaterialStockRow[];
  totalValue: number;
}

/**
 * Reports > Stock Report > Raw Material Stock Report (legacy FrmRawMaterialStockReport, R001).
 * Current stock lots of the warehouse and kitchens (sp_getStockReport / sp_getStockReportOnlyZero), quantities in
 * purchase units. Summary or Details as legacy's Type; grouped by warehouse / kitchen with value totals.
 */
@Component({
  selector: 'app-raw-material-stock-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-stock-report.component.html',
  styleUrl: './raw-material-stock-report.component.scss',
})
export class RawMaterialStockReportComponent implements OnInit {
  private readonly api = inject(StockReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly ALL = ALL_ID;
  readonly WAREHOUSE = WAREHOUSE_ID;

  readonly form = this.fb.nonNullable.group({
    Type: ['Summary' as ReportType],
    LocationId: [ALL_ID],
    GroupId: [ALL_ID],
    RawMaterialId: [{ value: ALL_ID, disabled: true }],
    Balance: ['All' as StockBalanceFilter],
  });

  readonly balanceLabels: Record<StockBalanceFilter, string> = {
    All: 'All',
    WithoutZero: 'Without zero',
    NegativeOrZero: 'Negative stock',
  };

  readonly lookups = signal<StockReportLookups | null>(null);
  readonly isLoadingLookups = signal(true);
  readonly lookupError = signal('');

  readonly isGenerating = signal(false);
  readonly error = signal('');
  readonly report = signal<ReportResponse<RawMaterialStockRow> | null>(null);
  readonly reportType = signal<ReportType>('Summary');
  readonly reportFilters = signal<ReportFilter[]>([]);

  private readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });

  /** Legacy lists raw materials only for the chosen group ("ALL" group = only "ALL"). */
  readonly materials = computed(() => {
    const groupId = Number(this.groupId());
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((m) => m.GroupId === groupId);
  });

  readonly groups = computed<LocationGroup[]>(() => {
    const rows = this.report()?.Rows ?? [];
    const byKey = new Map<string, LocationGroup>();
    for (const row of rows) {
      const key = row.ShopId;
      let group = byKey.get(key);
      if (!group) {
        group = { key, name: row.DepartmentName || row.ShopId, rows: [], totalValue: 0 };
        byKey.set(key, group);
      }
      group.rows.push(row);
      group.totalValue += row.BalanceValue;
    }
    return [...byKey.values()];
  });

  /** The rows of every group in one list, for the pages. */
  readonly reportRows = computed(() => groupedRows(this.groups(), (group) => group.rows));

  readonly grandTotalValue = computed(() => this.groups().reduce((sum, g) => sum + g.totalValue, 0));

  ngOnInit(): void {
    this.loadLookups();
    // Legacy refills the raw material list when the group changes; with "All" groups there is nothing to pick.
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

  generate(): void {
    if (this.isGenerating()) {
      return;
    }
    const value = this.form.getRawValue();
    const filter = {
      GroupId: Number(value.GroupId),
      RawMaterialId: Number(value.GroupId) === ALL_ID ? ALL_ID : Number(value.RawMaterialId),
      LocationId: Number(value.LocationId),
      Balance: value.Balance,
    };
    const printed = this.describe(filter);
    this.error.set('');
    this.isGenerating.set(true);
    this.api.getRawMaterialStock(filter).subscribe({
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

  /** Legacy stores never-expiring lots as 3000-01-01 (or 1900-01-01). */
  expiry(date: string | null): string {
    if (!date) {
      return '';
    }
    const year = Number(date.substring(0, 4));
    if (year >= 2999 || year <= 1900) {
      return 'No expiry';
    }
    return displayDate(date);
  }

  private describe(filter: { GroupId: number; RawMaterialId: number; LocationId: number; Balance: StockBalanceFilter }): ReportFilter[] {
    const lookups = this.lookups();
    const name = (list: { Id: number; Name: string }[] | undefined, id: number) => list?.find((o) => o.Id === id)?.Name ?? String(id);
    const location =
      filter.LocationId === ALL_ID ? 'All' : filter.LocationId === WAREHOUSE_ID ? 'Warehouse' : name(lookups?.Kitchens, filter.LocationId);
    const result: ReportFilter[] = [
      { label: 'Kitchen', value: location },
      { label: 'Material group', value: filter.GroupId === ALL_ID ? 'All' : name(lookups?.Groups, filter.GroupId) },
    ];
    if (filter.RawMaterialId !== ALL_ID) {
      result.push({ label: 'Raw material', value: name(lookups?.Materials, filter.RawMaterialId) });
    }
    result.push({ label: 'Stock', value: this.balanceLabels[filter.Balance] });
    return result;
  }
}
