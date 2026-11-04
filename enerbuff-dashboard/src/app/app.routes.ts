import { Routes } from '@angular/router';
import { Overview } from './pages/overview';
import { WorkspacePage } from './pages/workspace-page';
import { DrEvents } from './pages/dr-events';
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', component: Overview, title: 'Overview | Enerbuff' },
  { path: 'dr-events', component: DrEvents, title: 'DR Events | Enerbuff' },
  ...['organizations', 'users', 'approvals', 'activity', 'support'].map((view) => ({
    path: view,
    component: WorkspacePage,
    data: { view },
    title: view.charAt(0).toUpperCase() + view.slice(1) + ' | Enerbuff',
  })),
  { path: '**', redirectTo: 'overview' },
];
