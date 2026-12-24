import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { UserSetupApiService } from '../shared/user-setup-api.service';
import { ConferenceLog, ConferenceLogResponse } from '../shared/user-setup.models';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';

/**
 * Conference Log Clear: legacy frmConferenceLogClear. Lists desktop sign-ins (Conference) by user. Remove clears one
 * user's sign-ins and open desktop order lines (TempSales); Remove All clears every one; the signed-in user is
 * cleared only with Remove All, as legacy. Rebuild Indexes runs sp_IndexRebild.
 */
@Component({
  selector: 'app-conference-log-clear',
  imports: [GridDirective, GridPagerComponent],
  templateUrl: './conference-log-clear.component.html',
})
export class ConferenceLogClearComponent implements OnInit {
  private readonly api = inject(UserSetupApiService);
  private readonly confirm = inject(ConfirmService);

  readonly data = signal<ConferenceLogResponse | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  /** User id being removed, or '*' while Remove All runs. */
  readonly removing = signal('');
  readonly isRebuilding = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly busy = computed(() => !!this.removing() || this.isRebuilding());
  readonly hasAnything = computed(() => {
    const d = this.data();
    return !!d && (d.TotalSessions > 0 || d.TotalOpenOrderLines > 0);
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getConferenceLogs().subscribe({
      next: (data) => {
        this.data.set(data);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the sign-ins. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  async remove(log: ConferenceLog): Promise<void> {
    if (this.busy() || log.IsCurrentUser) {
      return;
    }
    const lines = log.OpenOrderLines > 0 ? ` This also deletes ${this.count(log.OpenOrderLines, 'open order line')} of this user.` : '';
    const yes = await this.confirm.ask(`Are you sure you want to clear the sign-in of ${log.UserId}?${lines}`, {
      title: 'Clear sign-in',
      yesLabel: 'Clear',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.run(log.UserId, this.api.clearConferenceUser(log.UserId), "Couldn't clear the sign-in. Try again.");
  }

  async removeAll(): Promise<void> {
    const d = this.data();
    if (this.busy() || !d || !this.hasAnything()) {
      return;
    }
    const yes = await this.confirm.ask(
      `Are you sure you want to clear all ${this.count(d.TotalSessions, 'sign-in')} and ${this.count(d.TotalOpenOrderLines, 'open order line')}? ` +
        'Orders not yet saved on the desktop will be lost.',
      { title: 'Remove all', yesLabel: 'Remove all', noLabel: 'Keep', danger: true }
    );
    if (!yes) {
      return;
    }
    this.run('*', this.api.clearAllConference(), "Couldn't clear the sign-ins. Try again.");
  }

  async rebuildIndexes(): Promise<void> {
    if (this.busy()) {
      return;
    }
    const yes = await this.confirm.ask(
      'Are you sure you want to rebuild indexing? It can take several minutes and slow the system while it runs.',
      { title: 'Rebuild indexes', yesLabel: 'Rebuild', noLabel: 'Cancel' }
    );
    if (!yes) {
      return;
    }
    this.message.set('');
    this.error.set('');
    this.isRebuilding.set(true);
    this.api.rebuildIndexes().subscribe({
      next: (result) => {
        this.isRebuilding.set(false);
        this.message.set(result.Messages?.[0] ?? 'Operation Successful');
      },
      error: (error) => {
        this.isRebuilding.set(false);
        this.error.set(apiErrorMessage(error, "The index rebuild didn't finish. Try again later.", FORBIDDEN));
      },
    });
  }

  count(n: number, noun: string): string {
    return `${n} ${noun}${n === 1 ? '' : 's'}`;
  }

  private run(key: string, call: ReturnType<UserSetupApiService['clearAllConference']>, fallback: string): void {
    this.message.set('');
    this.error.set('');
    this.removing.set(key);
    call.subscribe({
      next: (result) => {
        this.removing.set('');
        this.message.set(result.Messages?.[0] ?? 'Data cleared.');
        this.load();
      },
      error: (error) => {
        this.removing.set('');
        this.error.set(apiErrorMessage(error, fallback, FORBIDDEN));
        // The list may have changed meanwhile (e.g. already cleared elsewhere).
        this.load();
      },
    });
  }
}
