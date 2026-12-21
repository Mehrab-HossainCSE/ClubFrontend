import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../shared/api-error';
import { ConfirmService } from '../../shared/confirm.service';
import { FrontOfficeApiService } from '../../shared/front-office-api.service';
import { ChairDto, MemberDto } from '../../shared/front-office.models';
import { SalesStore } from '../sales.store';
import { ChairView, TableVisualComponent } from '../table-visual/table-visual.component';

/** Legacy frmMemberSelection: free chairs of the table, a booked chair can be released, and the member by card. */
@Component({
  selector: 'app-sales-member',
  imports: [ReactiveFormsModule, DecimalPipe, TableVisualComponent],
  templateUrl: './sales-member.component.html',
  styleUrl: './sales-member.component.scss',
})
export class SalesMemberComponent implements OnInit {
  readonly store = inject(SalesStore);
  private readonly api = inject(FrontOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly chairs = signal<ChairDto[]>([]);
  readonly selectedChairIds = signal<number[]>(this.store.state().chairIds);
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly chairMessage = signal('');
  readonly chairError = signal('');
  readonly releasingChair = signal(false);

  readonly searchForm = this.fb.nonNullable.group({ card: ['', [Validators.required, Validators.maxLength(20)]] });
  readonly searchSubmitted = signal(false);
  readonly isSearching = signal(false);
  readonly searchError = signal('');
  readonly matches = signal<MemberDto[]>([]);
  readonly member = signal<MemberDto | null>(this.store.state().member);
  readonly photoUrl = signal<string | null>(null);
  readonly startError = signal('');

  readonly chairViews = computed<ChairView[]>(() => {
    const selected = new Set(this.selectedChairIds());
    return this.chairs().map((c) => ({
      id: c.ChairId,
      name: c.ChairName,
      state: c.IsBooked ? 'booked' : selected.has(c.ChairId) ? 'selected' : 'free',
    }));
  });

  readonly freeCount = computed(() => this.chairs().filter((c) => !c.IsBooked).length);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokePhoto());
  }

  ngOnInit(): void {
    this.loadChairs();
    const member = this.member();
    if (member) {
      this.loadPhoto(member);
    }
  }

  loadChairs(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getChairs(this.store.state().tableId ?? 0).subscribe({
      next: (chairs) => {
        this.isLoading.set(false);
        if (chairs.length === 0) {
          // Legacy returns to the table screen.
          this.store.notice.set('No Chair is available for this table');
          this.store.goTo('table');
          return;
        }
        this.chairs.set(chairs);
        const free = new Set(chairs.filter((c) => !c.IsBooked).map((c) => c.ChairId));
        this.selectedChairIds.update((ids) => ids.filter((id) => free.has(id)));
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the chairs. Check your connection and try again."));
        this.isLoading.set(false);
      },
    });
  }

  async onChair(chair: ChairView): Promise<void> {
    this.chairMessage.set('');
    this.chairError.set('');
    this.startError.set('');
    if (chair.state !== 'booked') {
      this.selectedChairIds.update((ids) => (ids.includes(chair.id) ? ids.filter((id) => id !== chair.id) : [...ids, chair.id]));
      return;
    }
    const release = await this.confirm.ask('This Chair is Booked. Do you want to complete last order and release Chair?', {
      title: `Chair ${chair.name}`,
    });
    if (!release) {
      return;
    }
    this.releasingChair.set(true);
    this.api.releaseChair(chair.id).subscribe({
      next: () => {
        this.releasingChair.set(false);
        this.chairMessage.set(`Chair ${chair.name} released.`);
        this.loadChairs();
      },
      error: (error) => {
        this.releasingChair.set(false);
        this.chairError.set(apiErrorMessage(error, "Couldn't release the chair. Try again."));
      },
    });
  }

  selectAllFree(): void {
    this.selectedChairIds.set(this.chairs().filter((c) => !c.IsBooked).map((c) => c.ChairId));
    this.startError.set('');
  }

  searchHasError(): boolean {
    const control = this.searchForm.controls.card;
    return control.invalid && (control.touched || this.searchSubmitted());
  }

  search(): void {
    this.searchSubmitted.set(true);
    this.searchError.set('');
    if (this.searchForm.invalid || this.isSearching()) {
      return;
    }
    this.isSearching.set(true);
    this.matches.set([]);
    this.api.findMembers(this.searchForm.getRawValue().card.trim()).subscribe({
      next: (members) => {
        this.isSearching.set(false);
        if (members.length === 0) {
          this.searchError.set('No member found for this card or membership number.');
        } else if (members.length === 1) {
          this.pick(members[0]);
        } else {
          this.matches.set(members);
        }
      },
      error: (error) => {
        this.isSearching.set(false);
        this.searchError.set(apiErrorMessage(error, "Couldn't search for the member. Try again."));
      },
    });
  }

  pick(member: MemberDto): void {
    this.matches.set([]);
    this.member.set(member);
    this.startError.set('');
    this.loadPhoto(member);
  }

  startOrder(): void {
    const chairIds = this.selectedChairIds();
    if (chairIds.length === 0) {
      this.startError.set('No Chair Selected');
      return;
    }
    const member = this.member();
    if (!member) {
      this.startError.set('No Member Card Enterd');
      return;
    }
    const names = this.chairs()
      .filter((c) => chairIds.includes(c.ChairId))
      .map((c) => c.ChairName);
    this.store.startOrder(chairIds, names, member);
  }

  back(): void {
    this.store.goTo('table');
  }

  private loadPhoto(member: MemberDto): void {
    this.revokePhoto();
    if (!member.HasPhoto) {
      return;
    }
    this.api.memberPhoto(member.PrvCusID).subscribe((url) => this.photoUrl.set(url));
  }

  private revokePhoto(): void {
    const url = this.photoUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.photoUrl.set(null);
  }
}
