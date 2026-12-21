import { Routes } from '@angular/router';
import { FrontOfficeLayoutComponent } from '../layout/front-office-layout/front-office-layout.component';

// Every route here is already behind moduleGuard('FrontOffice') (see app.routes.ts).
export const FRONT_OFFICE_ROUTES: Routes = [
  {
    path: '',
    component: FrontOfficeLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard | Front Office',
        loadComponent: () => import('./dashboard/front-office-dashboard.component').then((m) => m.FrontOfficeDashboardComponent),
      },
      {
        path: 'sales',
        title: 'Sales | Front Office',
        loadComponent: () => import('./sales/sales.component').then((m) => m.SalesComponent),
      },
      {
        path: 'void',
        title: 'Sales Void | Front Office',
        loadComponent: () => import('./void/void.component').then((m) => m.VoidComponent),
      },
      {
        path: 'reprint',
        title: 'Reprint | Front Office',
        loadComponent: () => import('./reprint/reprint.component').then((m) => m.ReprintComponent),
      },
    ],
  },
];
