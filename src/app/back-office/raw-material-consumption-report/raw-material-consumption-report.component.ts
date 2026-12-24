import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { displayDate, displayPeriod, isoDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';
import { ALL_ID, RawMaterialConsumptionReport, RawMaterialConsumptionRow, ReportFilter, StockReportLookups } from '../shared/report.models';
import { StockReportApiService } from '../shared/stock-report-api.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';
import { groupedRows } from '../shared/grid/grouped-rows';

const FORBIDDEN = 'Your account does not have access to this report.';

type ReportType = 'Summary' | 'Details';

interface InvoiceGroup {
  invoice: string;
  date: string;
  rows: RawMaterialConsumptionRow[];
  saleValue: number;
  cost: number;
}

interface SummaryLine {
  rawMaterialName: string;
  unitName: string;
  usedQty: number;
  returnedQty: number;
  cost: number;
}

interface SummaryItem {
  key: string;
  itemName: string;
  price: number;
  saleQty: number;
  saleValue: number;
  cost: number;
  lines: SummaryLine[];
}

/** Start date must not be after the end date (legacy: "Start Date Can not be greater than End Date..."). */
function periodValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('FromDate')?.value as string;
  const to = group.get('ToDate')?.value as string;
  return from && to && from > to ? { period: true } : null;
}

/**
 * Reports > Stock Report > RawMaterial Consumption Report (legacy FrmRawMaterialConsumtionController, R002).
 * Raw materials used by the items sold in a period (GetRawMaterialConsumtion). Details lists them by invoice;
 * Summary adds them up per sold item and price (as legacy) and lists the non-inventory items sold.
 */
@Component({
  selector: 'app-raw-material-consumption-report',
  imports: [ReactiveFormsModule, DecimalPipe, ReportSheetComponent, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-consumption-report.component.html',
})
export class RawMaterialConsumptionReportComponent implements OnInit {
  private readonly api = inject(StockReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly ALL = ALL_ID;
  readonly displayDate = displayDate;

  readonly form = this.fb.nonNullable.group(
    {
      Type: ['Details' as ReportType],
      FromDate: [isoDate(), Validators.required],
      ToDate: [isoDate(), Validators.required],
      KitchenId: [ALL_ID],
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
  readonly report = signal<RawMaterialConsumptionReport | null>(null);
  readonly reportType = signal<ReportType>('Details');
  readonly reportFilters = signal<ReportFilter[]>([]);

  private readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });

  readonly materials = computed(() => {
    const groupId = Number(this.groupId());
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((m) => m.GroupId === groupId);
  });

  /** Details: one block per invoice, in the procedure's order (invoice, sold item). */
  readonly invoices = computed<InvoiceGroup[]>(() => {
    const byInvoice = new Map<string, InvoiceGroup>();
    for (const row of this.report()?.Rows ?? []) {
      let group = byInvoice.get(row.Invoice);
      if (!group) {
        group = { invoice: row.Invoice, date: row.SaleDT ?? '', rows: [], saleValue: 0, cost: 0 };
        byInvoice.set(row.Invoice, group);
      }
      group.rows.push(row);
      group.saleValue += row.SaleQty * row.SaleItemPrice;
      group.cost += row.RawMaterialCPU;
    }
    return [...byInvoice.values()];
  });

  /** The rows of every group in one list, for the pages. */
  readonly reportRows = computed(() => groupedRows(this.invoices(), (group) => group.rows));

  /** Summary: legacy groups by sold item, raw material, unit and sale price. */
  readonly summaryItems = computed<SummaryItem[]>(() => {
    const items = new Map<string, SummaryItem>();
    for (const row of this.report()?.Rows ?? []) {
      const key = `${row.SaleItemName}\u0000${row.SaleItemPrice}`;
      let item = items.get(key);
      if (!item) {
        item = { key, itemName: row.SaleItemName, price: row.SaleItemPrice, saleQty: 0, saleValue: 0, cost: 0, lines: [] };
        items.set(key, item);
      }
      item.saleQty += row.SaleQty;
      item.saleValue += row.SaleQty * row.SaleItemPrice;
      item.cost += row.RawMaterialCPU;
      let line = item.lines.find((l) => l.rawMaterialName === row.RawMaterialName && l.unitName === row.UnitName);
      if (!line) {
        line = { rawMaterialName: row.RawMaterialName, unitName: row.UnitName, usedQty: 0, returnedQty: 0, cost: 0 };
        item.lines.push(line);
      }
      line.usedQty += row.RawMaterialSQty;
      line.returnedQty += row.RawMaterialRQty;
      line.cost += row.RawMaterialCPU;
    }
    const sorted = [...items.values()].sort((a, b) => a.itemName.localeCompare(b.itemName) || a.price - b.price);
    for (const item of sorted) {
      item.lines.sort((a, b) => a.rawMaterialName.localeCompare(b.rawMaterialName));
    }
    return sorted;
  });

  readonly totalSaleValue = computed(() => (this.report()?.Rows ?? []).reduce((sum, r) => sum + r.SaleQty * r.SaleItemPrice, 0));
  readonly totalCost = computed(() => (this.report()?.Rows ?? []).reduce((sum, r) => sum + r.RawMaterialCPU, 0));
  readonly costPercent = computed(() => (this.totalSaleValue() ? (this.totalCost() / this.totalSaleValue()) * 100 : 0));

  readonly nonInventory = computed(() => this.report()?.NonInventory ?? []);
  readonly nonInventoryTotals = computed(() =>
    this.nonInventory().reduce(
      (t, r) => ({
        qty: t.qty + r.SaleQty,
        discount: t.discount + r.DiscAmount,
        serviceCharge: t.serviceCharge + r.ServiceCharge,
        vat: t.vat + r.Vat,
        amount: t.amount + r.SaleAmount,
      }),
      { qty: 0, discount: 0, serviceCharge: 0, vat: 0, amount: 0 },
    ),
  );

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
      const first = this.form.controls.FromDate.invalid ? 'consumption-from' : 'consumption-to';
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
      KitchenId: Number(value.KitchenId),
      Summary: value.Type === 'Summary',
    };
    const printed = this.describe(filter);
    this.error.set('');
    this.isGenerating.set(true);
    this.api.getRawMaterialConsumption(filter).subscribe({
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

  private describe(filter: { FromDate: string; ToDate: string; GroupId: number; RawMaterialId: number; KitchenId: number }): ReportFilter[] {
    const lookups = this.lookups();
    const name = (list: { Id: number; Name: string }[] | undefined, id: number) => list?.find((o) => o.Id === id)?.Name ?? String(id);
    const result: ReportFilter[] = [
      { label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) },
      { label: 'Kitchen', value: filter.KitchenId === ALL_ID ? 'All' : name(lookups?.Kitchens, filter.KitchenId) },
      { label: 'Material group', value: filter.GroupId === ALL_ID ? 'All' : name(lookups?.Groups, filter.GroupId) },
    ];
    if (filter.RawMaterialId !== ALL_ID) {
      result.push({ label: 'Raw material', value: name(lookups?.Materials, filter.RawMaterialId) });
    }
    return result;
  }
}
