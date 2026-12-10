import { Component, ElementRef, afterRenderEffect, inject, viewChild } from '@angular/core';
import { DashboardStore } from '../../../core/dashboard-store';
import { Icon } from '../../icon';

@Component({
  selector: 'eb-organization-details',
  imports: [Icon],
  templateUrl: './organization-details.html',
})
export class OrganizationDetails {
  readonly store = inject(DashboardStore);
  readonly orgDialog = viewChild<ElementRef<HTMLDialogElement>>('orgDialog');

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.orgDialog()?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
    });
  }
}
