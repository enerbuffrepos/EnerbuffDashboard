import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { StaffAuth } from './staff-auth';
import { DashboardStore } from '../core/dashboard-store';

describe('Dashboard email OTP and password reset', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => {
    try {
      TestBed.inject(HttpTestingController).verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });
  function setup() {
    const fixture = TestBed.createComponent(StaffAuth);
    fixture.detectChanges();
    return {
      fixture,
      auth: fixture.componentInstance,
      http: TestBed.inject(HttpTestingController),
      store: TestBed.inject(DashboardStore),
    };
  }
  async function verify(
    auth: StaffAuth,
    http: HttpTestingController,
    purpose: 'register' | 'reset',
  ) {
    const requesting = auth.sendOtp();
    const request = http.expectOne('/dashboard/auth/email-otp/request');
    expect(request.request.body).toEqual({ email: 'staff@enerbuff.com', purpose });
    expect(request.request.withCredentials).toBe(true);
    request.flush({
      challengeId: 'challenge',
      expiresInSeconds: 300,
      retryAfterSeconds: 60,
      message: 'Check your email.',
    });
    await requesting;
    auth.otp.set('123456');
    const verifying = auth.verifyOtp();
    const verification = http.expectOne('/dashboard/auth/email-otp/verify');
    expect(verification.request.body).toEqual({
      email: 'staff@enerbuff.com',
      purpose,
      challengeId: 'challenge',
      otp: '123456',
    });
    verification.flush({ verificationToken: 'a'.repeat(64), expiresInSeconds: 300 });
    await verifying;
  }
  it('defaults to enerbuff.com, requires email OTP and submits a verification proof with registration', async () => {
    const { fixture, auth, http } = setup();
    auth.switchMode(true);
    auth.setEmailName('staff');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).not.toContain('User ID');
    expect(root.querySelector('input[placeholder="Choose your staff user ID"]')).toBeNull();
    expect(auth.normalizedEmail()).toBe('staff@enerbuff.com');
    expect(root.textContent).not.toContain('User ID');
    expect(root.querySelector('input[placeholder="Choose your staff user ID"]')).toBeNull();
    expect(
      root.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')!.disabled,
    ).toBe(true);
    await verify(auth, http, 'register');
    fixture.detectChanges();
    expect(
      root.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')!.disabled,
    ).toBe(false);
    auth.password.set('Staff123');
    auth.confirmation.set('Staff123');
    const submitting = auth.submit();
    const registering = http.expectOne('/dashboard/auth/register');
    expect(registering.request.body).toEqual({
      email: 'staff@enerbuff.com',
      password: 'Staff123',
      verificationToken: 'a'.repeat(64),
    });
    registering.flush({ staff: {} }, { status: 201, statusText: 'Created' });
    await submitting;
    expect(auth.mode()).toBe('login');
    expect(auth.password()).toBe('');
    expect(auth.verificationToken()).toBe('');
  });
  it('clears verification when the email changes and ignores in-flight responses for the previous address', async () => {
    const { auth, http } = setup();
    auth.switchMode(true);
    auth.setEmailName('staff');
    const requesting = auth.sendOtp();
    const request = http.expectOne('/dashboard/auth/email-otp/request');
    auth.setEmailName('other');
    request.flush({
      challengeId: 'old',
      expiresInSeconds: 300,
      retryAfterSeconds: 60,
      message: 'Check email.',
    });
    await requesting;
    expect(auth.challengeId()).toBe('');
    expect(auth.emailVerified()).toBe(false);
    auth.setEmailName('staff');
    await verify(auth, http, 'register');
    auth.setEmailName('different');
    expect(auth.verificationToken()).toBe('');
    expect(auth.emailVerified()).toBe(false);
  });
  it('uses reset-specific OTP verification and returns to email login after password reset', async () => {
    const { auth, http } = setup();
    auth.changeMode('reset');
    auth.setEmail('staff@enerbuff.com');
    await verify(auth, http, 'reset');
    auth.password.set('NewPass123');
    auth.confirmation.set('NewPass123');
    const resetting = auth.submit();
    const request = http.expectOne('/dashboard/auth/password/reset');
    expect(request.request.body).toEqual({
      email: 'staff@enerbuff.com',
      password: 'NewPass123',
      verificationToken: 'a'.repeat(64),
    });
    request.flush({ ok: true });
    await resetting;
    expect(auth.mode()).toBe('login');
    expect(auth.success()).toContain('Previous sessions');
    auth.password.set('NewPass123');
    const login = auth.submit();
    const signIn = http.expectOne('/dashboard/auth/login');
    expect(signIn.request.body).toEqual({ email: 'staff@enerbuff.com', password: 'NewPass123' });
    signIn.flush(
      { error: 'Invalid email or password.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await login;
  });
  it('preserves server verification errors and blocks expired proof, invalid domains and mismatched passwords', async () => {
    const { auth, http, store } = setup();
    auth.changeMode('reset');
    auth.setEmail('staff@enerbuff.com');
    const requesting = auth.sendOtp();
    http.expectOne('/dashboard/auth/email-otp/request').flush({
      challengeId: 'challenge',
      expiresInSeconds: 300,
      retryAfterSeconds: 60,
      message: 'Check email.',
    });
    await requesting;
    auth.otp.set('654321');
    const verifying = auth.verifyOtp();
    http
      .expectOne('/dashboard/auth/email-otp/verify')
      .flush({ error: 'Incorrect email OTP.' }, { status: 400, statusText: 'Bad request' });
    await verifying;
    expect(store.authError()).toBe('Incorrect email OTP.');
    expect(auth.emailVerified()).toBe(false);
    auth.password.set('Staff123');
    auth.confirmation.set('Other123');
    await auth.submit();
    expect(auth.localError()).toBe('Passwords do not match.');
    auth.confirmation.set('Staff123');
    auth.verificationToken.set('a'.repeat(64));
    auth.verifiedEmail.set(auth.normalizedEmail());
    auth.verifiedUntil.set(Date.now() - 1);
    await auth.submit();
    expect(auth.localError()).toContain('new OTP');
    auth.setEmail('staff@enerbuff.com.evil');
    await auth.sendOtp();
    expect(auth.localError()).toContain('@enerbuff.com');
    http.expectNone('/dashboard/auth/password/reset');
  });
  it('enforces the resend countdown in the UI', async () => {
    const { auth, http } = setup();
    auth.changeMode('reset');
    auth.setEmail('staff@enerbuff.com');
    const requesting = auth.sendOtp();
    http.expectOne('/dashboard/auth/email-otp/request').flush({
      challengeId: 'challenge',
      expiresInSeconds: 300,
      retryAfterSeconds: 60,
      message: 'Check email.',
    });
    await requesting;
    expect(auth.cooldown()).toBe(60);
    await auth.sendOtp();
    http.expectNone('/dashboard/auth/email-otp/request');
  });
});
