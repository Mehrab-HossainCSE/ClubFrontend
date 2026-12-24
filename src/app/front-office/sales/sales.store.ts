import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { MemberDto, MenuItem, MenuResponse, OrderRequest } from '../shared/front-office.models';
import { CartAddon, CartLine, CartOpenItem, CartOption, SalesState, emptySalesState } from './sales.models';
import { OPEN_ITEM_ID, buildGridRows, isDailyLimitOver, isHappyHour, screenTotals } from './sales-pricing';

/**
 * State of the sales flow and the cart. It is kept in local storage per signed-in user, so a reload or a lost
 * connection keeps the order; nothing reaches the API until the order is submitted.
 * Cart actions return the desktop's message when they are refused, or null.
 */
@Injectable()
export class SalesStore {
  private readonly authService = inject(AuthService);
  private readonly storageKey = `clubFoSales:${this.authService.currentUser()?.UserId ?? ''}`;

  readonly state = signal<SalesState>(this.load());
  readonly menu = signal<MenuResponse | null>(null);
  /** A message for the next step to show, such as why the flow came back to it. Not saved. */
  readonly notice = signal('');
  /** The order's member photo (an object URL), shown in the page header and the review. Not saved. */
  readonly memberPhoto = signal<string | null>(null);
  /** Server clock minus this device's clock, so happy hour follows the server's time. */
  private readonly clockOffset = signal(0);
  /** Ticks every 30 s so prices follow the happy-hour window while the screen is open. */
  private readonly tick = signal(Date.now());

  readonly rows = computed(() => {
    this.tick();
    const menu = this.menu();
    return menu ? buildGridRows(this.state().lines, menu, this.now()) : [];
  });

  readonly totals = computed(() => {
    const menu = this.menu();
    return screenTotals(this.rows(), this.state().serviceChargePercent, menu?.ComplimentaryCategoryId ?? '');
  });

  /** Inside the happy-hour window now (server time). */
  readonly happyHour = computed(() => {
    this.tick();
    const menu = this.menu();
    return !!menu && isHappyHour(this.now(), menu);
  });

  readonly dailyLimitOver = computed(() => {
    const member = this.state().member;
    const menu = this.menu();
    if (!member || !menu) {
      return false;
    }
    return isDailyLimitOver(member.CreditLimit, member.TodaysSale, this.totals().netAmount, menu.GlobalServiceChargePercent);
  });

  readonly selectedRow = computed(() => this.rows().find((r) => r.rowKey === this.state().selectedRowKey) ?? null);

  constructor() {
    effect(() => localStorage.setItem(this.storageKey, JSON.stringify(this.state())));
    // The store lives as long as the Sales page.
    const timer = setInterval(() => this.tick.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  now(): Date {
    return new Date(Date.now() + this.clockOffset());
  }

  setMenu(menu: MenuResponse): void {
    this.clockOffset.set(new Date(menu.ServerTime).getTime() - Date.now());
    this.menu.set(menu);
  }

  // ---------- flow ----------

  chooseArea(areaId: number, areaName: string, serviceTypeId: number, serviceName: string, serviceChargePercent: number): void {
    this.patch({ areaId, areaName, serviceTypeId, serviceName, serviceChargePercent, step: 'table' });
  }

  chooseTable(tableId: number, tableName: string): void {
    this.patch({ tableId, tableName, chairIds: [], chairNames: [], step: 'member' });
  }

  startOrder(chairIds: number[], chairNames: string[], member: MemberDto): void {
    this.patch({ chairIds, chairNames, member, step: 'menu', result: null });
  }

  goTo(step: SalesState['step']): void {
    this.patch({ step });
  }

  /** Cancel / Exit / after Send KOT: the flow starts again at the area screen. */
  reset(): void {
    this.menu.set(null);
    this.state.set(emptySalesState());
  }

  finish(result: SalesState['result']): void {
    this.state.set({ ...emptySalesState(), step: 'done', result });
  }

  // ---------- cart ----------

  select(rowKey: string | null): void {
    this.patch({ selectedRowKey: rowKey });
  }

  /** An item without options: a second add increases the existing line (TempSaleRepositories.Save). */
  addPlainItem(item: MenuItem): void {
    const existing = this.state().lines.find((l) => !l.openItem && l.itemId.toLowerCase() === item.ItemId.toLowerCase());
    if (existing) {
      this.updateLine(existing.key, (line) => ({ ...line, qty: line.qty + 1 }));
      this.select(existing.key);
      return;
    }
    this.addLine({ ...this.newLine(item.ItemId, item.ItemName) });
  }

  /** An item with options: every add is a separate line with its own options. */
  addItemWithOptions(item: MenuItem, options: CartOption[]): void {
    this.addLine({ ...this.newLine(item.ItemId, item.ItemName), options });
  }

  replaceOptions(lineKey: string, options: CartOption[]): void {
    this.updateLine(lineKey, (line) => ({ ...line, options: options.map((o) => ({ ...o })), optionsEdited: true }));
  }

  hasOpenItem(): boolean {
    return this.state().lines.some((l) => !!l.openItem);
  }

  addOpenItem(openItem: CartOpenItem): void {
    this.addLine({ ...this.newLine(OPEN_ITEM_ID, openItem.name), openItem });
  }

  addAddons(lineKey: string, addons: CartAddon[]): void {
    this.updateLine(lineKey, (line) => {
      const merged = line.addons.map((a) => ({ ...a }));
      for (const addon of addons) {
        const existing = merged.find((a) => a.addonsId === addon.addonsId);
        if (existing) {
          existing.qty += addon.qty;
        } else {
          merged.push({ ...addon });
        }
      }
      return { ...line, addons: merged };
    });
  }

  /** + and −. Changing an item's quantity sets its options to the same quantity. */
  changeQty(delta: number): string | null {
    const row = this.selectedRow();
    if (!row) {
      return 'Select an item';
    }
    if (row.kind === 'option') {
      return 'Options cannot be increased';
    }
    return this.setQty(Math.max(1, row.qty + delta));
  }

  /** ++: the quantity typed on the keypad. */
  setQty(qty: number): string | null {
    const row = this.selectedRow();
    if (!row) {
      return 'Select an item';
    }
    if (row.kind === 'option') {
      return 'Options cannot be increased';
    }
    qty = Math.min(999, Math.max(1, Math.trunc(qty)));
    if (row.kind === 'addon') {
      const addonsId = row.rowKey.split('|a|')[1];
      this.updateLine(row.lineKey, (line) => ({
        ...line,
        addons: line.addons.map((a) => (a.addonsId === addonsId ? { ...a, qty } : a)),
      }));
    } else {
      this.updateLine(row.lineKey, (line) => ({ ...line, qty, options: line.options.map((o) => ({ ...o, qty })) }));
    }
    return null;
  }

  /** Removing an item removes its options and addons; an addon can be removed alone. */
  removeSelected(): void {
    const row = this.selectedRow();
    if (!row || row.kind === 'option') {
      return;
    }
    if (row.kind === 'addon') {
      const addonsId = row.rowKey.split('|a|')[1];
      this.updateLine(row.lineKey, (line) => ({ ...line, addons: line.addons.filter((a) => a.addonsId !== addonsId) }));
      this.select(row.lineKey);
      return;
    }
    this.patch({ lines: this.state().lines.filter((l) => l.key !== row.lineKey), selectedRowKey: null });
  }

  setInstruction(lineKey: string, instructionIds: number[], instructionText: string): void {
    this.updateLine(lineKey, (line) => ({ ...line, instructionIds, instructionText }));
  }

  setPriority(lineKey: string, priority: string): void {
    this.updateLine(lineKey, (line) => ({ ...line, priority }));
  }

  /** Up / Down in the grid. */
  moveSelection(step: number): void {
    const rows = this.rows();
    if (rows.length === 0) {
      return;
    }
    const index = rows.findIndex((r) => r.rowKey === this.state().selectedRowKey);
    const next = index < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, index + step));
    this.select(rows[next].rowKey);
  }

  line(lineKey: string): CartLine | undefined {
    return this.state().lines.find((l) => l.key === lineKey);
  }

  /** The complete order as the API takes it. Prices are not sent: the server prices every line. */
  toRequest(counterId: string): OrderRequest {
    const s = this.state();
    return {
      AreaId: s.areaId ?? 0,
      ServiceChargeId: s.serviceTypeId ?? 0,
      TableId: s.tableId ?? 0,
      ChairIds: s.chairIds,
      PrvCusID: s.member?.PrvCusID ?? '',
      CounterId: counterId,
      Lines: s.lines.map((l) => ({
        ItemId: l.itemId,
        Qty: l.qty,
        Options: l.options.map((o) => ({ OptionsId: o.optionsId, GroupName: o.groupName, Qty: o.qty })),
        Addons: l.addons.map((a) => ({ AddonsId: a.addonsId, Qty: a.qty })),
        InstructionIds: l.instructionIds,
        InstructionText: l.instructionText.trim() || null,
        Priority: l.priority || null,
        OptionsEdited: l.optionsEdited,
        OpenItem: l.openItem
          ? {
              Name: l.openItem.name,
              Price: l.openItem.price,
              Cpu: l.openItem.cpu,
              ServiceChargePercent: l.openItem.serviceChargePercent,
              Department: l.openItem.department,
            }
          : null,
      })),
    };
  }

  // ---------- helpers ----------

  private newLine(itemId: string, name: string): CartLine {
    return {
      key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      itemId,
      name,
      qty: 1,
      options: [],
      addons: [],
      instructionIds: [],
      instructionText: '',
      priority: '',
      optionsEdited: false,
      openItem: null,
    };
  }

  private addLine(line: CartLine): void {
    this.patch({ lines: [...this.state().lines, line], selectedRowKey: line.key });
  }

  private updateLine(lineKey: string, change: (line: CartLine) => CartLine): void {
    this.patch({ lines: this.state().lines.map((l) => (l.key === lineKey ? change(l) : l)) });
  }

  private patch(change: Partial<SalesState>): void {
    this.state.update((s) => ({ ...s, ...change }));
  }

  private load(): SalesState {
    try {
      const saved = localStorage.getItem(this.storageKey);
      return saved ? { ...emptySalesState(), ...(JSON.parse(saved) as SalesState) } : emptySalesState();
    } catch {
      return emptySalesState();
    }
  }
}
