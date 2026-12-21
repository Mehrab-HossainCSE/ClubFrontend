import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { DashboardInfo, DashboardService } from '../../core/services/dashboard.service';
import { PrintMonitorComponent } from './print-monitor/print-monitor.component';

@Component({
  selector: 'app-front-office-dashboard',
  imports: [DatePipe, PrintMonitorComponent, RouterLink],
  templateUrl: './front-office-dashboard.component.html',
})
export class FrontOfficeDashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly authService = inject(AuthService);

  readonly user = this.authService.currentUser;
  readonly info = signal<DashboardInfo | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.dashboardService.getDashboard('FrontOffice').subscribe({
      next: (info) => {
        this.info.set(info);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(
          error.status === 403
            ? 'Your account does not have access to Front Office.'
            : "Couldn't load the dashboard. Check your connection and try again."
        );
        this.isLoading.set(false);
      },
    });
  }
}
