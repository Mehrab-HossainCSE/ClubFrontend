import { Routes } from '@angular/router';
import { CustomerDisplayLayoutComponent } from '../layout/customer-display-layout/customer-display-layout.component';

// Every route here is already behind moduleGuard('CustomerDisplay') (see app.routes.ts).
export const CUSTOMER_DISPLAY_ROUTES: Routes = [
  {
    path: '',
    component: CustomerDisplayLayoutComponent,
    children: [
      {
        path: '',
        title: 'Customer Display',
        loadComponent: () => import('./display/customer-display.component').then((m) => m.CustomerDisplayComponent),
      },
    ],
  },
];
