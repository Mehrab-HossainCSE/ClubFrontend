import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { NonSaleableInventoryHistory, NonSaleableInventoryOperationData } from '../shared/back-office.models';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

type Operation = 'purchase' | 'damage';
interface DraftLine { ItemId: number; ItemName: string; CategoryName: string; Quantity: number; CostValue: number; BalanceQty: number; }

@Component({ selector: 'app-non-saleable-inventory-operations', imports: [FormsModule, DecimalPipe, DatePipe, GridDirective, GridPagerComponent], templateUrl: './non-saleable-inventory-operations.component.html' })
export class NonSaleableInventoryOperationsComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly route = inject(ActivatedRoute);
  readonly operation = (this.route.snapshot.data['operation'] ?? 'purchase') as Operation;
  readonly damage = this.operation === 'damage';
  readonly data = signal<NonSaleableInventoryOperationData | null>(null);
  readonly history = signal<NonSaleableInventoryHistory[]>([]);
  readonly draft = signal<DraftLine[]>([]);
  readonly categoryId = signal<number | null>(null);
  readonly itemId = signal<number | null>(null);
  readonly quantity = signal('');
  readonly costValue = signal('');
  readonly remarks = signal('');
  readonly fromDate = signal(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  readonly toDate = signal(new Date().toISOString().slice(0, 10));
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly filteredItems = computed(() => this.data()?.Items.filter((item) => item.CategoryId === this.categoryId()) ?? []);
  readonly totalQty = computed(() => this.draft().reduce((sum, line) => sum + line.Quantity, 0));
  readonly totalValue = computed(() => this.draft().reduce((sum, line) => sum + line.Quantity * line.CostValue, 0));

  ngOnInit(): void { this.load(); this.loadHistory(); }
  load(): void {
    this.api.getNonSaleableInventoryOperation(this.damage).subscribe({ next: (data) => this.data.set(data), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load non-salable inventory.")) });
  }
  selectItem(id: number | null): void {
    this.itemId.set(id);
    const item = this.data()?.Items.find((row) => row.Id === id);
    this.costValue.set(item ? String(item.CostValue) : '');
  }
  stockFor(itemId: number): number { return this.data()?.Stocks.find((row) => row.ItemId === itemId)?.BalanceQty ?? 0; }
  addLine(): void {
    const item = this.data()?.Items.find((row) => row.Id === this.itemId());
    const qty = Number(this.quantity()); const cost = Number(this.costValue());
    if (!item || qty <= 0 || !Number.isFinite(qty) || cost <= 0 || !Number.isFinite(cost)) { this.error.set('Select a category and item, then enter a quantity and cost above zero.'); return; }
    const previous = this.draft().find((line) => line.ItemId === item.Id);
    if (previous) this.draft.update((rows) => rows.map((line) => line.ItemId === item.Id ? { ...line, Quantity: line.Quantity + qty } : line));
    else this.draft.update((rows) => [...rows, { ItemId: item.Id, ItemName: item.Name, CategoryName: item.CategoryName, Quantity: qty, CostValue: cost, BalanceQty: this.stockFor(item.Id) }]);
    this.quantity.set(''); this.error.set('');
  }
  removeLine(itemId: number): void { this.draft.update((rows) => rows.filter((line) => line.ItemId !== itemId)); }
  post(): void {
    if (!this.draft().length) { this.error.set('Add at least one inventory item before posting.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.postNonSaleableInventoryOperation(this.damage, { Remarks: this.remarks().trim(), Lines: this.draft().map((line) => ({ ItemId: line.ItemId, Quantity: line.Quantity, CostValue: line.CostValue })) }).subscribe({
      next: (result) => { this.busy.set(false); if (result.HasError) { this.error.set(result.Messages?.[0] ?? 'Unable to post the inventory challan.'); return; } this.message.set(`${result.Messages?.[0] ?? 'Challan posted successfully.'}${result.Data?.ChallanNo ? ` (${result.Data.ChallanNo})` : ''}`); this.draft.set([]); this.remarks.set(''); this.load(); this.loadHistory(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post the inventory challan.")); },
    });
  }
  loadHistory(): void {
    if (this.fromDate() > this.toDate()) { this.error.set('From date cannot be after To date.'); return; }
    this.api.getNonSaleableInventoryHistory(this.damage, this.fromDate(), this.toDate()).subscribe({ next: (rows) => this.history.set(rows), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load challan history.")) });
  }
}
