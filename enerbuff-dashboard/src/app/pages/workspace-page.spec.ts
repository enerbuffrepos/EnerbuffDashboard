import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Approval, DashboardStore } from '../core/dashboard-store';
import { WorkspacePage } from './workspace-page';

describe('Approval dialog', () => {
  const request: Approval = {
    id: 'request-1',
    organizationId: 'org-1',
    name: 'K Kalyani1',
    type: 'Organization',
    requested: '04 Nov 2026, 04:03 pm',
    status: 'Pending',
    role: 'admin',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: { view: 'approvals' } },
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('posts the decision when the review button is clicked', async () => {
    const fixture = TestBed.createComponent(WorkspacePage);
    const store = TestBed.inject(DashboardStore);
    store.approvals.set([request]);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    fixture.componentInstance.openReview(request, dialog);
    await fixture.whenStable();
    const note = dialog.querySelector('textarea')!;
    note.value = 'Your org has approved your request';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.reason()).toBe(note.value);
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    expect(dialog.querySelector('form')!.checkValidity()).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.form).toBe(
      dialog.querySelector('form'),
    );
    const confirm = vi.spyOn(fixture.componentInstance, 'confirmReview');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalled();
    const http = TestBed.inject(HttpTestingController);
    const post = http.expectOne('/dashboard/approvals/request-1/review');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ decision: 'Approved', reason: note.value, role: 'admin' });
    post.flush({});
    await confirm.mock.results[0].value;
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
  });
});
