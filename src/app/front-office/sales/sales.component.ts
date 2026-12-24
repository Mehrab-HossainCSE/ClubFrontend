import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../shared/api-error';
import { CounterSettingsService } from '../shared/counter-settings.service';
import { FrontOfficeSessionService } from '../shared/front-office-session.service';
import { SalesAreaComponent } from './area/sales-area.component';
import { SalesDoneComponent } from './done/sales-done.component';
import { SalesMemberComponent } from './member/sales-member.component';
import { SalesMenuComponent } from './menu/sales-menu.component';
import { SalesTablesComponent } from './tables/sales-tables.component';
import { SalesStore } from './sales.store';
import { FoThumbComponent } from './thumb/fo-thumb.component';

/**
 * Front Office sales (legacy frmAreaSelection → frmTableSelection → frmMemberSelection → SalesNewMenuUI).
 * One page; the step and the cart live in SalesStore, kept on this device.
 */
@Component({
  selector: 'app-sales',
  imports: [DecimalPipe, FoThumbComponent, SalesAreaComponent, SalesTablesComponent, SalesMemberComponent, SalesMenuComponent, SalesDoneComponent],
  providers: [SalesStore],
  templateUrl: './sales.component.html',
  styleUrl: './sales.component.scss',
})
export class SalesComponent implements OnInit {
  readonly store = inject(SalesStore);
  private readonly session = inject(FrontOfficeSessionService);

  readonly areaSelection = this.session.areaSelection;
  readonly counterId = inject(CounterSettingsService).counterId;
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');

  readonly steps = [
    { key: 'area', label: 'Area' },
    { key: 'table', label: 'Table' },
    { key: 'member', label: 'Chairs & member' },
    { key: 'menu', label: 'Order' },
  ] as const;

  readonly stepIndex = computed(() => {
    const step = this.store.state().step;
    return step === 'done' ? this.steps.length : this.steps.findIndex((s) => s.key === step);
  });

  readonly subtitle = computed(() => {
    const s = this.store.state();
    switch (s.step) {
      case 'area':
        return '';
      case 'table':
        return `${s.areaName} · ${s.serviceName}. Choose a table.`;
      case 'member':
        return `${s.areaName} · ${s.tableName}. Choose the chairs and the member.`;
      case 'menu':
        // The order step's own member bar shows the area, table and member: no second line here.
        return '';
      default:
        return 'The order was sent to the kitchen.';
    }
  });

  ngOnInit(): void {
    // The "order sent" screen is shown once; coming back starts a new order at the area screen, as the desktop does.
    if (this.store.state().step === 'done') {
      this.store.reset();
    }
    if (!this.areaSelection()) {
      this.load();
    }
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.session.load().subscribe({
      next: () => this.isLoading.set(false),
      error: (error) => {
        this.errorMessage.set(apiErrorMessage(error, "Couldn't load the areas. Check your connection and try again."));
        this.isLoading.set(false);
      },
    });
  }
}
