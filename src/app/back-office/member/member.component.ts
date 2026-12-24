import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { Member, SetupOption } from '../shared/back-office.models';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

@Component({
  selector: 'app-member',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './member.component.html',
})
export class MemberComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);

  readonly members = signal<Member[]>([]);
  readonly categories = signal<SetupOption[]>([]);
  readonly editing = signal<Member | null>(null);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly search = signal('');
  readonly message = signal('');
  readonly error = signal('');

  readonly form = this.fb.nonNullable.group({
    CusName: ['', [Validators.required, Validators.maxLength(100)]],
    CusCategory: ['', Validators.required],
    Phone: ['', Validators.maxLength(33)],
    Email: ['', [Validators.email, Validators.maxLength(50)]],
    ClubName: ['', Validators.maxLength(100)],
    CardNo: ['', Validators.maxLength(50)],
    MembershipNo: ['', Validators.maxLength(50)],
    Active: ['YES'],
    IsMasterMember: [false],
    CreditLimit: [0],
    Pin: [''],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.isLoading.set(true);
    this.error.set('');
    this.api.getMembers().subscribe({
      next: (data) => {
        this.members.set(data.Members ?? []);
        this.categories.set(data.Categories ?? []);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, "Couldn't load members. Try again.", 'Your account does not have access to this page.'));
        this.isLoading.set(false);
      },
    });
  }

  readonly visibleMembers = computed<Member[]>(() => {
    const term = this.search().trim().toLowerCase();
    return term ? this.members().filter((m) =>
      [m.CusName, m.Phone, m.CardNo, m.MembershipNo, m.CusCategory].some((value) => value?.toLowerCase().includes(term))
    ) : this.members();
  });

  edit(member: Member): void {
    this.editing.set(member);
    this.form.reset({
      CusName: member.CusName,
      CusCategory: member.CusCategory,
      Phone: member.Phone,
      Email: member.Email,
      ClubName: member.ClubName,
      CardNo: member.CardNo,
      MembershipNo: member.MembershipNo,
      Active: member.Active,
      IsMasterMember: member.IsMasterMember,
      CreditLimit: member.CreditLimit,
      Pin: '',
    });
  }

  cancel(): void {
    this.editing.set(null);
    this.form.reset({ CusName: '', CusCategory: '', Phone: '', Email: '', ClubName: '', CardNo: '',
      MembershipNo: '', Active: 'YES', IsMasterMember: false, CreditLimit: 0, Pin: '' });
  }

  save(): void {
    this.message.set('');
    this.error.set('');
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    this.isSaving.set(true);
    this.api.saveMember({
      PrvCusId: this.editing()?.PrvCusId ?? null,
      ...value,
      Pin: value.Pin ?? '',
    }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.message.set(result.Messages?.[0] ?? 'Saved successfully.');
        this.cancel();
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the member. Try again.", 'Your account does not have access to this page.'));
      },
    });
  }
}
