import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/** Full-screen layout for the customer-facing display: no menu, only a discreet sign-out. */
@Component({
  selector: 'app-customer-display-layout',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    <button type="button" class="btn btn-sm cd-signout" (click)="logout()">Sign out</button>
  `,
  styles: `
    :host { display: block; min-height: 100vh; position: relative; }
    .cd-signout {
      position: fixed; right: 1rem; bottom: 1rem;
      color: var(--club-muted); background: rgba(255, 255, 255, 0.8);
      border: 1px solid var(--club-border);
    }
  `,
})
export class CustomerDisplayLayoutComponent {
  private readonly authService = inject(AuthService);

  logout(): void {
    this.authService.logout();
  }
}
