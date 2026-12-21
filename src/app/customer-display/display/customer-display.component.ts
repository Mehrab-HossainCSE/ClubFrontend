import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { AppConfig } from '../../core/services/app-config';
import { DashboardService } from '../../core/services/dashboard.service';

/** Customer-facing welcome screen with the club name and a live clock. */
@Component({
  selector: 'app-customer-display',
  imports: [DatePipe],
  templateUrl: './customer-display.component.html',
  styleUrl: './customer-display.component.scss',
})
export class CustomerDisplayComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);

  readonly clubName = AppConfig.clubName;
  readonly now = signal(new Date());

  ngOnInit(): void {
    // Confirms with the API that this session may use the display; a 401 signs the user out.
    this.dashboardService.getDashboard('CustomerDisplay').subscribe({ error: () => {} });

    const timer = setInterval(() => this.now.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
}
