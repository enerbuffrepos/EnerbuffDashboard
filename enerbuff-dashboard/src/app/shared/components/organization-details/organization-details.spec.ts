import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardStore } from '../../../core/dashboard-store';
import type { Organization } from '../../../core/models/dashboard.models';
import { OrganizationDetails } from './organization-details';

describe('Organization details dialog', () => {
  const originalShowModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    'showModal',
  );
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    // jsdom does not implement the native dialog top layer.
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    });
  });
  afterEach(() => {
    try {
      TestBed.inject(HttpTestingController).verify();
    } finally {
      vi.restoreAllMocks();
      if (originalShowModal)
        Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
      TestBed.resetTestingModule();
    }
  });
  it('opens the selected organization, saves meter status and clears the selection on close', async () => {
    const store = TestBed.inject(DashboardStore);
    const org: Organization = {
      id: 'org-1',
      name: 'Factory',
      initials: 'FA',
      consumer: '123456789012',
      city: 'Pune',
      industry: 'Industry',
      status: 'Approved',
      setup: 100,
      capacity: 50,
      commitment: 35,
      smartMeterConnected: false,
      joined: '',
      color: 'teal',
    };
    store.organizations.set([org]);
    const fixture = TestBed.createComponent(OrganizationDetails);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    store.selectedOrganization.set(org);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const dialog = root.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(root.textContent).toContain('Factory');
    const saving = vi.spyOn(store, 'updateSmartMeter');
    const meter = root.querySelector<HTMLSelectElement>('select')!;
    meter.value = 'connected';
    meter.dispatchEvent(new Event('change', { bubbles: true }));
    TestBed.inject(HttpTestingController)
      .expectOne('/dashboard/organizations/org-1/smart-meter')
      .flush({ smartMeterConnected: true });
    await saving.mock.results[0].value;
    await fixture.whenStable();
    expect(store.selectedOrganization()?.smartMeterConnected).toBe(true);
    root
      .querySelector<HTMLButtonElement>('button[aria-label="Close organization details"]')!
      .click();
    await fixture.whenStable();
    expect(store.selectedOrganization()).toBeNull();
    expect(root.querySelector('dialog')).toBeNull();
  });
});
