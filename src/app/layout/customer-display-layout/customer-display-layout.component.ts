import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Full-screen layout for the customer-facing display: no menu. Its controls (refresh, full screen, sign out) are on the page. */
@Component({
  selector: 'app-customer-display-layout',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  styles: `
    :host { display: block; min-height: 100vh; }
  `,
})
export class CustomerDisplayLayoutComponent {}
