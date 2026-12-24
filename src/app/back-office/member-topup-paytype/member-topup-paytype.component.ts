import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { MemberTopup, SetupOption } from '../shared/back-office.models';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

@Component({
  selector: 'app-member-topup-paytype',
  imports: [ReactiveFormsModule, DatePipe, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './member-topup-paytype.component.html',
})
export class MemberTopupPayTypeComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);
  readonly topups = signal<MemberTopup[]>([]);
  readonly paymentTypes = signal<SetupOption[]>([]);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly selected = signal<MemberTopup | null>(null);

  readonly filters = this.fb.nonNullable.group({
    card: [''],
    from: [new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)],
    to: [new Date().toISOString().slice(0, 10)],
  });
  readonly form = this.fb.nonNullable.group({
    PayType: ['', Validators.required],
    BankCardName: [''],
    ChequeCardNo: [''],
  });

  ngOnInit(): void {
    this.api.getMemberPaymentTypes().subscribe({ next: (types) => this.paymentTypes.set(types ?? []) });
  }

  load(): void {
    const value = this.filters.getRawValue();
    this.isLoading.set(true);
    this.error.set('');
    this.api.getMemberTopups('', value.card, value.from, value.to).subscribe({
      next: (rows) => { this.topups.set(rows ?? []); this.isLoading.set(false); },
      error: (error) => { this.error.set(apiErrorMessage(error, "Couldn't load topups.", 'Your account does not have access to this page.')); this.isLoading.set(false); },
    });
  }

  edit(row: MemberTopup): void {
    this.selected.set(row);
    this.form.reset({ PayType: row.PayType, BankCardName: row.BankCardName, ChequeCardNo: row.ChequeCardNo });
  }

  save(): void {
    const row = this.selected();
    if (!row || this.form.invalid) return;
    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');
    this.api.updateMemberTopupPayType({ TopupId: row.TopupId, ...this.form.getRawValue() }).subscribe({
      next: (result) => { this.isSaving.set(false); this.selected.set(null); this.message.set(result.Messages?.[0] ?? 'Updated successfully.'); this.load(); },
      error: (error) => { this.isSaving.set(false); this.error.set(apiErrorMessage(error, "Couldn't update topup.", 'Your account does not have access to this page.')); },
    });
  }
}
