import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('Dashboard route navigation', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  it('loads feature pages and preserves route-specific titles, filters and fallback navigation', async () => {
    const harness = await RouterTestingHarness.create('/users?search=alex');
    expect(harness.routeNativeElement?.textContent).toContain('People behind the power');
    expect(
      harness.routeNativeElement?.querySelector<HTMLInputElement>(
        'input[aria-label="Search users"]',
      )?.value,
    ).toBe('alex');
    await harness.navigateByUrl('/organizations');
    expect(harness.routeNativeElement?.textContent).toContain('Organizations');
    expect(
      harness.routeNativeElement?.querySelector(
        'select[aria-label="Filter users by registration date"]',
      ),
    ).toBeNull();
    await harness.navigateByUrl('/support');
    expect(harness.routeNativeElement?.textContent).toContain('A little help goes a long way');
    await harness.navigateByUrl('/unknown-path');
    expect(harness.routeNativeElement?.textContent).toContain('Your network, at a glance');
  });
});
