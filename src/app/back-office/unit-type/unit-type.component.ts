import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { requiredText } from '../shared/setup-validators';
import { UnitType } from '../shared/back-office.models';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** UnitType.UnitName is nvarchar(50). */
const NAME_MAX = 50;

/**
 * Unit Type: legacy UnitTypeManagement (UnitType). A unit is edited from the list. Delete is open to every
 * user of the page, as legacy; the API refuses a unit still in use. The API checks every rule again.
 */
@Component({
  selector: 'app-unit-type',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './unit-type.component.html',
})
export class UnitTypeComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  /** Page title: the route's data.heading (Unit Type Management under Raw Material Setup), else Unit Type. */
  readonly heading: string = inject(ActivatedRoute).snapshot.data['heading'] ?? 'Unit Type';
  readonly nameMax = NAME_MAX;
  readonly units = signal<UnitType[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The unit being edited; null while adding a new one. */
  readonly editing = signal<UnitType | null>(null);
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
    this.api.getUnitTypes().subscribe({
      next: (units) => {
        this.units.set(units ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the units. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(unit: UnitType): void {
    this.editing.set(unit);
    this.form.reset({ Name: unit.Name });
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
    if (control.hasError('required')) return 'Enter the unit name.';
    if (control.hasError('duplicate')) return 'A unit with this name already exists.';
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
    this.api.saveUnitType({ Id: this.editing()?.Id ?? null, Name: this.form.getRawValue().Name.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Unit Name Inserted Successfully...');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the unit. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const unit = this.editing();
    if (!unit || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${unit.Name}"?`, {
      title: 'Delete unit',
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
    this.api.deleteUnitType(unit.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Unit Name deleted Successfully...');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the unit. Try again.", FORBIDDEN));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the unit being edited. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').trim().toLowerCase();
    if (!name || !this.units) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.units().some((u) => u.Id !== editingId && u.Name.trim().toLowerCase() === name) ? { duplicate: true } : null;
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
