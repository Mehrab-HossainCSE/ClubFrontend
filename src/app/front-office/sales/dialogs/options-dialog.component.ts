import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { MenuOption, MenuOptionGroup } from '../../shared/front-office.models';
import { CartOption } from '../sales.models';

interface OptionChoice {
  option: MenuOption;
  qty: number;
}

/**
 * Legacy frmSalesOptionsSelections: one section per option group; each chosen option has its own quantity.
 * Finish checks every group with the desktop's rule and message; closing without Finish adds nothing.
 */
@Component({
  selector: 'app-options-dialog',
  imports: [FoDialogComponent, DecimalPipe],
  templateUrl: './options-dialog.component.html',
  styleUrl: './dialogs.scss',
})
export class OptionsDialogComponent {
  readonly open = input(false);
  readonly itemName = input('');
  readonly groups = input<MenuOptionGroup[]>([]);
  readonly options = input<MenuOption[]>([]);
  readonly initial = input<CartOption[]>([]);
  /** The item is happy-hour applicable and the window is open: options use their happy-hour price. */
  readonly happyHour = input(false);
  readonly done = output<CartOption[]>();
  readonly closed = output<void>();

  /** Chosen quantity per group and option: key "group|optionId". */
  readonly chosen = signal<Record<string, number>>({});
  readonly errorMessage = signal('');

  readonly sections = computed(() => {
    const byId = new Map(this.options().map((o) => [o.OptionsId.toLowerCase(), o]));
    return this.groups().map((group, index) => ({
      group,
      index,
      choices: group.OptionIds.map((id) => byId.get(id.toLowerCase()))
        .filter((o): o is MenuOption => !!o)
        .sort((a, b) => a.OptionsName.localeCompare(b.OptionsName)),
    }));
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        const start: Record<string, number> = {};
        for (const o of this.initial()) {
          start[this.key(o.groupName, o.optionsId)] = o.qty;
        }
        this.chosen.set(start);
        this.errorMessage.set('');
      }
    });
  }

  key(group: string, optionId: string): string {
    return `${group.toLowerCase()}|${optionId.toLowerCase()}`;
  }

  qty(group: string, optionId: string): number {
    return this.chosen()[this.key(group, optionId)] ?? 0;
  }

  price(option: MenuOption): number {
    return this.happyHour() ? option.HappyHourPrice : option.RegularPrice;
  }

  toggle(group: string, option: MenuOption): void {
    this.setQty(group, option.OptionsId, this.qty(group, option.OptionsId) > 0 ? 0 : 1);
  }

  /** A chosen option never goes below 1; use the tick box to remove it. */
  step(group: string, option: MenuOption, delta: number): void {
    const current = this.qty(group, option.OptionsId);
    this.setQty(group, option.OptionsId, current === 0 ? Math.max(0, delta) : Math.max(1, current + delta));
  }

  groupTotal(group: string): number {
    const prefix = `${group.toLowerCase()}|`;
    return Object.entries(this.chosen())
      .filter(([k]) => k.startsWith(prefix))
      .reduce((sum, [, qty]) => sum + qty, 0);
  }

  finish(): void {
    const result: CartOption[] = [];
    for (const section of this.sections()) {
      const { group, index } = section;
      const selected = this.groupTotal(group.GroupName);
      const invalid = group.MinOption === 1 ? selected === 0 || selected > group.MaxOption : selected > group.MaxOption;
      if (invalid) {
        this.errorMessage.set(
          `Selection is not valid for Options ${index + 1}\nMinimum :${group.MinOption}\nMaximum : ${group.MaxOption}\nSelected Value : ${selected}`
        );
        return;
      }
      for (const option of section.choices) {
        const qty = this.qty(group.GroupName, option.OptionsId);
        if (qty > 0) {
          result.push({ optionsId: option.OptionsId, groupName: group.GroupName, name: option.OptionsName, qty });
        }
      }
    }
    this.done.emit(result);
  }

  private setQty(group: string, optionId: string, qty: number): void {
    this.errorMessage.set('');
    this.chosen.update((current) => {
      const next = { ...current };
      if (qty > 0) {
        next[this.key(group, optionId)] = Math.min(999, qty);
      } else {
        delete next[this.key(group, optionId)];
      }
      return next;
    });
  }
}
