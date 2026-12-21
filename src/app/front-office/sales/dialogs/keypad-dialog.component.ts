import { Component, effect, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FoDialogComponent } from '../../shared/fo-dialog.component';

/** The desktop's numeric keypad, used by ++ (quantity) and P (priority). The field also takes typing. */
@Component({
  selector: 'app-keypad-dialog',
  imports: [FoDialogComponent, ReactiveFormsModule],
  templateUrl: './keypad-dialog.component.html',
  styleUrl: './dialogs.scss',
})
export class KeypadDialogComponent {
  readonly open = input(false);
  readonly title = input('Quantity');
  readonly label = input('Quantity');
  readonly initial = input('');
  readonly maxDigits = input(3);
  /** Lowest value accepted; null lets the field be empty (clears a priority). */
  readonly min = input<number | null>(1);
  readonly done = output<string>();
  readonly closed = output<void>();

  readonly digits = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];
  readonly value = new FormControl('', { nonNullable: true });
  readonly form = new FormGroup({ value: this.value });
  readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.value.reset(this.initial());
        this.errorMessage.set('');
      }
    });
    // Digits only, never longer than the field allows.
    this.value.valueChanges.pipe(takeUntilDestroyed()).subscribe((raw) => {
      const clean = raw.replace(/\D/g, '').slice(0, this.maxDigits());
      if (clean !== raw) {
        this.value.setValue(clean, { emitEvent: false });
      }
      this.errorMessage.set('');
    });
  }

  press(digit: string): void {
    if (this.value.value.length < this.maxDigits()) {
      this.value.setValue(this.value.value + digit);
    }
  }

  clear(): void {
    this.value.setValue('');
  }

  backspace(): void {
    this.value.setValue(this.value.value.slice(0, -1));
  }

  save(): void {
    const min = this.min();
    const value = this.value.value;
    if (min !== null && (value === '' || Number(value) < min)) {
      this.errorMessage.set(`Enter a number from ${min} to ${'9'.repeat(this.maxDigits())}.`);
      return;
    }
    this.done.emit(value);
  }
}
