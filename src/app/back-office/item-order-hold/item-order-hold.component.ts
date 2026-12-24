import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { KitchenApiService } from '../shared/kitchen-api.service';
import { ItemHold } from '../shared/kitchen.models';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** The API takes at most this many changes in one save. */
const MAX_CHANGES = 2000;

type Filter = 'all' | 'active' | 'hold';

/**
 * Item Order Hold: legacy frmItemOrderHold. Puts sale items on hold (Items.IsActive = N) so they can't be ordered,
 * or makes them available again. Changes are kept while searching and saved together.
 */
@Component({
  selector: 'app-item-order-hold',
  imports: [GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './item-order-hold.component.html',
})
export class ItemOrderHoldComponent implements OnInit {
  private readonly api = inject(KitchenApiService);
  private readonly confirm = inject(ConfirmService);

  readonly maxChanges = MAX_CHANGES;
  readonly items = signal<ItemHold[]>([]);
  /** Unsaved changes: item id → new IsActive. An item set back to its saved value is dropped. */
  readonly pending = signal<ReadonlyMap<string, boolean>>(new Map());
  readonly search = signal('');
  readonly filter = signal<Filter>('all');
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly pendingCount = computed(() => this.pending().size);
  readonly holdCount = computed(() => this.items().filter((i) => !this.activeOf(i)).length);
  readonly visibleItems = computed(() => {
    const term = this.search().trim().toLowerCase();
    const filter = this.filter();
    return this.items().filter((i) => {
      const active = this.activeOf(i);
      if (filter === 'active' && !active) return false;
      if (filter === 'hold' && active) return false;
      return !term || i.ItemName.toLowerCase().includes(term) || i.ItemId.toLowerCase().includes(term);
    });
  });

  ngOnInit(): void {
    this.load();
  }

  async reload(): Promise<void> {
    if (this.pendingCount() > 0) {
      const yes = await this.confirm.ask(`Discard ${this.changesText()} and reload?`, {
        title: 'Unsaved changes',
        yesLabel: 'Discard and reload',
        noLabel: 'Keep editing',
        danger: true,
      });
      if (!yes) return;
    }
    this.clearStatus();
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getHoldItems().subscribe({
      next: (items) => {
        this.items.set(items ?? []);
        this.pending.set(new Map());
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the items. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  activeOf(item: ItemHold): boolean {
    return this.pending().get(item.ItemId) ?? item.IsActive;
  }

  isChanged(item: ItemHold): boolean {
    return this.pending().has(item.ItemId);
  }

  setActive(item: ItemHold, active: boolean): void {
    if (this.isSaving()) return;
    const next = new Map(this.pending());
    if (active === item.IsActive) next.delete(item.ItemId);
    else next.set(item.ItemId, active);
    this.pending.set(next);
    this.message.set('');
    this.error.set('');
  }

  /** Puts every item shown (after search and filter) on hold, or makes them all available. */
  setAllVisible(active: boolean): void {
    if (this.isSaving()) return;
    const next = new Map(this.pending());
    for (const item of this.visibleItems()) {
      if (active === item.IsActive) next.delete(item.ItemId);
      else next.set(item.ItemId, active);
    }
    this.pending.set(next);
    this.message.set('');
    this.error.set('');
  }

  async discard(): Promise<void> {
    if (this.pendingCount() === 0 || this.isSaving()) return;
    const yes = await this.confirm.ask(`Discard ${this.changesText()}?`, {
      title: 'Discard changes',
      yesLabel: 'Discard',
      noLabel: 'Keep editing',
      danger: true,
    });
    if (!yes) return;
    this.pending.set(new Map());
    this.clearStatus();
  }

  save(): void {
    if (this.isSaving()) return;
    this.clearStatus();
    const changes = [...this.pending()].map(([ItemId, IsActive]) => ({ ItemId, IsActive }));
    if (changes.length === 0) {
      this.error.set('There are no changes to save.');
      return;
    }
    if (changes.length > MAX_CHANGES) {
      this.error.set(`Too many changes to save at once (${changes.length}). Save at most ${MAX_CHANGES} at a time.`);
      return;
    }
    this.isSaving.set(true);
    this.api.saveHold(changes).subscribe({
      next: (result) => {
        const saved = new Map(changes.map((c) => [c.ItemId, c.IsActive]));
        this.items.update((items) => items.map((i) => (saved.has(i.ItemId) ? { ...i, IsActive: saved.get(i.ItemId)! } : i)));
        this.pending.set(new Map());
        this.isSaving.set(false);
        this.message.set(result.Messages?.[0] ?? 'Saved.');
      },
      error: (error) => {
        // Nothing was saved; the changes stay so the user can try again.
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the changes. Nothing was saved; try again.", FORBIDDEN));
      },
    });
  }

  private changesText(): string {
    const n = this.pendingCount();
    return n === 1 ? '1 unsaved change' : `${n} unsaved changes`;
  }

  private clearStatus(): void {
    this.message.set('');
    this.error.set('');
  }
}
