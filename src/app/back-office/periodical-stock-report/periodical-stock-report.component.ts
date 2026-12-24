import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { displayPeriod, isoDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import { ALL_ID, PeriodicalStockRow, ReportFilter, ReportResponse, StockReportLookups, WAREHOUSE_ID } from '../shared/report.models';
import { StockReportApiService } from '../shared/stock-report-api.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';
import { groupedRows } from '../shared/grid/grouped-rows';

const FORBIDDEN = 'Your account does not have access to this report.';

/** Column headings for the movement columns; they mean different things in the warehouse and in a kitchen. */
interface MovementLabels {
  issued: string;
  issueReturned: string;
  returned: string;
  showDamage: boolean;
}

const WAREHOUSE_LABELS: MovementLabels = {
  issued: 'Issued to kitchens',
  issueReturned: 'Kitchen returns',
  returned: 'Supplier returns',
  showDamage: true,
};

const KITCHEN_LABELS: MovementLabels = {
  issued: 'Used in sales',
  issueReturned: 'Voided sales',
  returned: 'Returned to warehouse',
  showDamage: false,
};

interface StockGroup {
  name: string;
  rows: PeriodicalStockRow[];
  value: number;
}

function periodValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('FromDate')?.value as string;
  const to = group.get('ToDate')?.value as string;
  return from && to && from > to ? { period: true } : null;
}

/**
 * Reports > Stock Report > Periodical Stock Report (legacy PeriodicalStockReportController, R026).
 * Opening, movement and closing per raw material for the warehouse or one kitchen, grouped by material group.
 */
@Component({
  selector: 'app-periodical-stock-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent, GridDirective, GridPagerComponent],
  templateUrl: './periodical-stock-report.component.html',
})
export class PeriodicalStockReportComponent implements OnInit {
  private readonly api = inject(StockReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly ALL = ALL_ID;
  readonly WAREHOUSE = WAREHOUSE_ID;

  readonly form = this.fb.nonNullable.group(
    {
      LocationId: [0, Validators.min(1)],
      FromDate: [isoDate(), Validators.required],
      ToDate: [isoDate(), Validators.required],
      GroupId: [ALL_ID],
      RawMaterialId: [{ value: ALL_ID, disabled: true }],
      HideIdle: [true],
    },
    { validators: periodValidator },
  );
  readonly submitted = signal(false);

  readonly lookups = signal<StockReportLookups | null>(null);
  readonly isLoadingLookups = signal(true);
  readonly lookupError = signal('');

  readonly isGenerating = signal(false);
  readonly error = signal('');
  readonly report = signal<ReportResponse<PeriodicalStockRow> | null>(null);
  readonly reportFilters = signal<ReportFilter[]>([]);
  readonly labels = signal<MovementLabels>(WAREHOUSE_LABELS);
  readonly hideIdle = signal(true);

  private readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });

  readonly materials = computed(() => {
    const groupId = Number(this.groupId());
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((m) => m.GroupId === groupId);
  });

  readonly groups = computed<StockGroup[]>(() => {
    const byGroup = new Map<string, StockGroup>();
    for (const row of this.report()?.Rows ?? []) {
      if (this.hideIdle() && this.isIdle(row)) {
        continue;
      }
      let group = byGroup.get(row.GroupName);
      if (!group) {
        group = { name: row.GroupName || 'No group', rows: [], value: 0 };
        byGroup.set(row.GroupName, group);
      }
      group.rows.push(row);
      group.value += this.closingValue(row);
    }
    return [...byGroup.values()];
  });

  /** The rows of every group in one list, for the pages. */
  readonly reportRows = computed(() => groupedRows(this.groups(), (group) => group.rows));

  readonly totalValue = computed(() => this.groups().reduce((sum, g) => sum + g.value, 0));
  readonly rowCount = computed(() => this.groups().reduce((sum, g) => sum + g.rows.length, 0));
  readonly columnCount = computed(() => (this.labels().showDamage ? 14 : 13));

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

  closingValue(row: PeriodicalStockRow): number {
    return row.Closing * row.CPU;
  }

  /** No stock at either end and nothing moved. */
  private isIdle(row: PeriodicalStockRow): boolean {
    return [row.Opening, row.Received, row.Issued, row.IssueReturned, row.Damaged, row.Returned, row.Gain, row.Loss, row.Closing].every(
      (qty) => Math.abs(qty) < 0.0005,
    );
  }

  locationError(): string {
    const control = this.form.controls.LocationId;
    return (control.touched || this.submitted()) && control.invalid ? 'Choose the warehouse or a kitchen.' : '';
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
      const controls = this.form.controls;
      const first = controls.LocationId.invalid ? 'periodical-location' : controls.FromDate.invalid ? 'periodical-from' : 'periodical-to';
      document.getElementById(first)?.focus();
      return;
    }
    const value = this.form.getRawValue();
    const groupId = Number(value.GroupId);
    const filter = {
      FromDate: value.FromDate,
      ToDate: value.ToDate,
      GroupId: groupId,
      RawMaterialId: groupId === ALL_ID ? ALL_ID : Number(value.RawMaterialId),
      LocationId: Number(value.LocationId),
    };
    const printed = this.describe(filter, value.HideIdle);
    this.error.set('');
    this.isGenerating.set(true);
    this.api.getPeriodicalStock(filter).subscribe({
      next: (result) => {
        this.isGenerating.set(false);
        if (!result.Data) {
          this.error.set(result.Messages?.[0] ?? "Couldn't make the report. Try again.");
          return;
        }
        this.labels.set(filter.LocationId === WAREHOUSE_ID ? WAREHOUSE_LABELS : KITCHEN_LABELS);
        this.hideIdle.set(value.HideIdle);
        this.reportFilters.set(printed);
        this.report.set(result.Data);
      },
      error: (error) => {
        this.isGenerating.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't make the report. Try again.", FORBIDDEN));
      },
    });
  }

  private describe(
    filter: { FromDate: string; ToDate: string; GroupId: number; RawMaterialId: number; LocationId: number },
    hideIdle: boolean,
  ): ReportFilter[] {
    const lookups = this.lookups();
    const name = (list: { Id: number; Name: string }[] | undefined, id: number) => list?.find((o) => o.Id === id)?.Name ?? String(id);
    const result: ReportFilter[] = [
      { label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) },
      { label: 'Location', value: filter.LocationId === WAREHOUSE_ID ? 'Warehouse' : name(lookups?.Kitchens, filter.LocationId) },
      { label: 'Material group', value: filter.GroupId === ALL_ID ? 'All' : name(lookups?.Groups, filter.GroupId) },
    ];
    if (filter.RawMaterialId !== ALL_ID) {
      result.push({ label: 'Raw material', value: name(lookups?.Materials, filter.RawMaterialId) });
    }
    if (hideIdle) {
      result.push({ label: 'Items', value: 'With stock or movement only' });
    }
    return result;
  }
}
