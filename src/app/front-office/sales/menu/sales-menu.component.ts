import { DecimalPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../shared/api-error';
import { ConfirmService } from '../../shared/confirm.service';
import { CounterSettingsService } from '../../shared/counter-settings.service';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { FrontOfficeApiService } from '../../shared/front-office-api.service';
import { MenuItem, MenuOptionGroup } from '../../shared/front-office.models';
import { AddonsDialogComponent } from '../dialogs/addons-dialog.component';
import { InstructionDialogComponent } from '../dialogs/instruction-dialog.component';
import { KeypadDialogComponent } from '../dialogs/keypad-dialog.component';
import { OpenItemDialogComponent } from '../dialogs/open-item-dialog.component';
import { OptionsDialogComponent } from '../dialogs/options-dialog.component';
import { PinDialogComponent } from '../dialogs/pin-dialog.component';
import { CartAddon, CartOpenItem, CartOption } from '../sales.models';
import { CategoryColour, GridRow, categoryColour, itemPrice, nameTone } from '../sales-pricing';
import { SalesStore } from '../sales.store';
import { FoThumbComponent } from '../thumb/fo-thumb.component';

type OptionsMode = { kind: 'add'; item: MenuItem } | { kind: 'edit'; item: MenuItem; lineKey: string };
type KeypadMode = 'qty' | 'priority';

/** Legacy SalesNewMenuUI: categories, items, the order grid with its line actions, totals, Submit / Cancel / Exit. */
@Component({
  selector: 'app-sales-menu',
  imports: [
    DecimalPipe,
    FoDialogComponent,
    FoThumbComponent,
    OptionsDialogComponent,
    AddonsDialogComponent,
    OpenItemDialogComponent,
    InstructionDialogComponent,
    KeypadDialogComponent,
    PinDialogComponent,
  ],
  templateUrl: './sales-menu.component.html',
  styleUrls: ['./sales-menu.component.scss', './menu-items.scss', './order-panel.scss', './order-review.scss'],
})
export class SalesMenuComponent implements OnInit {
  readonly store = inject(SalesStore);
  private readonly api = inject(FrontOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly counterSettings = inject(CounterSettingsService);

  readonly waiterName = input('');
  readonly counterId = this.counterSettings.counterId;

  readonly menu = this.store.menu;
  readonly state = this.store.state;
  readonly isLoading = signal(false);
  readonly loadError = signal('');
  readonly message = signal('');

  readonly categoryId = signal('');
  readonly categoryImages = signal<Record<string, string | null>>({});
  readonly itemImages = signal<Record<string, string | null>>({});
  readonly memberPhoto = this.store.memberPhoto;

  readonly categories = computed(() => this.menu()?.Categories ?? []);
  readonly items = computed(() =>
    (this.menu()?.Items ?? [])
      .filter((i) => i.CategoryId.trim() === this.categoryId())
      .sort((a, b) => a.ItemName.localeCompare(b.ItemName))
  );
  readonly category = computed(() => this.categories().find((c) => c.CategoryId.trim() === this.categoryId()) ?? null);

  // dialogs
  readonly optionsMode = signal<OptionsMode | null>(null);
  readonly optionsGroups = computed<MenuOptionGroup[]>(() => {
    const mode = this.optionsMode();
    return mode ? this.groupsOf(mode.item) : [];
  });
  readonly optionsInitial = computed<CartOption[]>(() => {
    const mode = this.optionsMode();
    return mode?.kind === 'edit' ? (this.store.line(mode.lineKey)?.options ?? []) : [];
  });
  readonly addonsLineKey = signal<string | null>(null);
  readonly openItemOpen = signal(false);
  readonly instructionLineKey = signal<string | null>(null);
  readonly keypadMode = signal<KeypadMode | null>(null);

  // submit
  readonly isChecking = signal(false);
  readonly pinOpen = signal(false);
  readonly pinError = signal('');
  readonly reviewOpen = signal(false);
  readonly isSending = signal(false);
  readonly reviewError = signal('');
  private pin = '';
  private printInvoice = false;

  readonly selectedLine = computed(() => {
    const row = this.store.selectedRow();
    return row ? (this.store.line(row.lineKey) ?? null) : null;
  });

  readonly keypadInitial = computed(() =>
    this.keypadMode() === 'priority' ? (this.selectedLine()?.priority ?? '') : String(this.store.selectedRow()?.qty ?? '')
  );

  constructor() {
    // Pictures of the categories, and of the items of the category on screen.
    effect(() => this.loadImages('category', this.categories().filter((c) => c.HasImage).map((c) => c.CategoryId)));
    effect(() => this.loadImages('item', this.items().filter((i) => i.HasImage).map((i) => i.ItemId)));
    // The order screen fills the window below what sits above it (see the stylesheet's wide-screen block).
    // Measured again when the window or the page changes size (header wrapping, fonts loading).
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const fit = () => {
      const top = host.getBoundingClientRect().top + window.scrollY;
      const main = host.closest('main');
      const bottom = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const height = `${Math.floor(document.documentElement.clientHeight - top - bottom)}px`;
      if (host.style.getPropertyValue('--sales-fill-height') !== height) {
        host.style.setProperty('--sales-fill-height', height);
      }
    };
    let pageSize: ResizeObserver | undefined;
    afterNextRender(() => {
      fit();
      window.addEventListener('resize', fit);
      pageSize = new ResizeObserver(fit);
      pageSize.observe(document.documentElement);
    });
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('resize', fit);
      pageSize?.disconnect();
      const url = this.memberPhoto();
      if (url) {
        URL.revokeObjectURL(url);
      }
      this.memberPhoto.set(null);
    });
  }

  ngOnInit(): void {
    this.loadMenu();
    const member = this.state().member;
    if (member?.HasPhoto) {
      this.api.memberPhoto(member.PrvCusID).subscribe((url) => this.memberPhoto.set(url));
    }
  }

  loadMenu(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getMenu(this.state().serviceTypeId ?? 0).subscribe({
      next: (menu) => {
        this.store.setMenu(menu);
        if (!menu.Categories.some((c) => c.CategoryId.trim() === this.categoryId())) {
          this.categoryId.set(menu.Categories[0]?.CategoryId.trim() ?? '');
        }
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the menu. Check your connection and try again."));
        this.isLoading.set(false);
      },
    });
  }

  price(item: MenuItem): number {
    return itemPrice(item, this.store.happyHour());
  }

  /** Colour tone of an item card (see _tones.scss). */
  tone(name: string): number {
    return nameTone(name);
  }

  /** Solid colour of a category button (see CATEGORY_COLOURS in sales-pricing.ts). */
  categoryColour(name: string): CategoryColour {
    return categoryColour(name);
  }

  /** The name shown in the order list: options and addons without the legacy " - " / " + " prefix (a marker shows it). */
  rowLabel(row: GridRow): string {
    return row.kind === 'item' ? row.name.trim() : row.name.replace(/^\s*[-+]\s*/, '');
  }

  isItemHappyHour(item: MenuItem): boolean {
    return item.HappyHourApplicable && this.store.happyHour() && !item.OptionsPriced;
  }

  // ---------- adding ----------

  onItem(item: MenuItem): void {
    this.message.set('');
    if (!item.HasOptions) {
      this.store.addPlainItem(item);
      return;
    }
    if (this.groupsOf(item).length === 0) {
      this.message.set('No Options Found for this items, please configure options before Sale');
      return;
    }
    this.optionsMode.set({ kind: 'add', item });
  }

  onOptionsDone(options: CartOption[]): void {
    const mode = this.optionsMode();
    if (mode?.kind === 'add') {
      this.store.addItemWithOptions(mode.item, options);
    } else if (mode?.kind === 'edit') {
      this.store.replaceOptions(mode.lineKey, options);
    }
    this.optionsMode.set(null);
  }

  openOpenItem(): void {
    this.message.set('');
    if (this.store.hasOpenItem()) {
      this.message.set('Can not Create Multiple Open Item for Single Invoice');
      return;
    }
    this.openItemOpen.set(true);
  }

  onOpenItemDone(openItem: CartOpenItem): void {
    this.store.addOpenItem(openItem);
    this.openItemOpen.set(false);
  }

  // ---------- line actions ----------

  change(delta: number): void {
    this.message.set(this.store.changeQty(delta) ?? '');
  }

  openQtyKeypad(): void {
    const row = this.store.selectedRow();
    this.message.set('');
    if (!row) {
      this.message.set('Select an item');
    } else if (row.kind === 'option') {
      this.message.set('Options cannot be increased');
    } else {
      this.keypadMode.set('qty');
    }
  }

  openPriority(): void {
    if (this.requireItemRow()) {
      this.keypadMode.set('priority');
    }
  }

  onKeypadDone(value: string): void {
    const line = this.selectedLine();
    if (this.keypadMode() === 'qty') {
      this.message.set(this.store.setQty(Number(value)) ?? '');
    } else if (line) {
      this.store.setPriority(line.key, value);
    }
    this.keypadMode.set(null);
  }

  async remove(): Promise<void> {
    const row = this.store.selectedRow();
    this.message.set('');
    if (!row) {
      this.message.set('Select an item');
      return;
    }
    if (row.kind === 'option') {
      this.message.set('Options cannot be removed');
      return;
    }
    const question =
      row.kind === 'item'
        ? `Remove ${this.rowLabel(row)}? Its options and addons will be removed too.`
        : `Remove ${this.rowLabel(row)}?`;
    if (await this.confirm.ask(question, { title: 'Remove', yesLabel: 'Remove', noLabel: 'Keep', danger: true })) {
      this.store.removeSelected();
    }
  }

  edit(): void {
    const line = this.selectedLine();
    this.message.set('');
    if (!line) {
      this.message.set('Select an item');
      return;
    }
    const item = line.openItem ? undefined : this.menu()?.Items.find((i) => i.ItemId.toLowerCase() === line.itemId.toLowerCase());
    if (!item?.HasOptions) {
      this.message.set('Only Options Item is editable');
      return;
    }
    this.optionsMode.set({ kind: 'edit', item, lineKey: line.key });
  }

  openAddons(): void {
    const line = this.selectedLine();
    this.message.set('');
    if (!line) {
      this.message.set('Select an item');
      return;
    }
    this.addonsLineKey.set(line.key);
  }

  onAddonsDone(addons: CartAddon[]): void {
    const key = this.addonsLineKey();
    if (key) {
      this.store.addAddons(key, addons);
    }
    this.addonsLineKey.set(null);
  }

  openInstruction(): void {
    const line = this.selectedLine();
    if (this.requireItemRow() && line) {
      this.instructionLineKey.set(line.key);
    }
  }

  onInstructionDone(value: { ids: number[]; text: string }): void {
    const key = this.instructionLineKey();
    if (key) {
      this.store.setInstruction(key, value.ids, value.text);
    }
    this.instructionLineKey.set(null);
  }

  instructionLine() {
    const key = this.instructionLineKey();
    return key ? this.store.line(key) : undefined;
  }

  addonsLineName(): string {
    const key = this.addonsLineKey();
    return key ? (this.store.line(key)?.name ?? '') : '';
  }

  // ---------- submit ----------

  async submit(): Promise<void> {
    this.message.set('');
    this.isChecking.set(true);
    try {
      const order = this.store.toRequest(this.counterId());
      let check = await firstValueFrom(this.api.validateOrder(order));
      if (check.NeedsAttendance) {
        this.isChecking.set(false);
        const attend = await this.confirm.ask(check.Message, { title: 'Attendance' });
        if (!attend) {
          return;
        }
        this.isChecking.set(true);
        await firstValueFrom(this.api.markAttendance(order.PrvCusID));
        check = await firstValueFrom(this.api.validateOrder(order));
      }
      if (check.CanSubmit) {
        this.pinError.set('');
        this.pinOpen.set(true);
      } else if (check.Message) {
        this.message.set(check.Message);
      }
    } catch (error) {
      this.message.set(apiErrorMessage(error, "Couldn't check the order. Try again."));
    } finally {
      this.isChecking.set(false);
    }
  }

  onPinDone(value: { pin: string; printInvoice: boolean }): void {
    this.pin = value.pin;
    this.printInvoice = value.printInvoice;
    this.pinOpen.set(false);
    this.reviewError.set('');
    this.reviewOpen.set(true);
  }

  /** Order Submit window → Send KOT. */
  sendKot(): void {
    if (this.isSending()) {
      return;
    }
    this.isSending.set(true);
    this.reviewError.set('');
    const order = { ...this.store.toRequest(this.counterId()), Pin: this.pin, PrintInvoice: this.printInvoice };
    this.api.submitOrder(order).subscribe({
      next: (result) => {
        this.isSending.set(false);
        this.reviewOpen.set(false);
        this.pin = '';
        this.store.finish(result);
      },
      error: (error) => {
        this.isSending.set(false);
        const message = apiErrorMessage(error, "Couldn't send the order. Try again.");
        if (message === 'Invalid PIN') {
          this.reviewOpen.set(false);
          this.pinError.set(message);
          this.pinOpen.set(true);
        } else {
          this.reviewError.set(message);
        }
      },
    });
  }

  /** Modify Order: back to the same member's order (D2: one member per order). */
  modifyOrder(): void {
    this.reviewOpen.set(false);
    this.pin = '';
  }

  /** Order Review: a draft of the order, printed by the browser. */
  printReview(): void {
    const s = this.state();
    const t = this.store.totals();
    const fmt = (n: number) => n.toFixed(2);
    const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const rows = this.store
      .rows()
      .map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${fmt(r.rpu)}</td><td class="n">${r.qty}</td><td class="n">${fmt(r.amount)}</td></tr>`)
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Order review</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;color:#000}table{width:100%;border-collapse:collapse}td,th{padding:4px;border-bottom:1px solid #ccc;text-align:left}.n{text-align:right}h1{font-size:18px}</style>
</head><body><h1>Order review (draft)</h1>
<p>${esc(s.member?.CusName ?? '')} (${esc(s.member?.CardNo ?? '')})<br>${esc(s.areaName)} · ${esc(s.tableName)} · chairs ${esc(s.chairNames.join(', '))}<br>Waiter: ${esc(this.waiterName())}</p>
<table><thead><tr><th>Item</th><th class="n">Rate</th><th class="n">Qty</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<p class="n">Sub total ${fmt(t.subTotal)}<br>Service charge ${fmt(t.serviceCharge)}<br>VAT ${fmt(t.vat)}<br>SD ${fmt(t.sd)}<br><strong>Net amount ${fmt(t.netAmount)}</strong></p>
</body></html>`;
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) {
      this.reviewError.set('Allow pop-ups for this site to print the review.');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  }

  async cancel(): Promise<void> {
    if (await this.confirm.ask('Are you sure you want to Cancel this order', { title: 'Cancel order', danger: true })) {
      this.store.reset();
    }
  }

  async exit(): Promise<void> {
    if (await this.confirm.ask('Are you sure you want to Cancel this order', { title: 'Exit', danger: true })) {
      this.store.reset();
      this.router.navigate(['/front-office/dashboard']);
    }
  }

  // ---------- helpers ----------

  private requireItemRow(): boolean {
    const row = this.store.selectedRow();
    this.message.set('');
    if (!row) {
      this.message.set('Select an item');
      return false;
    }
    if (row.kind !== 'item') {
      this.message.set('Select the item line, not an option or addon.');
      return false;
    }
    return true;
  }

  private groupsOf(item: MenuItem): MenuOptionGroup[] {
    return (this.menu()?.OptionGroups ?? []).filter((g) => g.ItemId.toLowerCase() === item.ItemId.toLowerCase());
  }

  private loadImages(kind: 'category' | 'item', ids: string[]): void {
    const target = kind === 'category' ? this.categoryImages : this.itemImages;
    const known = untracked(target);
    for (const id of ids) {
      if (id in known) {
        continue;
      }
      const source = kind === 'category' ? this.api.categoryImage(id) : this.api.itemImage(id);
      source.subscribe((url) => target.update((images) => ({ ...images, [id]: url })));
    }
  }
}
