import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { PostingApiService } from '../shared/posting-api.service';
import { MemberTopupInit, TopupMemberDetail, TopupMemberMatch, TopupReceipt } from '../shared/posting.models';

const FORBIDDEN = 'Your account does not have access to this page.';
/** CustomerLedger.Amount money; the API refuses more. */
const AMOUNT_MAX = 99999999.99;
/** CustomerLedger.ChequeCardNo nvarchar(250), Notes nvarchar(500). */
const NUMBER_MAX = 250;
const NOTES_MAX = 500;

type Field = 'Amount' | 'PayType' | 'BankCardName' | 'ChequeCardNo' | 'Notes';

/** A positive amount with up to 2 decimals. */
function amount(control: AbstractControl): ValidationErrors | null {
  const text = String(control.value ?? '').trim();
  if (!text) return { required: true };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { amount: true };
  const value = Number(text);
  if (value <= 0) return { required: true };
  return value > AMOUNT_MAX ? { amountMax: true } : null;
}

/**
 * Member Topup: legacy frmCustomerTopUp (Back Office dashboard Topup). Find a member by card or membership
 * number (padded to 5 digits, as legacy), pick one when several match, and add money to the family's account
 * (CustomerLedger, under the master member). CARD takes a card from Credit Card Management; CHEQUE and BANK
 * TRANSFER a bank from Bank Management; CASH takes no number. With the WithInvoice setting, unpaid invoices
 * can be ticked: their total fills the amount and they are marked paid. Prints the receipt after saving.
 */
@Component({
  selector: 'app-member-topup',
  imports: [ReactiveFormsModule, DecimalPipe, DatePipe],
  templateUrl: './member-topup.component.html',
  styleUrl: './member-topup.component.scss',
})
export class MemberTopupComponent implements OnInit {
  private readonly api = inject(PostingApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly cardInput = viewChild<ElementRef<HTMLInputElement>>('cardInput');

  readonly numberMax = NUMBER_MAX;
  readonly notesMax = NOTES_MAX;

  readonly init = signal<MemberTopupInit | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly card = this.fb.nonNullable.control('');
  /** Holds the search box so (ngSubmit) runs find() instead of the browser submitting (reloading) the page. */
  readonly searchForm = this.fb.nonNullable.group({ Card: this.card });
  readonly isFinding = signal(false);
  readonly findError = signal('');
  /** Several members share the number: one is picked from this list. */
  readonly matches = signal<TopupMemberMatch[]>([]);
  readonly member = signal<TopupMemberDetail | null>(null);
  readonly selectedInvoices = signal<ReadonlySet<string>>(new Set());

  readonly form = this.fb.nonNullable.group({
    Amount: ['', amount],
    PayType: ['', Validators.required],
    BankCardName: [''],
    ChequeCardNo: ['', Validators.maxLength(NUMBER_MAX)],
    Notes: ['', Validators.maxLength(NOTES_MAX)],
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly receipt = signal<TopupReceipt | null>(null);

  private readonly payType = toSignal(this.form.controls.PayType.valueChanges, { initialValue: '' });
  /** The list the bank / card select offers for the payment type, or null when it has none. */
  readonly bankOptions = computed(() => {
    const init = this.init();
    switch (this.payType().toUpperCase()) {
      case 'CARD':
        return init?.Cards ?? [];
      case 'CHEQUE':
      case 'BANK TRANSFER':
        return init?.Banks ?? [];
      default:
        return null;
    }
  });
  readonly bankLabel = computed(() => (this.payType().toUpperCase() === 'CARD' ? 'Card' : 'Bank'));
  readonly showNumber = computed(() => !!this.payType() && this.payType().toUpperCase() !== 'CASH');
  readonly numberLabel = computed(() => {
    switch (this.payType().toUpperCase()) {
      case 'CARD':
        return 'Card number';
      case 'CHEQUE':
        return 'Cheque number';
      case 'BANK TRANSFER':
        return 'Transfer reference';
      default:
        return 'Transaction number';
    }
  });
  readonly invoiceTotal = computed(() => {
    const chosen = this.selectedInvoices();
    return (this.member()?.UnpaidInvoices ?? []).filter((i) => chosen.has(i.Invoice)).reduce((sum, i) => sum + i.NetAmt, 0);
  });

  constructor() {
    this.form.controls.PayType.valueChanges.subscribe(() => {
      const options = this.bankOptions();
      // The desktop selected the first card or bank of the list.
      this.form.controls.BankCardName.setValue(options?.[0] ?? '');
      if (!this.showNumber()) this.form.controls.ChequeCardNo.setValue('');
    });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getTopupInit().subscribe({
      next: (init) => {
        this.init.set(init);
        this.isLoading.set(false);
        if (!this.form.controls.PayType.value && init.PaymentTypes.length) this.form.controls.PayType.setValue(init.PaymentTypes[0]);
        setTimeout(() => this.cardInput()?.nativeElement.focus());
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the payment types. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  find(): void {
    const card = this.card.value.trim();
    this.findError.set('');
    this.message.set('');
    this.error.set('');
    if (!card) {
      this.findError.set('Enter Member Card no');
      return;
    }
    if (this.isFinding() || this.isSaving()) return;
    this.isFinding.set(true);
    this.matches.set([]);
    this.member.set(null);
    this.api.findTopupMember(card).subscribe({
      next: (result) => {
        const search = result.Data;
        this.card.setValue(search?.Searched ?? card);
        const members = search?.Members ?? [];
        if (members.length === 1) {
          this.pick(members[0]);
          return;
        }
        this.isFinding.set(false);
        this.matches.set(members);
      },
      error: (error) => {
        this.isFinding.set(false);
        this.findError.set(apiErrorMessage(error, "Couldn't find the member. Try again.", FORBIDDEN));
      },
    });
  }

  pick(match: TopupMemberMatch): void {
    this.isFinding.set(true);
    this.findError.set('');
    this.api.getTopupMember(match.PrvCusId).subscribe({
      next: (result) => {
        this.isFinding.set(false);
        this.matches.set([]);
        this.member.set(result.Data ?? null);
        this.selectedInvoices.set(new Set());
      },
      error: (error) => {
        this.isFinding.set(false);
        this.findError.set(apiErrorMessage(error, "Couldn't load the member. Try again.", FORBIDDEN));
      },
    });
  }

  toggleInvoice(invoice: string, checked: boolean): void {
    const next = new Set(this.selectedInvoices());
    if (checked) next.add(invoice);
    else next.delete(invoice);
    this.selectedInvoices.set(next);
    // As legacy: the ticked invoices' total becomes the amount.
    const total = this.invoiceTotal();
    this.form.controls.Amount.setValue(total > 0 ? total.toFixed(2) : '');
    this.form.controls.Amount.markAsTouched();
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  errorMessage(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'Amount':
        if (control.hasError('required')) return 'Enter Amount';
        if (control.hasError('amountMax')) return `Enter ${AMOUNT_MAX.toLocaleString('en-US')} or less.`;
        return 'Enter an amount such as 500 or 1250.50 (up to 2 decimals).';
      case 'PayType':
        return 'Select a payment type.';
      case 'ChequeCardNo':
        return `Use ${NUMBER_MAX} characters or fewer.`;
      default:
        return `Use ${NOTES_MAX} characters or fewer.`;
    }
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    const member = this.member();
    if (!member || this.isSaving()) return;
    if (this.form.invalid) {
      setTimeout(() => (document.querySelector('app-member-topup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const value = Number(v.Amount.trim());
    if (!(await this.confirm.ask('Are you sure you want to topup', { title: 'Member Topup', yesLabel: 'Topup', noLabel: 'Cancel' }))) return;
    const limit = this.init()?.ConfirmAbove ?? 0;
    if (limit > 0 && value > limit) {
      const big = await this.confirm.ask(`The amount is ${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}. Are you sure you want to topup this amount?`, {
        title: 'Large topup',
        yesLabel: 'Topup',
        noLabel: 'Cancel',
        danger: true,
      });
      if (!big) return;
    }

    this.isSaving.set(true);
    this.api
      .saveTopup({
        PrvCusId: member.PrvCusId,
        Amount: value,
        PayType: v.PayType,
        BankCardName: this.bankOptions() ? v.BankCardName : '',
        ChequeCardNo: this.showNumber() ? v.ChequeCardNo.trim() : '',
        Notes: v.Notes.trim(),
        Invoices: [...this.selectedInvoices()],
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.receipt.set(result.Data ?? null);
          this.message.set(result.Messages?.[0] ?? 'Topup saved.');
          this.reset();
          if (result.Data) setTimeout(() => this.print());
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the topup. Try again.", FORBIDDEN));
        },
      });
  }

  print(): void {
    window.print();
  }

  /** Back to an empty search, keeping the payment type, as after a topup on the desktop. */
  reset(): void {
    const payType = this.form.controls.PayType.value;
    this.member.set(null);
    this.matches.set([]);
    this.selectedInvoices.set(new Set());
    this.card.setValue('');
    this.findError.set('');
    this.submitted.set(false);
    this.form.reset({ Amount: '', PayType: payType, BankCardName: this.bankOptions()?.[0] ?? '', ChequeCardNo: '', Notes: '' });
    setTimeout(() => this.cardInput()?.nativeElement.focus());
  }

  clear(): void {
    this.reset();
    this.message.set('');
    this.error.set('');
  }
}
