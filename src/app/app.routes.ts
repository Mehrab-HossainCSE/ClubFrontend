import { Routes } from '@angular/router';
import { loginGuard, moduleGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    title: 'Sign in | Club Management System',
    canActivate: [loginGuard],
    loadComponent: () => import('./auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'front-office',
    canActivate: [moduleGuard('FrontOffice')],
    canActivateChild: [moduleGuard('FrontOffice')],
    loadChildren: () => import('./front-office/front-office.routes').then((m) => m.FRONT_OFFICE_ROUTES),
  },
  {
    path: 'back-office',
    canActivate: [moduleGuard('BackOffice')],
    canActivateChild: [moduleGuard('BackOffice')],
    loadChildren: () => import('./back-office/back-office.routes').then((m) => m.BACK_OFFICE_ROUTES),
  },
  {
    path: 'customer-display',
    canActivate: [moduleGuard('CustomerDisplay')],
    canActivateChild: [moduleGuard('CustomerDisplay')],
    loadChildren: () => import('./customer-display/customer-display.routes').then((m) => m.CUSTOMER_DISPLAY_ROUTES),
  },
  { path: '**', redirectTo: 'login' },
];
