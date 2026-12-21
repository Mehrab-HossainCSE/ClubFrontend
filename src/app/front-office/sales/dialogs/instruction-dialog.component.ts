import { Component, effect, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { CookInstructionDto } from '../../shared/front-office.models';

/** Legacy FrmCokingInsUI: pick cooking instructions and/or type one; at least one is required. */
@Component({
  selector: 'app-instruction-dialog',
  imports: [FoDialogComponent, ReactiveFormsModule],
  templateUrl: './instruction-dialog.component.html',
  styleUrl: './dialogs.scss',
})
export class InstructionDialogComponent {
  readonly open = input(false);
  readonly itemName = input('');
  readonly instructions = input<CookInstructionDto[]>([]);
  readonly initialIds = input<number[]>([]);
  readonly initialText = input('');
  readonly done = output<{ ids: number[]; text: string }>();
  readonly closed = output<void>();

  readonly picked = signal<number[]>([]);
  readonly text = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] });
  readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.picked.set([...this.initialIds()]);
        this.text.reset(this.initialText());
        this.errorMessage.set('');
      }
    });
  }

  toggle(id: number): void {
    this.errorMessage.set('');
    this.picked.update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  save(): void {
    if (this.picked().length === 0 && !this.text.value.trim()) {
      this.errorMessage.set('No Instruction added');
      return;
    }
    // In the order the instructions are listed, as the desktop joins them.
    const order = this.instructions().map((i) => i.Id);
    const ids = [...this.picked()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    this.done.emit({ ids, text: this.text.value.trim() });
  }
}
