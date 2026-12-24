import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { GlobalSetupApiService } from '../shared/global-setup-api.service';
import { AreaSetup } from '../shared/global-setup.models';
import { nameTaken, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Area.Name nvarchar(100), Area.PrinterName nvarchar(500). */
const NAME_MAX = 100;
const PRINTER_MAX = 500;

/**
 * Area Setup: legacy frmAreaSetup (Area). The printer may be left empty, as legacy; names already used by
 * kitchens and areas are suggested. Delete shows only with delete permission, and the API refuses an area
 * that still has tables or booked chairs.
 */
@Component({
  selector: 'app-area-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './area-setup.component.html',
})
export class AreaSetupComponent implements OnInit {
  private readonly api = inject(GlobalSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly printerMax = PRINTER_MAX;

  readonly areas = signal<AreaSetup[]>([]);
  readonly printerNames = signal<string[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The area being edited; null while adding a new one. */
  readonly editing = signal<AreaSetup | null>(null);
  readonly tablesInArea = computed(() => this.editing()?.TableCount ?? 0);

  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    PrinterName: ['', Validators.maxLength(PRINTER_MAX)],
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
    this.api.getAreas().subscribe({
      next: (data) => {
        this.areas.set(data.Areas ?? []);
        this.printerNames.set(data.PrinterNames ?? []);
        this.canDelete.set(!!data.CanDelete);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the areas. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(area: AreaSetup): void {
    this.editing.set(area);
    this.form.reset({ Name: area.Name, PrinterName: area.PrinterName });
    this.clearStatus();
    this.nameInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(field: 'Name' | 'PrinterName'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  nameMessage(): string {
    const control = this.form.controls.Name;
    if (control.hasError('required')) return 'Enter the area name.';
    if (control.hasError('duplicate')) return 'An area with this name already exists.';
    return `Use ${NAME_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      setTimeout(() => (document.querySelector('app-area-setup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api.saveArea({ Id: this.editing()?.Id ?? null, Name: v.Name.trim(), PrinterName: v.PrinterName.trim() }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the area. Try again.", FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const area = this.editing();
    if (!area || this.tablesInArea() > 0 || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${area.Name}"?`, {
      title: 'Delete area',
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
    this.api.deleteArea(area.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't delete the area. Try again.", "You don't have permission to delete."));
      },
    });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    if (!this.areas) {
      return null;
    }
    return nameTaken(this.areas(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', PrinterName: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
