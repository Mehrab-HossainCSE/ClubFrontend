import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DashboardInfo, DashboardService } from '../../core/services/dashboard.service';
import { BackOfficeMenuService } from '../shared/back-office-menu.service';

/** Menus with a dashboard tile, as on the desktop dashboard (Topup, Day Close). */
const MEMBER_TOPUP_MENU = 39;
const DAY_CLOSE_MENU = 45;

@Component({
  selector: 'app-back-office-dashboard',
  imports: [DatePipe, RouterLink],
  templateUrl: './back-office-dashboard.component.html',
  styleUrl: './back-office-dashboard.component.scss',
})
export class BackOfficeDashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly authService = inject(AuthService);
  private readonly menuService = inject(BackOfficeMenuService);

  readonly user = this.authService.currentUser;
  readonly info = signal<DashboardInfo | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  /** Each tile shows only when the user has its menu, and opens that menu's page. */
  readonly topupRoute = computed(() => this.routeOf(MEMBER_TOPUP_MENU));
  readonly dayCloseRoute = computed(() => this.routeOf(DAY_CLOSE_MENU));

  ngOnInit(): void {
    this.menuService.load().subscribe();
    this.load();
  }

  private routeOf(menuId: number): string {
    const menu = this.menuService.menus().find((m) => m.MenuId === menuId);
    return menu ? this.menuService.routeFor(menu) : '';
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.dashboardService.getDashboard('BackOffice').subscribe({
      next: (info) => {
        this.info.set(info);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(
          error.status === 403
            ? 'Your account does not have access to Back Office.'
            : "Couldn't load the dashboard. Check your connection and try again."
        );
        this.isLoading.set(false);
      },
    });
  }
}
