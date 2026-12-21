import { Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { PreparationItemData, PreparationItemPreview } from '../shared/back-office.models';

@Component({ selector: 'app-preparation-item', imports: [FormsModule, DecimalPipe], templateUrl: './preparation-item.component.html' })
export class PreparationItemComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  readonly data = signal<PreparationItemData | null>(null);
  readonly preview = signal<PreparationItemPreview | null>(null);
  readonly itemId = signal<number | null>(null);
  readonly requisitionCode = signal<number | null>(null);
  readonly batchQty = signal('');
  readonly expiryDate = signal(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  readonly remarks = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  ngOnInit(): void { this.load(); }
  selectRequisition(code: number | null): void { this.requisitionCode.set(code); if (code) this.itemId.set(code); this.preview.set(null); }
  load(): void { this.api.getPreparationItemData().subscribe({ next: (data) => this.data.set(data), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load preparation items.")) }); }
  previewRecipe(): void {
    const id = this.itemId(); const qty = Number(this.batchQty());
    if (!id || qty <= 0) { this.error.set('Select a preparation item and enter a batch quantity above zero.'); return; }
    this.busy.set(true); this.error.set(''); this.preview.set(null);
    this.api.previewPreparationItem(id, qty).subscribe({ next: (result) => { this.busy.set(false); if (result.HasError) this.error.set(result.Messages?.[0] ?? 'Unable to preview recipe.'); else this.preview.set(result.Data ?? null); }, error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't calculate recipe requirements.")); } });
  }
  save(): void {
    if (!this.preview()) { this.error.set('Preview the recipe before saving production.'); return; }
    if (!this.expiryDate() || this.expiryDate() < new Date().toISOString().slice(0, 10)) { this.error.set('Enter an expiry date today or later.'); return; }
    const itemId = this.itemId(); if (!itemId) return;
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.savePreparationItem({ ItemId: itemId, BatchQty: Number(this.batchQty()), ExpiryDate: this.expiryDate(), Remarks: this.remarks().trim(), RequisitionCode: this.requisitionCode() }).subscribe({
      next: (result) => { this.busy.set(false); if (result.HasError) { this.error.set(result.Messages?.[0] ?? 'Unable to save production.'); return; } this.message.set(`Production batch ${result.Data?.BatchNo ?? ''} saved.`); this.preview.set(null); this.batchQty.set(''); this.remarks.set(''); this.requisitionCode.set(null); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't save preparation item production.")); },
    });
  }
}
