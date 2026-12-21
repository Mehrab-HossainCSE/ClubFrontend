import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { PostingApiService } from '../shared/posting-api.service';
import { DayCloseAmounts, DayCloseLoad } from '../shared/posting.models';

const FORBIDDEN = 'Your account does not have access to this page.';

interface AmountRow {
  label: string;
  key: keyof DayCloseAmounts;
  strong?: boolean;
}

/** The amounts in the groups of the desktop screen. */
const AMOUNT_GROUPS: { title: string; rows: AmountRow[] }[] = [
  {
    title: 'Inventory',
    rows: [
      { label: 'Purchase', key: 'Purchase' },
      { label: 'Purchase return', key: 'PurchaseReturn' },
      { label: 'Damage', key: 'Damage' },
      { label: 'Cost of goods sold', key: 'Cogs' },
      { label: 'Inventory write-on', key: 'InventoryWriteOn' },
      { label: 'Inventory write-off', key: 'InventoryWriteOff' },
    ],
  },
  {
    title: 'Sales',
    rows: [
      { label: 'Restaurant sales', key: 'RestaurantSales' },
      { label: 'Restaurant VAT', key: 'RestaurantVat' },
      { label: 'Bakery sales', key: 'BakerySales' },
      { label: 'Bakery VAT', key: 'BakeryVat' },
      { label: 'Beverage sales', key: 'BeverageSales' },
      { label: 'Beverage VAT', key: 'BeverageVat' },
      { label: 'Total sales', key: 'TotalSales', strong: true },
      { label: 'Total VAT', key: 'TotalSalesVat', strong: true },
    ],
  },
  {
    title: 'Members',
    rows: [
      { label: 'Subscription', key: 'Subscription' },
      { label: 'Topup collection', key: 'TopUp' },
    ],
  },
  {
    title: 'Bookings',
    rows: [
      { label: 'Venue booking', key: 'VenueBooking' },
      { label: 'Venue refund', key: 'VenueRefund' },
      { label: 'Venue VAT', key: 'VenueVat' },
      { label: 'Service sale', key: 'ServiceSale' },
      { label: 'Service refund', key: 'ServiceRefund' },
      { label: 'Service VAT', key: 'ServiceVat' },
      { label: 'Event ticket', key: 'EventTicket' },
      { label: 'Event refund', key: 'EventRefund' },
      { label: 'Event VAT', key: 'EventVat' },
    ],
  },
];

/** yyyy-MM-dd of a local date. */
function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Quick Book Posting & Day Closing: legacy frmSorolBookPosting (Back Office dashboard Day Close). Loads a day's
 * purchase, inventory, sales, member and booking figures and the accounting journals built from them; Day Close
 * & Post sends the journals to SOROL and, once SOROL accepts them, closes the day (DayClose). Today and later
 * days can't be closed; another day is chosen with Back date, as legacy.
 */
@Component({
  selector: 'app-day-close',
  imports: [ReactiveFormsModule, DecimalPipe, DatePipe],
  templateUrl: './day-close.component.html',
})
export class DayCloseComponent {
  private readonly api = inject(PostingApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly groups = AMOUNT_GROUPS;
  readonly today = isoDate(new Date());

  readonly form = this.fb.nonNullable.group({
    BackDate: [false],
    Date: [{ value: this.today, disabled: true }],
  });

  readonly isLoading = signal(false);
  readonly isPosting = signal(false);
  readonly data = signal<DayCloseLoad | null>(null);
  /** The date data() belongs to, yyyy-MM-dd. */
  readonly loadedDate = signal('');
  readonly message = signal('');
  readonly error = signal('');

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly chosenDate = computed(() => {
    this.formValue();
    return this.form.getRawValue().Date;
  });
  /** Loaded figures still match the chosen date. */
  readonly isCurrent = computed(() => !!this.data() && this.loadedDate() === this.chosenDate());
  readonly canPost = computed(() => {
    const d = this.data();
    return this.isCurrent() && !!d && !d.IsClosed && d.PostingConfigured && this.loadedDate() < this.today && !this.isPosting() && !this.isLoading();
  });

  constructor() {
    this.form.controls.BackDate.valueChanges.subscribe((on) => {
      const date = this.form.controls.Date;
      if (on) {
        date.enable();
      } else {
        date.setValue(this.today);
        date.disable();
      }
    });
  }

  load(): void {
    const date = this.chosenDate();
    if (!date || this.isLoading() || this.isPosting()) {
      if (!date) this.error.set('Select the date.');
      return;
    }
    this.message.set('');
    this.error.set('');
    this.isLoading.set(true);
    this.api.loadDayClose(date).subscribe({
      next: (result) => {
        this.isLoading.set(false);
        this.data.set(result.Data ?? null);
        this.loadedDate.set(date);
      },
      error: (error) => {
        this.isLoading.set(false);
        this.data.set(null);
        this.error.set(apiErrorMessage(error, "Couldn't load the day's figures. Try again.", FORBIDDEN));
      },
    });
  }

  async post(): Promise<void> {
    if (!this.canPost()) return;
    const date = this.loadedDate();
    const yes = await this.confirm.ask('Are you sure you want to save this', {
      title: 'Day Close & Post',
      yesLabel: 'Close day',
      noLabel: 'Cancel',
    });
    if (!yes || !this.canPost()) return;
    this.message.set('');
    this.error.set('');
    this.isPosting.set(true);
    this.api.postDayClose(date).subscribe({
      next: (result) => {
        this.isPosting.set(false);
        this.message.set(result.Messages?.[0] ?? 'Day closed Successfully');
        this.load();
      },
      error: (error) => {
        this.isPosting.set(false);
        this.error.set(apiErrorMessage(error, "The posting didn't finish. Load the day again to see whether it was closed.", FORBIDDEN));
      },
    });
  }

  amount(key: keyof DayCloseAmounts): number {
    return this.data()?.Amounts?.[key] ?? 0;
  }
}
