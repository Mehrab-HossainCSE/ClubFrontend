import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { GlobalSetupApiService } from '../shared/global-setup-api.service';
import { AreaOption, DiningTable } from '../shared/global-setup.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** TablesSetup.TableName nvarchar(250); chairs 1 to 100 (live tables have 2 to 50). */
const NAME_MAX = 250;
const CHAIRS_MIN = 1;
const CHAIRS_MAX = 100;

type Field = 'AreaId' | 'Name' | 'NoOfChair';

/**
 * Table Setup: legacy frmTableSetup (TablesSetup + ChairSetup). The list shows one area at a time, as legacy.
 * Saving makes the table's chairs 1..N; while any chair of the table is booked the chair count is locked
 * and the table can't be deleted (the API refuses both too).
 */
@Component({
  selector: 'app-table-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './table-setup.component.html',
})
export class TableSetupComponent implements OnInit {
  private readonly api = inject(GlobalSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly chairsMin = CHAIRS_MIN;
  readonly chairsMax = CHAIRS_MAX;

  readonly tables = signal<DiningTable[]>([]);
  readonly areas = signal<AreaOption[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The area whose tables the list shows. */
  readonly areaFilter = signal<number | null>(null);
  readonly visibleTables = computed(() => this.tables().filter((t) => t.AreaId === this.areaFilter()));
  readonly visibleChairs = computed(() => this.visibleTables().reduce((sum, t) => sum + t.NoOfChair, 0));

  /** The table being edited; null while adding a new one. */
  readonly editing = signal<DiningTable | null>(null);
  readonly bookedChairs = computed(() => this.editing()?.BookedChairs ?? 0);

  readonly form = this.fb.group({
    AreaId: this.fb.control<number | null>(null, Validators.required),
    Name: this.fb.nonNullable.control('', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]),
    NoOfChair: this.fb.control<number | null>(null, [Validators.required, Validators.min(CHAIRS_MIN), Validators.max(CHAIRS_MAX), wholeNumber]),
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  constructor() {
    // The name is unique within an area: check it again when the area changes.
    this.form.controls.AreaId.valueChanges.subscribe(() => this.form.controls.Name.updateValueAndValidity({ emitEvent: false }));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getTables().subscribe({
      next: (data) => {
        this.tables.set(data.Tables ?? []);
        this.areas.set(data.Areas ?? []);
        this.canDelete.set(!!data.CanDelete);
        const filter = this.areaFilter();
        if (filter === null || !this.areas().some((a) => a.Id === filter)) {
          this.areaFilter.set(this.areas()[0]?.Id ?? null);
        }
        if (!this.editing() && this.form.controls.AreaId.value === null) {
          this.form.controls.AreaId.setValue(this.areaFilter());
        }
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the tables. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  /** Shows another area's tables; a new table goes to that area. */
  showArea(value: string): void {
    const id = Number(value);
    this.areaFilter.set(id);
    if (!this.editing()) {
      this.form.controls.AreaId.setValue(id);
    }
  }

  edit(table: DiningTable): void {
    this.editing.set(table);
    this.form.reset({ AreaId: table.AreaId, Name: table.Name, NoOfChair: table.NoOfChair });
    if (table.BookedChairs > 0) {
      this.form.controls.NoOfChair.disable();
    } else {
      this.form.controls.NoOfChair.enable();
    }
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  errorMessage(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'AreaId':
        return 'Select the area.';
      case 'Name':
        if (control.hasError('required')) return 'Enter the table name.';
        if (control.hasError('duplicate')) return 'This area already has a table with this name.';
        return `Use ${NAME_MAX} characters or fewer.`;
      default:
        return control.hasError('required')
          ? 'Enter the number of chairs.'
          : `Enter a whole number from ${CHAIRS_MIN} to ${CHAIRS_MAX}.`;
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-table-setup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const areaId = v.AreaId!;
    this.isSaving.set(true);
    this.api.saveTable({ Id: this.editing()?.Id ?? null, AreaId: areaId, Name: v.Name.trim(), NoOfChair: v.NoOfChair }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.areaFilter.set(areaId);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the table. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const table = this.editing();
    if (!table || table.BookedChairs > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${table.Name}" and its ${table.NoOfChair} chairs?`, {
      title: 'Delete table',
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
    this.api.deleteTable(table.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the table. Try again.", "You don't have permission to delete."));
      },
    });
  }

  /** Same as the API: unique within the area, trimmed, any case. */
  private uniqueName(control: AbstractControl): ValidationErrors | null {
    const name = (control.value ?? '').trim().toLowerCase();
    const areaId = this.form?.controls.AreaId.value;
    if (!name || !this.tables || areaId === null || areaId === undefined) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.tables().some((t) => t.Id !== editingId && t.AreaId === Number(areaId) && t.Name.trim().toLowerCase() === name)
      ? { duplicate: true }
      : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.controls.NoOfChair.enable();
    this.form.reset({ AreaId: this.areaFilter(), Name: '', NoOfChair: null });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}

function wholeNumber(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return value === null || value === '' || Number.isInteger(Number(value)) ? null : { whole: true };
}
