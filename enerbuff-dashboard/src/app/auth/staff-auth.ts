import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DashboardStore } from '../core/dashboard-store';
import { Icon } from '../shared/icon';

@Component({
  selector: 'eb-staff-auth',
  imports: [Icon],
  templateUrl: './staff-auth.html',
  styleUrl: './staff-auth.scss',
})
export class StaffAuth {
  readonly store = inject(DashboardStore);
  readonly mode = signal<'login' | 'register' | 'reset'>('login');
  readonly registering = computed(() => this.mode() === 'register');
  readonly resetting = computed(() => this.mode() === 'reset');
  readonly email = signal('');
  readonly emailName = computed(() => this.email().split('@')[0]);
  readonly normalizedEmail = computed(() => this.email().trim().toLowerCase());
  readonly purpose = computed(() =>
    this.registering() ? ('register' as const) : ('reset' as const),
  );
  readonly password = signal('');
  readonly confirmation = signal('');
  readonly otp = signal('');
  readonly challengeId = signal('');
  readonly verificationToken = signal('');
  readonly verifiedEmail = signal('');
  readonly verifiedUntil = signal(0);
  readonly now = signal(Date.now());
  readonly retryUntil = signal(0);
  readonly cooldown = computed(() =>
    Math.max(0, Math.ceil((this.retryUntil() - this.now()) / 1000)),
  );
  readonly emailVerified = computed(
    () =>
      !!this.verificationToken() &&
      this.verifiedEmail() === this.normalizedEmail() &&
      this.verifiedUntil() > this.now(),
  );
  readonly showPassword = signal(false);
  readonly localError = signal('');
  readonly success = signal('');
  private flowVersion = 0;

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.flowVersion++;
    });
  }
  switchMode(register: boolean) {
    this.changeMode(register ? 'register' : 'login');
  }
  changeMode(mode: 'login' | 'register' | 'reset') {
    this.mode.set(mode);
    this.clearVerification();
    this.localError.set('');
    this.success.set('');
    this.store.authError.set('');
    this.password.set('');
    this.confirmation.set('');
    this.showPassword.set(false);
  }
  private clearVerification() {
    this.flowVersion++;
    this.challengeId.set('');
    this.verificationToken.set('');
    this.verifiedEmail.set('');
    this.verifiedUntil.set(0);
    this.retryUntil.set(0);
    this.otp.set('');
  }
  setEmail(value: string) {
    if (value.trim().toLowerCase() !== this.normalizedEmail()) {
      this.clearVerification();
      this.password.set('');
      this.confirmation.set('');
      this.success.set('');
    }
    this.email.set(value);
  }
  setEmailName(value: string) {
    this.setEmail(value.includes('@') ? value : value + '@enerbuff.com');
  }
  private validEmail() {
    if (!/^[^\s@]+@enerbuff\.com$/i.test(this.normalizedEmail())) {
      this.localError.set('Use your @enerbuff.com organization email address.');
      return false;
    }
    return true;
  }
  async sendOtp() {
    this.localError.set('');
    if (this.store.authBusy() || this.cooldown() || this.mode() === 'login' || !this.validEmail())
      return;
    const version = ++this.flowVersion;
    const result = await this.store.requestEmailOtp(this.normalizedEmail(), this.purpose());
    if (!result || version !== this.flowVersion) return;
    this.challengeId.set(result.challengeId);
    this.verificationToken.set('');
    this.verifiedUntil.set(0);
    this.otp.set('');
    this.now.set(Date.now());
    this.retryUntil.set(this.now() + result.retryAfterSeconds * 1000);
    this.success.set(result.message);
  }
  async verifyOtp() {
    this.localError.set('');
    if (this.store.authBusy() || !this.challengeId() || !this.validEmail()) return;
    if (!/^\d{6}$/.test(this.otp())) {
      this.localError.set('Enter the six-digit email OTP.');
      return;
    }
    const version = this.flowVersion;
    const result = await this.store.verifyEmailOtp(
      this.normalizedEmail(),
      this.purpose(),
      this.challengeId(),
      this.otp(),
    );
    if (!result || version !== this.flowVersion) return;
    this.verificationToken.set(result.verificationToken);
    this.verifiedEmail.set(this.normalizedEmail());
    this.now.set(Date.now());
    this.verifiedUntil.set(this.now() + result.expiresInSeconds * 1000);
    this.otp.set('');
    this.success.set('Email verified. Set your password within 5 minutes.');
  }
  async submit() {
    this.localError.set('');
    this.success.set('');
    if (!this.validEmail() || this.store.authBusy()) return;
    if (this.mode() === 'login') {
      await this.store.login(this.normalizedEmail(), this.password());
      if (this.store.staff()) this.password.set('');
      return;
    }
    if (this.password().length < 8 || this.password().length > 12) {
      this.localError.set('Use a password between 8 and 12 characters.');
      return;
    }
    if (this.password() !== this.confirmation()) {
      this.localError.set('Passwords do not match.');
      return;
    }
    if (!this.emailVerified()) {
      this.localError.set('Verify your email with a new OTP before continuing.');
      return;
    }
    const reset = this.resetting();
    const done = reset
      ? await this.store.resetPassword(
          this.normalizedEmail(),
          this.password(),
          this.verificationToken(),
        )
      : await this.store.register(
          this.normalizedEmail(),
          this.password(),
          this.verificationToken(),
        );
    if (done) {
      this.changeMode('login');
      this.success.set(
        reset
          ? 'Password reset. Sign in with your email and new password. Previous sessions have been signed out.'
          : 'Staff account created and email verified. Sign in with your email and password.',
      );
    }
  }
}
