import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { Bank } from '../shared/back-office.models';
import { nameTaken, optionalPercent, percentMessage, percentValue, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** BANKLIST column sizes. */
const NAME_MAX = 50;
const CODE_MAX = 50;

type Field = 'Name' | 'CommissionCode' | 'BankCommission';

/**
 * Bank Management: legacy BankManagement (BANKLIST). No delete, as legacy.
 * A new bank keeps every field (legacy's insert kept the name only). The API checks every rule again.
 */
@Component({
  selector: 'app-bank-management',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './bank-management.component.html',
})
export class BankManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly codeMax = CODE_MAX;
  readonly banks = signal<Bank[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The bank being edited; null while adding a new one. */
  readonly editing = signal<Bank | null>(null);
  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    CommissionCode: ['', Validators.maxLength(CODE_MAX)],
    BankCommission: ['', optionalPercent],
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getBanks().subscribe({
      next: (banks) => {
        this.banks.set(banks ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the banks. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(bank: Bank): void {
    this.editing.set(bank);
    this.form.reset({
      Name: bank.Name,
      CommissionCode: bank.CommissionCode,
      BankCommission: String(bank.BankCommission ?? 0),
    });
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

  message$(field: Field): string {
    const control = this.form.controls[field];
    switch (field) {
      case 'Name':
        if (control.hasError('required')) return 'Enter the bank name.';
        if (control.hasError('duplicate')) return 'A bank with this name already exists.';
        return `Use ${NAME_MAX} characters or fewer.`;
      case 'BankCommission':
        return percentMessage(control);
      default:
        return `Use ${CODE_MAX} characters or fewer.`;
    }
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      setTimeout(() => (document.querySelector('app-bank-management form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveBank({
        Id: this.editing()?.Id ?? null,
        Name: v.Name.trim(),
        CommissionCode: v.CommissionCode.trim(),
        BankCommission: percentValue(v.BankCommission),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.resetToNew();
          this.message.set(result.Messages?.[0] ?? 'Inserted Successfully...');
          this.load();
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the bank. Try again.", FORBIDDEN));
        },
      });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    return this.banks && nameTaken(this.banks(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', CommissionCode: '', BankCommission: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
