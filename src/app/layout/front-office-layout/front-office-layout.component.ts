import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfig } from '../../core/services/app-config';
import { ConfirmHostComponent } from '../../front-office/shared/confirm.service';
import { FrontOfficeSessionService } from '../../front-office/shared/front-office-session.service';

@Component({
  selector: 'app-front-office-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ConfirmHostComponent],
  templateUrl: './front-office-layout.component.html',
  styleUrl: './front-office-layout.component.scss',
})
export class FrontOfficeLayoutComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly session = inject(FrontOfficeSessionService);

  readonly clubName = AppConfig.clubName;
  readonly user = this.authService.currentUser;

  // Add Front Office screens here as they are migrated. Reprint only for waiters with reprint permission.
  readonly menu = computed(() => [
    { label: 'Dashboard', path: '/front-office/dashboard' },
    { label: 'Sales', path: '/front-office/sales' },
    { label: 'Sales Void', path: '/front-office/void' },
    ...(this.session.areaSelection()?.CanReprint ? [{ label: 'Reprint', path: '/front-office/reprint' }] : []),
  ]);

  ngOnInit(): void {
    // Fresh for every sign-in. If it fails the menu still works; only Reprint stays hidden.
    this.session.clear();
    this.session.load().subscribe({ error: () => undefined });
  }

  logout(): void {
    this.session.clear();
    this.authService.logout();
  }
}
