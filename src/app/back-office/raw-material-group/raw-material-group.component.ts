import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { RawMaterialGroup } from '../shared/back-office.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** RawMeterialGroup.GroupName is nvarchar(50). */
const NAME_MAX = 50;

/**
 * Raw Material Group: legacy RawMeterialGroupManagement. The group code is given by the API on save
 * ("006" after "005"), as legacy. Delete is open to every user of the page, as legacy; a group that raw
 * materials use can't be deleted (the button says why, and the API refuses it too). The API checks every rule again.
 */
@Component({
  selector: 'app-raw-material-group',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './raw-material-group.component.html',
})
export class RawMaterialGroupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly rows = signal<RawMaterialGroup[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The group being edited; null while adding a new one. */
  readonly editing = signal<RawMaterialGroup | null>(null);
  /** Raw materials in the group being edited (it can't be deleted while any are). */
  readonly inUse = computed(() => this.editing()?.RawMaterialCount ?? 0);

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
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
    this.api.getRawMaterialGroups().subscribe({
      next: (rows) => {
        this.rows.set(rows ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the raw material groups. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: RawMaterialGroup): void {
    this.editing.set(row);
    this.form.reset({ Name: row.Name.trim() });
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
    if (control.hasError('required')) return 'Enter the group name.';
    if (control.hasError('duplicate')) return 'A group with this name already exists.';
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
    this.isSaving.set(true);
    this.api.saveRawMaterialGroup({ Id: this.editing()?.Id ?? null, Name: this.form.getRawValue().Name.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the group. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || this.inUse() > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Name.trim()}"?`, {
      title: 'Delete group',
      yesLabel: 'Delete',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.message.set('');
    this.error.set('');
    this.isDeleting.set(true);
    this.api.deleteRawMaterialGroup(row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the group. Try again.", FORBIDDEN));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the group being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.rows) {
      return null;
    }
    return nameTaken(this.rows(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
