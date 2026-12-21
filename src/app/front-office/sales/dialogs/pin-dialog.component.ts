import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FoDialogComponent } from '../../shared/fo-dialog.component';

/** Legacy frmPasswordVerification: the member's PIN and the "Invoice Print" tick box. */
@Component({
  selector: 'app-pin-dialog',
  imports: [FoDialogComponent, ReactiveFormsModule],
  templateUrl: './pin-dialog.component.html',
})
export class PinDialogComponent {
  private readonly fb = inject(FormBuilder);

  readonly open = input(false);
  readonly memberName = input('');
  /** The API's answer when the PIN was refused ("Invalid PIN"). */
  readonly serverError = input('');
  readonly done = output<{ pin: string; printInvoice: boolean }>();
  readonly closed = output<void>();

  readonly submitted = signal(false);
  readonly form = this.fb.nonNullable.group({
    pin: ['', [Validators.required, Validators.maxLength(50)]],
    printInvoice: [false],
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        const keepPrint = this.form.controls.printInvoice.value;
        this.form.reset({ pin: '', printInvoice: keepPrint });
        this.submitted.set(!!this.serverError());
      }
    });
  }

  hasError(): boolean {
    const control = this.form.controls.pin;
    return (control.invalid && (control.touched || this.submitted())) || (!!this.serverError() && control.pristine);
  }

  save(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.done.emit({ pin: value.pin, printInvoice: value.printInvoice });
  }
}
