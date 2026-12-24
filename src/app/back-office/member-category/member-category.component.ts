import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { MemberCategory } from '../shared/back-office.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
const NAME_MAX = 100;

@Component({
  selector: 'app-member-category',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './member-category.component.html',
})
export class MemberCategoryComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly categories = signal<MemberCategory[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly editing = signal<MemberCategory | null>(null);
  readonly search = signal('');
  readonly visibleCategories = computed(() => {
    const term = this.search().trim().toLowerCase();
    return term ? this.categories().filter((row) => row.Name.toLowerCase().includes(term)) : this.categories();
  });

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (control: AbstractControl) => this.uniqueName(control)]],
    IsActive: [true],
    IsSubscribed: [false],
  });
  readonly submitted = signal(false);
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
    this.api.getMemberCategories().subscribe({
      next: (categories) => {
        this.categories.set(categories ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load member categories. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(category: MemberCategory): void {
    this.editing.set(category);
    this.form.reset({
      Name: category.Name,
      IsActive: category.IsActive,
      IsSubscribed: category.IsSubscribed,
    });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(): boolean {
    const control = this.form.controls.Name;
    return control.invalid && (control.touched || this.submitted());
  }

  nameMessage(): string {
    const control = this.form.controls.Name;
    if (control.hasError('required')) return 'Enter the member category name.';
    if (control.hasError('duplicate')) return 'A member category with this name already exists.';
    return `Use ${NAME_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      this.nameInput()?.nativeElement.focus();
      return;
    }

    const value = this.form.getRawValue();
    this.isSaving.set(true);
    this.api.saveMemberCategory({
      Id: this.editing()?.Id ?? null,
      Name: value.Name.trim(),
      IsActive: value.IsActive,
      IsSubscribed: value.IsSubscribed,
    }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Member category saved successfully.');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the member category. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const category = this.editing();
    if (!category || this.isDeleting() || this.isSaving()) return;

    if (category.MemberCount > 0) {
      this.error.set(`"${category.Name}" is in use by ${category.MemberCount} member(s) and can't be deleted.`);
      return;
    }

    const yes = await this.confirm.ask(`Are you sure you want to delete "${category.Name}"?`, {
      title: 'Delete member category',
      yesLabel: 'Delete',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) return;

    this.message.set('');
    this.error.set('');
    this.isDeleting.set(true);
    this.api.deleteMemberCategory(category.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Member category deleted successfully.');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the member category. Try again.", FORBIDDEN));
      },
    });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').trim().toLowerCase();
    if (!name) return null;
    const editingId = this.editing()?.Id;
    return this.categories().some((category) =>
      category.Id !== editingId && category.Name.trim().toLowerCase() === name
    ) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', IsActive: true, IsSubscribed: false });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
