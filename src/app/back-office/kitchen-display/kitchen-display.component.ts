import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FoDialogComponent } from '../../front-office/shared/fo-dialog.component';
import { KitchenApiService } from '../shared/kitchen-api.service';
import { KitchenDisplayData, KitchenOrder, KitchenVoidLine } from '../shared/kitchen.models';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Legacy refreshed every 20 seconds. */
const REFRESH_MS = 20_000;
/** The kitchen an admin picked stays on this device. */
const KITCHEN_KEY = 'club.kitchenDisplay.kitchenId';

interface Column {
  status: string;
  title: string;
  action: string;
}

interface VoidDialog {
  order: KitchenOrder;
  isReject: boolean;
  lines: KitchenVoidLine[];
  selected: Set<string>;
  isLoading: boolean;
  isSaving: boolean;
  error: string;
}

/**
 * Kitchen Display: legacy frmKitchenDisplay. Open KOTs of the kitchen in three columns; the button on each card moves
 * it on (Start Processing, Process Complete, Serve). New orders can also be modified (void ticked items) or rejected
 * (void every item of this kitchen), with the legacy reason "Rejected by Chef".
 */
@Component({
  selector: 'app-kitchen-display',
  imports: [DatePipe, DecimalPipe, FoDialogComponent],
  templateUrl: './kitchen-display.component.html',
  styleUrl: './kitchen-display.component.scss',
})
export class KitchenDisplayComponent implements OnInit {
  private readonly api = inject(KitchenApiService);
  private readonly confirm = inject(ConfirmService);

  readonly columns: Column[] = [
    { status: 'NEW', title: 'New', action: 'Start Processing' },
    { status: 'PROCESSING', title: 'In progress', action: 'Process Complete' },
    { status: 'COMPLETE', title: 'Completed', action: 'Serve' },
  ];

  readonly data = signal<KitchenDisplayData | null>(null);
  readonly kitchenId = signal<number | null>(this.savedKitchen());
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  /** A background refresh failed; the cards shown are from the last good read. */
  readonly refreshError = signal('');
  readonly busyKot = signal('');
  readonly message = signal('');
  readonly error = signal('');
  readonly dialog = signal<VoidDialog | null>(null);

  readonly byStatus = computed(() => {
    const groups: Record<string, KitchenOrder[]> = { NEW: [], PROCESSING: [], COMPLETE: [] };
    for (const o of this.data()?.Orders ?? []) {
      (groups[o.Status] ??= []).push(o);
    }
    return groups;
  });
  readonly selectedCount = computed(() => this.dialog()?.selected.size ?? 0);

  constructor() {
    const timer = setInterval(() => this.autoRefresh(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    this.load();
  }

  load(silent = false): void {
    if (!silent) {
      this.isLoading.set(true);
      this.loadError.set('');
    }
    this.api.getOrders(this.kitchenId()).subscribe({
      next: (result) => {
        const d = result.Data ?? null;
        this.data.set(d);
        if (d && d.KitchenId !== this.kitchenId()) this.kitchenId.set(d.KitchenId);
        this.refreshError.set('');
        this.loadError.set('');
        this.isLoading.set(false);
      },
      error: (error) => {
        const text = apiErrorMessage(error, "Couldn't load the orders. Try again.", FORBIDDEN);
        if (silent && this.data()) {
          this.refreshError.set(text);
        } else if (this.kitchenId() && this.savedKitchen() === this.kitchenId()) {
          // A remembered kitchen this user may not open (or that is gone): forget it and use the user's own.
          localStorage.removeItem(KITCHEN_KEY);
          this.kitchenId.set(null);
          this.load();
          return;
        } else {
          this.loadError.set(text);
        }
        this.isLoading.set(false);
      },
    });
  }

  chooseKitchen(value: string): void {
    const id = value ? Number(value) : null;
    this.kitchenId.set(id);
    if (id) localStorage.setItem(KITCHEN_KEY, String(id));
    else localStorage.removeItem(KITCHEN_KEY);
    this.clearStatus();
    this.load();
  }

  advance(order: KitchenOrder): void {
    if (this.busyKot()) return;
    this.clearStatus();
    this.busyKot.set(order.Kot);
    this.api.advance(order.Kot, order.Status, this.kitchenId()).subscribe({
      next: (result) => {
        this.busyKot.set('');
        this.message.set(result.Messages?.[0] ?? '');
        this.load(true);
      },
      error: (error) => {
        this.busyKot.set('');
        this.error.set(apiErrorMessage(error, "Couldn't update the order. Try again.", FORBIDDEN));
        this.load(true);
      },
    });
  }

  openVoid(order: KitchenOrder, isReject: boolean): void {
    if (this.busyKot()) return;
    this.clearStatus();
    this.dialog.set({ order, isReject, lines: [], selected: new Set(), isLoading: true, isSaving: false, error: '' });
    this.api.getVoidLines(order.Kot, this.kitchenId()).subscribe({
      next: (result) => {
        const lines = result.Data?.Lines ?? [];
        // Reject ticks every item, as legacy; Modify starts with none ticked.
        const selected = new Set(isReject ? lines.filter((l) => !l.IsExtra).map((l) => this.key(l)) : []);
        this.patchDialog({ lines, selected, isLoading: false });
      },
      error: (error) => this.patchDialog({ isLoading: false, error: apiErrorMessage(error, "Couldn't load the order's items. Try again.", FORBIDDEN) }),
    });
  }

  closeVoid(): void {
    if (this.dialog()?.isSaving) return;
    this.dialog.set(null);
    this.load(true);
  }

  toggle(line: KitchenVoidLine): void {
    const d = this.dialog();
    if (!d || d.isReject || line.IsExtra) return;
    const selected = new Set(d.selected);
    const key = this.key(line);
    if (selected.has(key)) selected.delete(key);
    else selected.add(key);
    this.patchDialog({ selected, error: '' });
  }

  isSelected(line: KitchenVoidLine): boolean {
    return this.dialog()?.selected.has(this.key(line)) ?? false;
  }

  /** Options and add-ons are voided with their item. */
  followsSelected(line: KitchenVoidLine): boolean {
    return line.IsExtra && (this.dialog()?.selected.has(this.key(line)) ?? false);
  }

  async submitVoid(): Promise<void> {
    const d = this.dialog();
    if (!d || d.isSaving || d.isLoading) return;
    if (d.selected.size === 0) {
      this.patchDialog({ error: 'No Item Selected for Void' });
      return;
    }
    const yes = await this.confirm.ask('Are you sure you want to void this record?', {
      title: d.isReject ? 'Reject order' : 'Void items',
      yesLabel: d.isReject ? 'Reject' : 'Void',
      noLabel: 'Cancel',
      danger: true,
    });
    if (!yes) return;
    this.patchDialog({ isSaving: true, error: '' });
    const lines = d.lines.filter((l) => !l.IsExtra && d.selected.has(this.key(l))).map((l) => ({ ItemId: l.ItemId, ItemSl: l.ItemSl }));
    this.api.void({ Kot: d.order.Kot, KitchenId: this.kitchenId(), IsReject: d.isReject, Lines: lines }).subscribe({
      next: (result) => {
        this.dialog.set(null);
        this.message.set(result.Messages?.[0] ?? 'Invoice Voided Successfully....');
        this.load(true);
      },
      error: (error) =>
        this.patchDialog({ isSaving: false, error: apiErrorMessage(error, "Couldn't void the items. Try again.", FORBIDDEN) }),
    });
  }

  /** Options and add-ons get a "+" mark, unless their name already starts with one. */
  extraName(name: string, isExtra: boolean): string {
    return isExtra && !name.trimStart().startsWith('+') ? '+ ' + name : name;
  }

  private autoRefresh(): void {
    if (this.dialog() || this.busyKot() || this.isLoading() || document.hidden || !this.data()?.KitchenId) return;
    this.load(true);
  }

  private key(line: KitchenVoidLine): string {
    return `${line.ItemId}|${line.ItemSl}`;
  }

  private patchDialog(patch: Partial<VoidDialog>): void {
    const d = this.dialog();
    if (d) this.dialog.set({ ...d, ...patch });
  }

  private savedKitchen(): number | null {
    const value = Number(localStorage.getItem(KITCHEN_KEY));
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  private clearStatus(): void {
    this.message.set('');
    this.error.set('');
  }
}
