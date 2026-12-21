import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../shared/api-error';
import { ConfirmService } from '../shared/confirm.service';
import { FoDialogComponent } from '../shared/fo-dialog.component';
import { FrontOfficeApiService } from '../shared/front-office-api.service';
import { VoidInvoiceResponse, VoidLineDto } from '../shared/front-office.models';

interface VoidPick {
  checked: boolean;
  qty: number;
}

/**
 * Legacy FrmVoidInvoice + FrmVoidUserPermission: the lines of today's invoice not yet voided. Only item and addon
 * lines can be ticked; their options follow on the server. A waiter with void permission authorises.
 */
@Component({
  selector: 'app-void',
  imports: [ReactiveFormsModule, DecimalPipe, FoDialogComponent],
  templateUrl: './void.component.html',
  styleUrl: './void.component.scss',
})
export class VoidComponent {
  private readonly api = inject(FrontOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly findForm = this.fb.nonNullable.group({ invoice: ['', [Validators.required, Validators.maxLength(50)]] });
  readonly findSubmitted = signal(false);
  readonly isFinding = signal(false);
  readonly findError = signal('');

  readonly invoice = signal<VoidInvoiceResponse | null>(null);
  readonly picks = signal<Record<number, VoidPick>>({});
  readonly reason = this.fb.nonNullable.control('', Validators.required);
  readonly reasonSubmitted = signal(false);
  readonly voidError = signal('');

  readonly authOpen = signal(false);
  readonly authSubmitted = signal(false);
  readonly isVoiding = signal(false);
  readonly authError = signal('');
  readonly authForm = this.fb.nonNullable.group({
    userName: ['', [Validators.required, Validators.maxLength(50)]],
    password: ['', [Validators.required, Validators.maxLength(100)]],
  });

  readonly creditInvoice = signal('');
  readonly voidedInvoice = signal('');
  readonly isPrinting = signal(false);
  readonly printMessage = signal('');
  readonly printError = signal('');

  findHasError(): boolean {
    const control = this.findForm.controls.invoice;
    return control.invalid && (control.touched || this.findSubmitted());
  }

  find(): void {
    this.findSubmitted.set(true);
    this.findError.set('');
    if (this.findForm.invalid || this.isFinding()) {
      return;
    }
    this.load(this.findForm.getRawValue().invoice.trim(), true);
  }

  load(invoiceNo: string, clearResult: boolean): void {
    this.isFinding.set(true);
    this.voidError.set('');
    if (clearResult) {
      this.creditInvoice.set('');
      this.printMessage.set('');
      this.printError.set('');
    }
    this.api.getVoidInvoice(invoiceNo).subscribe({
      next: (data) => {
        this.isFinding.set(false);
        this.invoice.set(data);
        this.picks.set({});
        this.reason.reset('');
        this.reasonSubmitted.set(false);
      },
      error: (error) => {
        this.isFinding.set(false);
        this.invoice.set(null);
        this.findError.set(apiErrorMessage(error, "Couldn't load the invoice. Try again."));
      },
    });
  }

  /** Option lines follow their item; they cannot be ticked. */
  canPick(line: VoidLineDto): boolean {
    return !line.OptionsId;
  }

  openQty(line: VoidLineDto): number {
    return line.SQty - line.RQty;
  }

  pick(index: number): VoidPick | undefined {
    return this.picks()[index];
  }

  toggle(index: number, line: VoidLineDto): void {
    this.voidError.set('');
    this.picks.update((picks) => {
      const next = { ...picks };
      if (next[index]?.checked) {
        delete next[index];
      } else {
        next[index] = { checked: true, qty: this.openQty(line) };
      }
      return next;
    });
  }

  reasonHasError(): boolean {
    return this.reason.invalid && (this.reason.touched || this.reasonSubmitted());
  }

  /** The legacy message when the void quantity is more than was sold; empty when the quantity is fine. */
  qtyError(index: number, line: VoidLineDto, pick = this.pick(index)): string {
    if (!pick?.checked) {
      return '';
    }
    if (pick.qty > line.SQty) {
      return 'Void Qty can not grater then sale qty';
    }
    return pick.qty < 1 ? 'Enter 1 or more.' : '';
  }

  setQty(index: number, event: Event): void {
    const value = Math.max(0, Math.trunc(Number((event.target as HTMLInputElement).value) || 0));
    this.picks.update((picks) => ({ ...picks, [index]: { checked: true, qty: value } }));
  }

  async startVoid(): Promise<void> {
    this.voidError.set('');
    const data = this.invoice();
    if (!data) {
      return;
    }
    const selected = Object.entries(this.picks()).filter(([, p]) => p.checked);
    if (selected.length === 0) {
      this.voidError.set('No Item Selected for Void');
      return;
    }
    if (selected.some(([i, p]) => this.qtyError(Number(i), data.Lines[Number(i)], p))) {
      return;
    }
    this.reasonSubmitted.set(true);
    if (this.reason.invalid) {
      return;
    }
    const sure = await this.confirm.ask(`Void ${selected.length} selected ${selected.length === 1 ? 'line' : 'lines'} of ${data.Invoice}?`, {
      title: 'Void',
      yesLabel: 'Continue',
      noLabel: 'Cancel',
      danger: true,
    });
    if (!sure) {
      return;
    }
    this.authForm.reset();
    this.authSubmitted.set(false);
    this.authError.set('');
    this.authOpen.set(true);
  }

  authHasError(field: 'userName' | 'password'): boolean {
    const control = this.authForm.controls[field];
    return control.invalid && (control.touched || this.authSubmitted());
  }

  authorise(): void {
    this.authSubmitted.set(true);
    this.authError.set('');
    const data = this.invoice();
    if (this.authForm.invalid || this.isVoiding() || !data) {
      return;
    }
    const auth = this.authForm.getRawValue();
    const lines = Object.entries(this.picks())
      .filter(([, p]) => p.checked)
      .map(([i, p]) => {
        const line = data.Lines[Number(i)];
        return { ItemId: line.ItemId, ItemSl: line.ItemSl, AddonsId: line.AddonsId ?? '', VoidQty: p.qty };
      });
    this.isVoiding.set(true);
    this.api
      .voidInvoice({ Invoice: data.Invoice, Reason: this.reason.value, Lines: lines, AuthUserName: auth.userName.trim(), AuthPassword: auth.password })
      .subscribe({
        next: (result) => {
          this.isVoiding.set(false);
          this.authOpen.set(false);
          this.creditInvoice.set(result.Data?.CreditInvoice ?? '');
          this.voidedInvoice.set(data.Invoice);
          this.printMessage.set('');
          // Show what is left of the invoice, or that everything is void now.
          this.load(data.Invoice, false);
        },
        error: (error) => {
          this.isVoiding.set(false);
          const message = apiErrorMessage(error, "Couldn't void the invoice. Try again.");
          if (message === 'Invaild User' || message === 'Permission Deny') {
            this.authError.set(message);
          } else {
            this.authOpen.set(false);
            this.voidError.set(message);
          }
        },
      });
  }

  print(): void {
    this.isPrinting.set(true);
    this.printMessage.set('');
    this.printError.set('');
    this.api.printVoid(this.voidedInvoice()).subscribe({
      next: (result) => {
        this.isPrinting.set(false);
        this.printMessage.set(result.Messages?.[0] ?? 'Print Command Send');
      },
      error: (error) => {
        this.isPrinting.set(false);
        this.printError.set(apiErrorMessage(error, "Couldn't send the print command. Try again."));
      },
    });
  }
}
