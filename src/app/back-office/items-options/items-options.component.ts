import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { ItemCategoryOption } from '../shared/back-office.models';
import { ItemSetupApiService } from '../shared/item-setup-api.service';
import { ItemOptionGroup, ItemsOptionsItem, ItemsOptionsOption } from '../shared/item-setup.models';
import { requiredText } from '../shared/setup-validators';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limits as the API (ItemsOptionsRules). */
const MAX_OPTION = 1000;
const OPTIONS_PER_GROUP_MAX = 500;
/** The value of the group select that means "a new group" (legacy's "Is New"). */
const NEW_GROUP = '';

/** Max typed as text: a whole number from 0 to MAX_OPTION, not below the minimum. Error keys: number, max, belowMin. */
function maxOption(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '').toString().trim();
  if (value === '') return null;
  if (!/^\d+$/.test(value)) return { number: true };
  if (Number(value) > MAX_OPTION) return { max: true };
  const min = control.parent?.get('MinOption')?.value as number | null | undefined;
  return min != null && Number(value) < min ? { belowMin: true } : null;
}

/**
 * Items Options: legacy frmItemsOptionsSetup. Choose a category and an item, then one of the item's option groups or a
 * new one, tick its options and set how many the waiter must (minimum: 0 optional, 1 at least one) and may (maximum)
 * choose on the sales screen. Save replaces the group's options. Delete shows only with the delete permission, as
 * legacy; the API refuses a group that sales name.
 */
@Component({
  selector: 'app-items-options',
  imports: [ReactiveFormsModule, GridDirective, GridPagerComponent],
  templateUrl: './items-options.component.html',
})
export class ItemsOptionsComponent implements OnInit {
  private readonly api = inject(ItemSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly newGroup = NEW_GROUP;
  readonly maxOptionLimit = MAX_OPTION;
  readonly categories = signal<ItemCategoryOption[]>([]);
  readonly allItems = signal<ItemsOptionsItem[]>([]);
  readonly options = signal<ItemsOptionsOption[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly categoryId = signal<string | null>(null);
  readonly item = signal<ItemsOptionsItem | null>(null);
  readonly items = computed(() => {
    const id = this.categoryId();
    return id ? this.allItems().filter((i) => i.CategoryId === id) : [];
  });

  /** The item's groups and the name a new group gets; null until an item is chosen and loaded. */
  readonly groups = signal<ItemOptionGroup[] | null>(null);
  readonly nextGroupName = signal('');
  readonly isLoadingGroups = signal(false);
  readonly groupsError = signal('');
  /** The chosen group's name, or NEW_GROUP. */
  readonly groupName = signal<string>(NEW_GROUP);
  readonly group = computed(() => this.groups()?.find((g) => g.GroupName === this.groupName()) ?? null);

  /** Ticked option ids, and what was saved, to tell unsaved changes. */
  readonly selected = signal<ReadonlySet<string>>(new Set());
  private readonly savedState = signal('');

  readonly form = this.fb.group({
    MinOption: this.fb.control<number | null>(null, [Validators.required]),
    MaxOption: this.fb.nonNullable.control('', [requiredText, maxOption]),
  });
  readonly submitted = signal(false);
  readonly optionsTouched = signal(false);

  readonly search = signal('');
  readonly showSelectedOnly = signal(false);
  readonly shownOptions = computed(() => {
    const term = this.search().trim().toLowerCase();
    const selected = this.selected();
    return this.options().filter(
      (o) =>
        (!this.showSelectedOnly() || selected.has(o.Id)) &&
        (!term || [o.Id, o.Name, o.KitchenName].some((v) => (v ?? '').toLowerCase().includes(term))),
    );
  });
  /** Options ticked but no longer in the option list (deleted elsewhere). */
  readonly missingSelected = computed(() => {
    const known = new Set(this.options().map((o) => o.Id));
    return [...this.selected()].filter((id) => !known.has(id));
  });

  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getItemsOptionsSetup().subscribe({
      next: (data) => {
        this.categories.set(data.Categories ?? []);
        this.allItems.set(data.Items ?? []);
        this.options.set(data.Options ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the page. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  async onCategory(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    if (!(await this.discardChanges())) {
      select.value = this.categoryId() ?? '';
      return;
    }
    this.categoryId.set(select.value || null);
    this.item.set(null);
    this.clearGroups();
    this.clearStatus();
  }

  async onItem(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const item = this.items().find((i) => i.ItemId === select.value) ?? null;
    if (!(await this.discardChanges())) {
      select.value = this.item()?.ItemId ?? '';
      return;
    }
    this.item.set(item);
    this.clearGroups();
    this.clearStatus();
    if (item) {
      this.loadGroups(item.ItemId, null);
    }
  }

  async onGroup(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    if (!(await this.discardChanges())) {
      select.value = this.groupName();
      return;
    }
    this.clearStatus();
    this.showGroup(select.value);
  }

  loadGroups(itemId: string, show: string | null): void {
    this.isLoadingGroups.set(true);
    this.groupsError.set('');
    this.api.getItemOptionGroups(itemId).subscribe({
      next: (result) => {
        this.isLoadingGroups.set(false);
        const data = result.Data;
        this.groups.set(data?.Groups ?? []);
        this.nextGroupName.set(data?.NextGroupName ?? '');
        // Legacy opened the item on "Is New" unless asked; open the item's first group so its options show.
        const groups = data?.Groups ?? [];
        this.showGroup(show ?? groups[0]?.GroupName ?? NEW_GROUP);
      },
      error: (error) => {
        this.isLoadingGroups.set(false);
        this.groupsError.set(apiErrorMessage(error, "Couldn't load the item's option groups. Try again.", FORBIDDEN));
      },
    });
  }

  retryGroups(): void {
    const item = this.item();
    if (item) {
      this.loadGroups(item.ItemId, null);
    }
  }

  toggle(optionId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Set(this.selected());
    if (checked) {
      next.add(optionId);
    } else {
      next.delete(optionId);
    }
    this.selected.set(next);
    this.optionsTouched.set(true);
  }

  /** Ticks or clears every option the search shows. */
  toggleShown(checked: boolean): void {
    const next = new Set(this.selected());
    for (const o of this.shownOptions()) {
      if (checked) {
        next.add(o.Id);
      } else {
        next.delete(o.Id);
      }
    }
    this.selected.set(next);
    this.optionsTouched.set(true);
  }

  allShownSelected(): boolean {
    const shown = this.shownOptions();
    const selected = this.selected();
    return shown.length > 0 && shown.every((o) => selected.has(o.Id));
  }

  /** Drops ticked options that are no longer in the option list. */
  removeMissing(): void {
    const missing = new Set(this.missingSelected());
    this.selected.set(new Set([...this.selected()].filter((id) => !missing.has(id))));
    this.optionsTouched.set(true);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onMinChange(): void {
    this.form.controls.MaxOption.updateValueAndValidity();
  }

  optionsInvalid(): boolean {
    return (this.optionsTouched() || this.submitted()) && (this.selected().size === 0 || this.selected().size > OPTIONS_PER_GROUP_MAX);
  }

  optionsMessage(): string {
    return this.selected().size === 0 ? 'Tick at least one option.' : `A group can hold at most ${OPTIONS_PER_GROUP_MAX} options.`;
  }

  hasError(field: 'MinOption' | 'MaxOption'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  maxMessage(): string {
    const control = this.form.controls.MaxOption;
    if (control.hasError('required')) return 'Enter the maximum.';
    if (control.hasError('number')) return 'Enter a whole number such as 1 or 1000.';
    if (control.hasError('max')) return `Enter ${MAX_OPTION} or less.`;
    return "The maximum can't be less than the minimum.";
  }

  isDirty(): boolean {
    return !!this.item() && this.groups() !== null && this.state() !== this.savedState();
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    this.clearStatus(false);
    const item = this.item();
    if (!item || this.isSaving() || this.isDeleting()) {
      return;
    }
    if (this.form.invalid || this.optionsInvalid() || this.selected().size === 0) {
      setTimeout(() => (document.querySelector('app-items-options .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    if (this.missingSelected().length > 0) {
      this.error.set('This group holds options that no longer exist. Remove them (above the option list) and save again.');
      return;
    }
    const isNew = this.groupName() === NEW_GROUP;
    if (isNew && !this.nextGroupName()) {
      this.error.set("This item can't have another option group. Add the options to one of its groups instead.");
      return;
    }
    const v = this.form.getRawValue();
    const before = new Set((this.groups() ?? []).map((g) => g.GroupName));
    this.isSaving.set(true);
    this.api
      .saveItemOptionGroup({
        ItemId: item.ItemId,
        GroupName: isNew ? null : this.groupName(),
        MinOption: v.MinOption,
        MaxOption: Number(v.MaxOption.trim()),
        OptionIds: [...this.selected()],
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          const data = result.Data;
          const groups = data?.Groups ?? [];
          // A new group is the one that was not there before.
          const saved = isNew ? (groups.find((g) => !before.has(g.GroupName))?.GroupName ?? this.nextGroupName()) : this.groupName();
          this.groups.set(groups);
          this.nextGroupName.set(data?.NextGroupName ?? '');
          this.showGroup(saved ?? NEW_GROUP);
          this.message.set(result.Messages?.[0] ?? 'Data Inserted Successfully');
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the option group. Try again.", FORBIDDEN));
        },
      });
  }

  async delete(): Promise<void> {
    const item = this.item();
    const group = this.group();
    if (!item || !group || !this.canDelete() || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete option group ${group.GroupName} of "${item.Name.trim()}"?`, {
      title: 'Delete option group',
      yesLabel: 'Delete',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.clearStatus();
    this.isDeleting.set(true);
    this.api.deleteItemOptionGroup(item.ItemId, group.GroupName).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.loadGroups(item.ItemId, null);
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the option group. Try again.", FORBIDDEN));
      },
    });
  }

  /** Back to what is saved for the chosen group. */
  async discard(): Promise<void> {
    if (await this.discardChanges()) {
      this.clearStatus();
      this.showGroup(this.groupName());
    }
  }

  optionName(id: string): string {
    return this.options().find((o) => o.Id === id)?.Name ?? id;
  }

  private showGroup(name: string): void {
    const group = this.groups()?.find((g) => g.GroupName === name) ?? null;
    this.groupName.set(group ? group.GroupName : NEW_GROUP);
    this.selected.set(new Set(group?.OptionIds ?? []));
    // A new group starts as legacy's live groups mostly are: at least one, no real limit.
    this.form.reset({
      MinOption: group ? group.MinOption : 1,
      MaxOption: group ? String(group.MaxOption) : String(MAX_OPTION),
    });
    this.submitted.set(false);
    this.optionsTouched.set(false);
    this.showSelectedOnly.set(false);
    this.savedState.set(this.state());
  }

  private state(): string {
    const v = this.form.getRawValue();
    return JSON.stringify([v.MinOption, (v.MaxOption ?? '').trim(), [...this.selected()].sort()]);
  }

  private clearGroups(): void {
    this.groups.set(null);
    this.nextGroupName.set('');
    this.groupsError.set('');
    this.groupName.set(NEW_GROUP);
    this.selected.set(new Set());
    this.savedState.set('');
    this.form.reset({ MinOption: 1, MaxOption: String(MAX_OPTION) });
    this.submitted.set(false);
    this.optionsTouched.set(false);
  }

  /** True when there is nothing unsaved, or the user agrees to drop it. */
  private async discardChanges(): Promise<boolean> {
    if (!this.isDirty()) {
      return true;
    }
    return this.confirm.ask('This option group has changes that are not saved. Discard them?', {
      title: 'Unsaved changes',
      yesLabel: 'Discard',
      noLabel: 'Keep editing',
    });
  }

  private clearStatus(resetSubmitted = true): void {
    if (resetSubmitted) {
      this.submitted.set(false);
    }
    this.message.set('');
    this.error.set('');
  }
}
