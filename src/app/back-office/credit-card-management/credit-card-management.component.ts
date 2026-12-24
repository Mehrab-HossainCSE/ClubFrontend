import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { CreditCard } from '../shared/back-office.models';
import { nameTaken, optionalPercent, percentMessage, percentValue, requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** CreditCardList column sizes. */
const NAME_MAX = 150;
const CODE_MAX = 10;

type Field = 'Name' | 'BankCommission' | 'AccBankCode' | 'CommissionCode';

/**
 * Credit Card Management: legacy CreditCardManagement (CreditCardList). No delete, as legacy.
 * Adding a card works here (legacy's insert never ran). The API checks every rule again.
 */
@Component({
  selector: 'app-credit-card-management',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './credit-card-management.component.html',
})
export class CreditCardManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly nameMax = NAME_MAX;
  readonly codeMax = CODE_MAX;
  readonly cards = signal<CreditCard[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The card being edited; null while adding a new one. */
  readonly editing = signal<CreditCard | null>(null);
  readonly form = this.fb.nonNullable.group({
    Name: ['', [requiredText, Validators.maxLength(NAME_MAX), (c: AbstractControl) => this.uniqueName(c)]],
    BankCommission: ['', optionalPercent],
    AccBankCode: ['', Validators.maxLength(CODE_MAX)],
    CommissionCode: ['', Validators.maxLength(CODE_MAX)],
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
    this.api.getCreditCards().subscribe({
      next: (cards) => {
        this.cards.set(cards ?? []);
        this.form.controls.Name.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the cards. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(card: CreditCard): void {
    this.editing.set(card);
    this.form.reset({
      Name: card.Name,
      BankCommission: String(card.BankCommission ?? 0),
      AccBankCode: card.AccBankCode,
      CommissionCode: card.CommissionCode,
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
        if (control.hasError('required')) return 'Enter the card name.';
        if (control.hasError('duplicate')) return 'A card with this name already exists.';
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
      setTimeout(() => (document.querySelector('app-credit-card-management form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.isSaving.set(true);
    this.api
      .saveCreditCard({
        Id: this.editing()?.Id ?? null,
        Name: v.Name.trim(),
        BankCommission: percentValue(v.BankCommission),
        AccBankCode: v.AccBankCode.trim(),
        CommissionCode: v.CommissionCode.trim(),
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
          this.error.set(apiErrorMessage(error, "Couldn't save the card. Try again.", FORBIDDEN));
        },
      });
  }

  private uniqueName(control: AbstractControl): ValidationErrors | null {
    return this.cards && nameTaken(this.cards(), control.value, this.editing?.()?.Id) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Name: '', BankCommission: '', AccBankCode: '', CommissionCode: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
