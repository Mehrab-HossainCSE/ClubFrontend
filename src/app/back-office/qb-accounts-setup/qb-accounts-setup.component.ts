import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { GlobalSetupApiService } from '../shared/global-setup-api.service';
import { AccountGroup, AccountsSystem } from '../shared/global-setup.models';

const FORBIDDEN = 'Your account does not have access to this page.';

interface SystemTab {
  id: AccountsSystem;
  label: string;
}

/**
 * QB Accounts Setup: legacy frmSorolOrQuickBook asks QuickBooks or SOROL, then opens frmQBAccountsSetup
 * (QBAccounts) or frmSorolAccountIntegrationSetup (SorolAccounts). Here the two are tabs. Every account
 * is a code and a title, all optional, as legacy; the API decides the fields and checks the lengths again.
 */
@Component({
  selector: 'app-qb-accounts-setup',
  imports: [ReactiveFormsModule],
  templateUrl: './qb-accounts-setup.component.html',
})
export class QbAccountsSetupComponent implements OnInit {
  private readonly api = inject(GlobalSetupApiService);
  private readonly confirm = inject(ConfirmService);

  readonly tabs: SystemTab[] = [
    { id: 0, label: 'QuickBooks' },
    { id: 1, label: 'SOROL' },
  ];
  readonly system = signal<AccountsSystem>(0);
  readonly groups = signal<AccountGroup[]>([]);
  readonly codeMax = signal(100);
  readonly titleMax = signal(500);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  form = new FormGroup<Record<string, FormControl<string>>>({});
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const system = this.system();
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getAccounts(system).subscribe({
      next: (data) => {
        if (system !== this.system()) {
          return;
        }
        this.codeMax.set(data.CodeMax || 100);
        this.titleMax.set(data.TitleMax || 500);
        const controls: Record<string, FormControl<string>> = {};
        for (const account of (data.Groups ?? []).flatMap((g) => g.Accounts)) {
          controls[account.Key + 'Code'] = new FormControl(account.Code ?? '', { nonNullable: true, validators: Validators.maxLength(this.codeMax()) });
          controls[account.Key + 'Title'] = new FormControl(account.Title ?? '', { nonNullable: true, validators: Validators.maxLength(this.titleMax()) });
        }
        this.form = new FormGroup(controls);
        this.groups.set(data.Groups ?? []);
        this.submitted.set(false);
        this.isLoading.set(false);
      },
      error: (error) => {
        if (system !== this.system()) {
          return;
        }
        this.loadError.set(apiErrorMessage(error, "Couldn't load the account codes. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  /** Switches between QuickBooks and SOROL, asking first when there are unsaved changes. */
  async select(tab: SystemTab): Promise<void> {
    if (tab.id === this.system() || this.isSaving()) {
      return;
    }
    if (this.form.dirty) {
      const discard = await this.confirm.ask(`Leave without saving? Your changes to the ${this.label()} accounts will be lost.`, {
        title: 'Unsaved changes',
        yesLabel: 'Leave',
        noLabel: 'Stay',
        danger: true,
      });
      if (!discard) {
        return;
      }
    }
    this.system.set(tab.id);
    this.message.set('');
    this.error.set('');
    this.load();
  }

  label(): string {
    return this.tabs.find((t) => t.id === this.system())?.label ?? '';
  }

  hasError(name: string): boolean {
    const control = this.form.controls[name];
    return !!control && control.invalid && (control.touched || this.submitted());
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      setTimeout(() => (document.querySelector('app-qb-accounts-setup form .is-invalid') as HTMLElement | null)?.focus());
      return;
    }
    const v = this.form.getRawValue();
    const system = this.system();
    this.isSaving.set(true);
    this.api
      .saveAccounts({
        System: system,
        Accounts: this.groups()
          .flatMap((g) => g.Accounts)
          .map((a) => ({ Key: a.Key, Code: (v[a.Key + 'Code'] ?? '').trim(), Title: (v[a.Key + 'Title'] ?? '').trim() })),
      })
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.form.markAsPristine();
          this.submitted.set(false);
          this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        },
        error: (error) => {
          this.isSaving.set(false);
          this.error.set(apiErrorMessage(error, "Couldn't save the account codes. Try again.", FORBIDDEN));
        },
      });
  }
}
