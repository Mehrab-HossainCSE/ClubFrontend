import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { PreparationDonationData, PreparationDonationRequest } from '../shared/back-office.models';

@Component({ selector: 'app-preparation-item-donation', imports: [FormsModule, DecimalPipe, DatePipe], templateUrl: './preparation-item-donation.component.html' })
export class PreparationItemDonationComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  readonly data = signal<PreparationDonationData | null>(null);
  readonly draft = signal<PreparationDonationRequest[]>([]);
  readonly lotId = signal<number | null>(null);
  readonly quantity = signal('');
  readonly remarks = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly selectedLot = computed(() => this.data()?.Lots.find((lot) => lot.Id === this.lotId()) ?? null);
  readonly totalQty = computed(() => this.draft().reduce((total, row) => total + row.ItemQty, 0));
  ngOnInit(): void { this.load(); }
  load(): void { this.api.getPreparationDonationData().subscribe({ next: (data) => this.data.set(data), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load production batches.")) }); }
  add(): void {
    const lot = this.selectedLot(); const qty = Number(this.quantity());
    if (!lot || qty <= 0) { this.error.set('Select a production batch and enter a quantity above zero.'); return; }
    const already = this.draft().filter((row) => row.ItemId === lot.ItemId).reduce((sum, row) => sum + row.ItemQty, 0);
    if (already + qty > this.availableForItem(lot.ItemId)) { this.error.set('Donation quantity exceeds the available preparation item stock.'); return; }
    this.draft.update((rows) => [...rows, { ItemId: lot.ItemId, ItemQty: qty, Remarks: '' }]); this.quantity.set(''); this.error.set('');
  }
  availableForItem(itemId: string): number { return this.data()?.Lots.filter((lot) => lot.ItemId === itemId).reduce((sum, lot) => sum + lot.ItemQty, 0) ?? 0; }
  itemName(itemId: string): string { return this.data()?.Lots.find((lot) => lot.ItemId === itemId)?.ItemName ?? itemId; }
  unitName(itemId: string): string { return this.data()?.Lots.find((lot) => lot.ItemId === itemId)?.UnitName ?? ''; }
  remove(index: number): void { this.draft.update((rows) => rows.filter((_, i) => i !== index)); }
  save(): void {
    if (!this.draft().length) { this.error.set('Add at least one donation line.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.savePreparationDonations({ Remarks: this.remarks().trim(), Donations: this.draft() }).subscribe({
      next: (result) => { this.busy.set(false); if (result.HasError) { this.error.set(result.Messages?.[0] ?? 'Unable to save donation.'); return; } this.message.set(result.Messages?.[0] ?? 'Donation saved successfully.'); this.draft.set([]); this.remarks.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't save the donation.")); },
    });
  }
}
