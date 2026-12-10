import { Routes } from '@angular/router';
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  {
    path: 'overview',
    loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview),
    title: 'Overview | Enerbuff',
  },
  {
    path: 'dr-dashboard',
    loadComponent: () => import('./pages/dr-dashboard/dr-dashboard').then((m) => m.DrDashboard),
    title: 'DR Dashboard | Enerbuff',
  },
  {
    path: 'dr-events',
    loadComponent: () => import('./pages/dr-events/dr-events').then((m) => m.DrEvents),
    title: 'DR Events | Enerbuff',
  },
  ...['organizations', 'users', 'approvals', 'activity', 'support'].map((view) => ({
    path: view,
    loadComponent: () => import('./pages/workspace/workspace-page').then((m) => m.WorkspacePage),
    data: { view },
    title: view.charAt(0).toUpperCase() + view.slice(1) + ' | Enerbuff',
  })),
  { path: '**', redirectTo: 'overview' },
];
