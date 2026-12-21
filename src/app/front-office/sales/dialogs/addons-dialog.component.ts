import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { MenuAddon } from '../../shared/front-office.models';
import { CartAddon } from '../sales.models';

/** Legacy frmAddonsSelection: tick any addons, filtered by first letter; they attach to the selected item. */
@Component({
  selector: 'app-addons-dialog',
  imports: [FoDialogComponent, DecimalPipe],
  templateUrl: './addons-dialog.component.html',
  styleUrl: './dialogs.scss',
})
export class AddonsDialogComponent {
  readonly open = input(false);
  readonly itemName = input('');
  readonly addons = input<MenuAddon[]>([]);
  readonly done = output<CartAddon[]>();
  readonly closed = output<void>();

  readonly letter = signal('');
  readonly picked = signal<string[]>([]);

  readonly sorted = computed(() => [...this.addons()].sort((a, b) => a.AddonsName.localeCompare(b.AddonsName)));
  readonly letters = computed(() => [...new Set(this.sorted().map((a) => a.AddonsName.charAt(0).toUpperCase()))].filter(Boolean));
  readonly visible = computed(() => {
    const letter = this.letter();
    return letter ? this.sorted().filter((a) => a.AddonsName.toUpperCase().startsWith(letter)) : this.sorted();
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.picked.set([]);
        this.letter.set('');
      }
    });
  }

  toggle(id: string): void {
    this.picked.update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  add(): void {
    const byId = new Map(this.addons().map((a) => [a.AddonsId, a]));
    this.done.emit(this.picked().map((id) => ({ addonsId: id, name: byId.get(id)?.AddonsName ?? id, qty: 1 })));
  }
}
