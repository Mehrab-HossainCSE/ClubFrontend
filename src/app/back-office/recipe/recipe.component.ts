import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import {
  ItemCategoryOption,
  Recipe,
  RecipeKind,
  RecipeLine,
  RecipeOwner,
  RecipeRawMaterial,
  SetupOption,
} from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limits as the API (RecipeRules). */
const QTY_MAX = 100_000;
const COST_MAX = 10_000_000;
const PERCENT_MAX = 100_000;
const LINES_MAX = 200;
const DECIMAL_PATTERN = /^\d+(\.\d{1,4})?$/;

/** What each route's page is called and what it builds a recipe for. */
interface RecipePage {
  heading: string;
  /** "Item", "Option", "Add-on": the owner's label. */
  owner: string;
  ownerLower: string;
  hasCategory: boolean;
  hasHhPrice: boolean;
}

const PAGES: Record<RecipeKind, RecipePage> = {
  ItemRecipe: { heading: 'Item Recipe Management', owner: 'Item', ownerLower: 'item', hasCategory: true, hasHhPrice: true },
  OptionRecipe: { heading: 'Option Recipe Management', owner: 'Option', ownerLower: 'option', hasCategory: false, hasHhPrice: true },
  AddonsRecipe: { heading: 'Addons Recipe Management', owner: 'Add-on', ownerLower: 'add-on', hasCategory: false, hasHhPrice: false },
};

type LineField = 'GroupId' | 'RawMaterialId' | 'RecipeQty';
type RecipeField = 'StandardQty' | 'OtherCost' | 'OtherCostPercent';

/**
 * An amount typed as text: a number with at most 4 decimals (money columns), from 0 (or above 0) to max.
 * Error keys: number, max, zero. Empty passes (pair with requiredText where it is required).
 */
function amount(max: number, allowZero: boolean): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = (control.value ?? '').toString().trim();
    if (value === '') return null;
    if (!DECIMAL_PATTERN.test(value)) return { number: true };
    const n = Number(value);
    if (n > max) return { max: true };
    return !allowZero && n === 0 ? { zero: true } : null;
  };
}

/** A number as the form's text; 0 shows as empty where empty saves as 0. */
function text(value: number | null | undefined, emptyWhenZero = false): string {
  if (value == null || (emptyWhenZero && value === 0)) return '';
  return String(value);
}

function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** A number typed in a field, or 0 when it is empty or not a number. */
function numberOf(value: string): number {
  const t = (value ?? '').trim();
  return DECIMAL_PATTERN.test(t) ? Number(t) : 0;
}

/**
 * Recipe Management: legacy frmItemRecipeManagement, frmOptionsRecipeManagement and frmAddonsRecipe, one page for
 * the three (route data.kind). Choose the item (category first), option or add-on; its saved lines load. Lines are
 * added, changed and removed on the page and saved together, as legacy. Cost per line = recipe CPU × quantity;
 * the warning shows when the cost reaches the marginal cost (price less the profit percent), as legacy.
 */
@Component({
  selector: 'app-recipe',
  imports: [ReactiveFormsModule, DecimalPipe],
  templateUrl: './recipe.component.html',
})
export class RecipeComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly qtyInput = viewChild<ElementRef<HTMLInputElement>>('qtyInput');

  readonly kind: RecipeKind = (inject(ActivatedRoute).snapshot.data['kind'] as RecipeKind) ?? 'ItemRecipe';
  readonly page = PAGES[this.kind];

  readonly owners = signal<RecipeOwner[]>([]);
  readonly categories = signal<ItemCategoryOption[]>([]);
  readonly groups = signal<SetupOption[]>([]);
  readonly rawMaterials = signal<RecipeRawMaterial[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** Items only: the category the item list is narrowed to. */
  readonly categoryId = signal<string | null>(null);
  readonly ownerChoices = computed(() => {
    const owners = this.owners();
    if (!this.page.hasCategory) return owners;
    const category = this.categoryId();
    return category ? owners.filter((o) => o.CategoryId === category) : [];
  });

  /** The item, option or add-on whose recipe is shown; null until one is chosen. */
  readonly owner = signal<RecipeOwner | null>(null);
  readonly isRecipeLoading = signal(false);
  readonly recipeError = signal('');
  readonly lines = signal<RecipeLine[]>([]);
  /** True after a change the API has not saved yet. */
  readonly dirty = signal(false);

  /** The raw material whose line is being changed; null while adding. */
  readonly editingLine = signal<number | null>(null);
  readonly lineSubmitted = signal(false);
  readonly lineForm = this.fb.group({
    GroupId: this.fb.control<number | null>(null, [Validators.required]),
    RawMaterialId: this.fb.control<number | null>(null, [Validators.required, (c: AbstractControl) => this.notInRecipe(c)]),
    RecipeQty: this.fb.nonNullable.control('', [requiredText, amount(QTY_MAX, false)]),
  });
  readonly lineGroupId = signal<number | null>(null);
  readonly lineRawMaterialId = signal<number | null>(null);
  readonly groupRawMaterials = computed(() => {
    const group = this.lineGroupId();
    return group == null ? [] : this.rawMaterials().filter((m) => m.GroupId === group);
  });
  readonly chosenRawMaterial = computed(() => {
    const id = this.lineRawMaterialId();
    return id == null ? null : (this.rawMaterials().find((m) => m.Id === id) ?? null);
  });
  /** Unit and CPU shown beside the quantity: the line's own (its saved unit) while changing it, else the raw material's. */
  readonly lineInfo = computed<{ UnitName: string; RecipeCpu: number } | null>(() => {
    const editing = this.editingLine();
    if (editing != null) {
      return this.lines().find((l) => l.RawMaterialId === editing) ?? null;
    }
    return this.chosenRawMaterial();
  });

  readonly submitted = signal(false);
  readonly recipeForm = this.fb.group({
    StandardQty: this.fb.nonNullable.control('1', [requiredText, amount(QTY_MAX, false)]),
    OtherCost: this.fb.nonNullable.control('', [amount(COST_MAX, true)]),
    OtherCostPercent: this.fb.nonNullable.control('', [amount(PERCENT_MAX, true)]),
  });
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  /** Raw material cost: Σ recipe CPU × quantity (legacy "Cost"). */
  readonly cost = computed(() => this.lines().reduce((sum, l) => sum + l.RecipeCpu * l.RecipeQty, 0));
  /** Regular price less the profit percent (legacy "Marginal Cost"). */
  readonly marginalCost = computed(() => {
    const o = this.owner();
    return o ? o.RegularPrice - (o.ProfitPercent * o.RegularPrice) / 100 : 0;
  });
  readonly exceedsMarginal = computed(() => this.lines().length > 0 && this.cost() >= this.marginalCost());
  /** Other cost as typed, kept in a signal so the total follows it. */
  readonly otherCost = signal(0);
  readonly totalCost = computed(() => this.cost() + this.otherCost());

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getRecipeSetup(this.kind).subscribe({
      next: (data) => {
        this.owners.set(data.Owners ?? []);
        this.categories.set(data.Categories ?? []);
        this.groups.set(data.Groups ?? []);
        this.rawMaterials.set(data.RawMaterials ?? []);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, `Couldn't load the ${this.page.ownerLower}s. Try again.`, FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  async onCategory(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const value = select.value || null;
    if (!(await this.discardChanges())) {
      select.value = this.categoryId() ?? '';
      return;
    }
    this.categoryId.set(value);
    this.clearRecipe();
  }

  async onOwner(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const owner = this.owners().find((o) => o.Id === select.value) ?? null;
    if (!(await this.discardChanges())) {
      select.value = this.owner()?.Id ?? '';
      return;
    }
    this.clearRecipe();
    this.owner.set(owner);
    if (owner) {
      this.loadRecipe(owner);
    }
  }

  loadRecipe(owner: RecipeOwner): void {
    this.isRecipeLoading.set(true);
    this.recipeError.set('');
    this.api.getRecipe(this.kind, owner.Id).subscribe({
      next: (result) => {
        this.isRecipeLoading.set(false);
        if (this.owner()?.Id === owner.Id && result.Data) {
          this.showRecipe(result.Data);
        }
      },
      error: (error) => {
        this.isRecipeLoading.set(false);
        this.recipeError.set(apiErrorMessage(error, "Couldn't load the recipe. Try again.", FORBIDDEN));
      },
    });
  }

  onLineGroup(): void {
    this.lineGroupId.set(this.lineForm.controls.GroupId.value);
    this.lineForm.controls.RawMaterialId.setValue(null);
    this.lineRawMaterialId.set(null);
  }

  onLineRawMaterial(): void {
    this.lineRawMaterialId.set(this.lineForm.controls.RawMaterialId.value);
    this.qtyInput()?.nativeElement.focus();
  }

  /** Add (or, while a line is being changed, update) the line, as legacy's Add / Update button. */
  saveLine(): void {
    this.lineSubmitted.set(true);
    if (this.lineForm.invalid) {
      setTimeout(() => (document.querySelector('app-recipe .recipe-line-form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const qty = Number(this.lineForm.controls.RecipeQty.value.trim());
    const editing = this.editingLine();
    if (editing != null) {
      this.lines.update((rows) => rows.map((l) => (l.RawMaterialId === editing ? { ...l, RecipeQty: qty } : l)));
    } else {
      const m = this.chosenRawMaterial();
      if (!m || this.lines().length >= LINES_MAX) {
        return;
      }
      this.lines.update((rows) => [
        ...rows,
        { RawMaterialId: m.Id, RawMaterialName: m.Name, GroupId: m.GroupId, RecipeQty: qty, UnitId: m.UnitId, UnitName: m.UnitName, RecipeCpu: m.RecipeCpu },
      ]);
    }
    this.markChanged();
    this.syncOtherCostPercent();
    this.resetLineForm(true);
  }

  editLine(line: RecipeLine): void {
    this.editingLine.set(line.RawMaterialId);
    this.lineGroupId.set(line.GroupId || null);
    this.lineRawMaterialId.set(line.RawMaterialId);
    this.lineForm.reset({ GroupId: line.GroupId || null, RawMaterialId: line.RawMaterialId, RecipeQty: text(line.RecipeQty) });
    this.lineForm.controls.GroupId.disable();
    this.lineForm.controls.RawMaterialId.disable();
    this.lineSubmitted.set(false);
    this.qtyInput()?.nativeElement.focus();
  }

  cancelLine(): void {
    this.resetLineForm(false);
  }

  async removeLine(line: RecipeLine): Promise<void> {
    const yes = await this.confirm.ask(`Remove "${line.RawMaterialName.trim()}" from this recipe?`, {
      title: 'Remove raw material',
      yesLabel: 'Remove',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.lines.update((rows) => rows.filter((l) => l.RawMaterialId !== line.RawMaterialId));
    if (this.editingLine() === line.RawMaterialId) {
      this.resetLineForm(false);
    }
    this.markChanged();
    this.syncOtherCostPercent();
  }

  /** Line cost, as legacy's grid: recipe CPU × quantity, 2 decimals. */
  lineCost(line: RecipeLine): number {
    return round(line.RecipeCpu * line.RecipeQty, 2);
  }

  /** The line's share of the raw material cost, in percent. */
  linePercent(line: RecipeLine): number {
    const total = this.cost();
    return total > 0 ? round(((line.RecipeCpu * line.RecipeQty) / total) * 100, 2) : 0;
  }

  /** Typing the other cost works out its percent of the cost, as legacy. */
  onOtherCost(): void {
    const other = numberOf(this.recipeForm.controls.OtherCost.value);
    this.otherCost.set(other);
    const cost = this.cost();
    const percent = this.recipeForm.controls.OtherCost.value.trim() === '' ? '' : String(cost > 0 ? round((other * 100) / cost, 2) : 0);
    this.recipeForm.controls.OtherCostPercent.setValue(percent);
    this.markChanged();
  }

  /** Typing the percent works out the other cost, as legacy. */
  onOtherCostPercent(): void {
    const percent = numberOf(this.recipeForm.controls.OtherCostPercent.value);
    const other = round((this.cost() * percent) / 100, 2);
    const empty = this.recipeForm.controls.OtherCostPercent.value.trim() === '';
    this.recipeForm.controls.OtherCost.setValue(empty ? '' : String(other));
    this.otherCost.set(empty ? 0 : other);
    this.markChanged();
  }

  markChanged(): void {
    this.dirty.set(true);
    this.message.set('');
  }

  hasLineError(field: LineField): boolean {
    const control = this.lineForm.controls[field];
    return control.invalid && (control.touched || this.lineSubmitted());
  }

  lineMessage(field: LineField): string {
    const control = this.lineForm.controls[field];
    switch (field) {
      case 'GroupId':
        return 'Choose the raw material group.';
      case 'RawMaterialId':
        return control.hasError('duplicate') ? 'This raw material is already in the recipe.' : 'Choose the raw material.';
      case 'RecipeQty':
        return this.amountMessage(control, 'the recipe quantity', QTY_MAX);
    }
  }

  hasError(field: RecipeField): boolean {
    const control = this.recipeForm.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  recipeMessage(field: RecipeField): string {
    const control = this.recipeForm.controls[field];
    switch (field) {
      case 'StandardQty':
        return this.amountMessage(control, 'the standard quantity', QTY_MAX);
      case 'OtherCost':
        return this.amountMessage(control, 'the other cost', COST_MAX);
      case 'OtherCostPercent':
        return this.amountMessage(control, 'the other cost percent', PERCENT_MAX);
    }
  }

  async save(): Promise<void> {
    const owner = this.owner();
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (!owner || this.isSaving()) {
      return;
    }
    if (this.lines().length === 0) {
      this.error.set('No data for save');
      return;
    }
    if (this.recipeForm.invalid) {
      setTimeout(() => (document.querySelector('app-recipe .recipe-cost-form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to save the recipe of "${owner.Name.trim()}"?`, {
      title: 'Save recipe',
      yesLabel: 'Save',
      noLabel: 'Not yet',
    });
    if (!yes) {
      return;
    }
    const v = this.recipeForm.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveRecipe(this.kind, {
        OwnerId: owner.Id,
        StandardQty: Number(v.StandardQty.trim()),
        OtherCost: v.OtherCost.trim() === '' ? null : Number(v.OtherCost.trim()),
        OtherCostPercent: v.OtherCostPercent.trim() === '' ? null : Number(v.OtherCostPercent.trim()),
        Lines: this.lines().map((l) => ({ RawMaterialId: l.RawMaterialId, RecipeQty: l.RecipeQty })),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          if (result.Data) {
            this.showRecipe(result.Data);
          }
          this.message.set(result.Messages?.[0] ?? 'Saved successfully');
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the recipe. Try again.", FORBIDDEN));
        },
      });
  }

  /** Back to the saved recipe. */
  async discard(): Promise<void> {
    const owner = this.owner();
    if (owner && (await this.discardChanges())) {
      this.clearRecipe();
      this.owner.set(owner);
      this.loadRecipe(owner);
    }
  }

  /** The raw material cost changed: the other cost keeps its amount and its percent follows. */
  private syncOtherCostPercent(): void {
    const typed = this.recipeForm.controls.OtherCost.value.trim();
    if (typed === '') {
      return;
    }
    const cost = this.cost();
    this.recipeForm.controls.OtherCostPercent.setValue(String(cost > 0 ? round((numberOf(typed) * 100) / cost, 2) : 0));
  }

  private showRecipe(recipe: Recipe): void {
    this.lines.set(recipe.Lines ?? []);
    this.recipeForm.reset({
      StandardQty: text(recipe.StandardQty || 1),
      OtherCost: text(recipe.OtherCost, true),
      OtherCostPercent: text(recipe.OtherCostPercent, true),
    });
    this.otherCost.set(recipe.OtherCost ?? 0);
    this.submitted.set(false);
    this.dirty.set(false);
    this.resetLineForm(false);
  }

  private clearRecipe(): void {
    this.owner.set(null);
    this.lines.set([]);
    this.recipeForm.reset({ StandardQty: '1', OtherCost: '', OtherCostPercent: '' });
    this.otherCost.set(0);
    this.dirty.set(false);
    this.submitted.set(false);
    this.recipeError.set('');
    this.message.set('');
    this.error.set('');
    this.resetLineForm(false);
  }

  /** True when there is nothing unsaved, or the user agrees to drop it. */
  private async discardChanges(): Promise<boolean> {
    if (!this.dirty()) {
      return true;
    }
    return this.confirm.ask('This recipe has changes that are not saved. Discard them?', {
      title: 'Unsaved changes',
      yesLabel: 'Discard',
      noLabel: 'Keep editing',
      danger: true,
    });
  }

  /** After adding a line the group stays chosen, as legacy, so the next raw material of it is quick to add. */
  private resetLineForm(keepGroup: boolean): void {
    const group = keepGroup ? this.lineGroupId() : null;
    this.editingLine.set(null);
    this.lineForm.controls.GroupId.enable();
    this.lineForm.controls.RawMaterialId.enable();
    this.lineForm.reset({ GroupId: group, RawMaterialId: null, RecipeQty: '' });
    this.lineGroupId.set(group);
    this.lineRawMaterialId.set(null);
    this.lineSubmitted.set(false);
  }

  private amountMessage(control: AbstractControl, label: string, max: number): string {
    if (control.hasError('required')) return `Enter ${label}.`;
    if (control.hasError('number')) return 'Enter a number such as 2 or 2.5 (up to 4 decimals).';
    if (control.hasError('zero')) return 'Enter more than 0.';
    return `Enter ${max.toLocaleString('en-US')} or less.`;
  }

  /** Legacy: "This record already enterd" — one line per raw material (checked while adding). */
  private notInRecipe(control: AbstractControl): ValidationErrors | null {
    const id = control.value as number | null;
    if (id == null || !this.lines || this.editingLine?.() != null) {
      return null;
    }
    return this.lines().some((l) => l.RawMaterialId === id) ? { duplicate: true } : null;
  }
}
