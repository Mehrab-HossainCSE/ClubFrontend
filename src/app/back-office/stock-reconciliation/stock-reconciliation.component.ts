import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { StockReconciliationData, StockReconciliationHistory, StockReconciliationLot } from '../shared/back-office.models';

@Component({ selector: 'app-stock-reconciliation', imports: [FormsModule, DecimalPipe, DatePipe], templateUrl: './stock-reconciliation.component.html' })
export class StockReconciliationComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  readonly data = signal<StockReconciliationData | null>(null);
  readonly lots = signal<StockReconciliationLot[]>([]);
  readonly history = signal<StockReconciliationHistory[]>([]);
  readonly report = signal<StockReconciliationLot[] | null>(null);
  readonly shopId = signal<number | null>(null);
  readonly groupId = signal(0);
  readonly rawMaterialId = signal(0);
  readonly fromDate = signal(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  readonly toDate = signal(new Date().toISOString().slice(0, 10));
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly totalImbalance = computed(() => this.lots().reduce((sum, lot) => sum + lot.ImbalanceQty, 0));
  ngOnInit(): void { this.load(); }
  load(): void { this.api.getStockReconciliationData().subscribe({ next: (data) => { this.data.set(data); }, error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load stock reconciliation data.")) }); }
  loadLots(): void {
    const shopId = this.shopId(); if (!shopId) { this.error.set('Select a warehouse or kitchen.'); return; }
    this.busy.set(true); this.error.set(''); this.report.set(null);
    this.api.getStockReconciliationLots(shopId, this.groupId(), this.rawMaterialId()).subscribe({
      next: (lots) => { this.busy.set(false); this.lots.set(lots.map((lot) => ({ ...lot, PhysicalQty: null }))); if (!lots.length) this.message.set('No raw material stock was found for the selected filters.'); else this.message.set(''); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't load stock lots.")); },
    });
  }
  setPhysical(index: number, value: string | number): void {
    this.lots.update((rows) => rows.map((row, i) => i === index ? { ...row, PhysicalQty: value === '' ? null : Number(value), ImbalanceQty: (value === '' ? row.StockQty : Number(value)) - row.StockQty } : row));
  }
  preview(): void { if (!this.lots().length) { this.error.set('Load stock lots before previewing.'); return; } this.report.set(this.lots()); setTimeout(() => window.print(), 0); }
  save(): void {
    const shopId = this.shopId(); const rows = this.lots();
    if (!shopId || !rows.length) { this.error.set('Load stock lots before submitting reconciliation.'); return; }
    if (!this.password()) { this.error.set('Enter the authorization password to submit reconciliation.'); return; }
    if (rows.some((row) => row.PhysicalQty === null || !Number.isFinite(row.PhysicalQty) || row.PhysicalQty < 0)) { this.error.set('Enter a valid physical quantity for every stock lot.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.saveStockReconciliation({ ShopId: shopId, AuthorizationPassword: this.password(), Lines: rows.map((row) => ({ RawMaterialId: row.RawMaterialId, ExpireDate: row.ExpireDate, StockQty: row.StockQty, PhysicalQty: row.PhysicalQty ?? 0 })) }).subscribe({
      next: (result) => { this.busy.set(false); if (result.HasError) { this.error.set(result.Messages?.[0] ?? 'Stock reconciliation failed.'); return; } this.message.set(`${result.Messages?.[0] ?? 'Stock reconciliation done successfully.'} ${result.Data?.StockReconciliationNo ?? ''}`); this.password.set(''); this.lots.set([]); this.report.set(null); this.loadHistory(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, 'Stock reconciliation failed.')); },
    });
  }
  loadHistory(): void {
    if (this.fromDate() > this.toDate()) { this.error.set('From date cannot be after To date.'); return; }
    this.api.getStockReconciliationHistory(this.fromDate(), this.toDate()).subscribe({ next: (rows) => this.history.set(rows), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load reconciliation history.")) });
  }
  openReport(no: string): void { this.api.getStockReconciliationReport(no).subscribe({ next: (rows) => this.report.set(rows), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load the reconciliation report.")) }); }
}
