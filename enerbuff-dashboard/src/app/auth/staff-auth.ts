import { Component, inject, signal } from '@angular/core';
import { DashboardStore } from '../core/dashboard-store';
import { Icon } from '../shared/icon';
@Component({
  selector: 'eb-staff-auth',
  imports: [Icon],
  template: ` <main class="staff-auth">
    <section class="auth-brand-panel">
      <a class="brand" href="/"
        ><span class="brand-mark"><img src="enerbuff-logo.png" alt="" /></span
        ><span>Enerbuff<span class="brand-sub">OPERATIONS CONSOLE</span></span></a
      >
      <div>
        <span class="overline">THE POWER OF A CONNECTED NETWORK</span>
        <h1>Better energy.<br />Clearer decisions.</h1>
        <p>
          Your workspace for organizations, people, approvals, and the activity that connects them.
        </p>
        <span class="auth-leaf"><eb-icon name="leaf" /></span>
      </div>
      <small>Enerbuff staff workspace</small>
    </section>
    <section class="auth-form-panel">
      <div class="auth-form-wrap">
        <span class="overline">ENERBUFF OPERATIONS</span>
        <h1>{{ registering() ? 'Create your staff account.' : 'Welcome back.' }}</h1>
        <p>
          {{
            registering()
              ? 'Register with your Enerbuff email to get started.'
              : 'Sign in with your dashboard user ID and password.'
          }}
        </p>
        <div class="auth-tabs">
          <button type="button" [class.active]="!registering()" (click)="switchMode(false)">
            Sign in</button
          ><button type="button" [class.active]="registering()" (click)="switchMode(true)">
            Register
          </button>
        </div>
        @if (success()) {
          <div class="auth-success" role="status">{{ success() }}</div>
        }
        <form (submit)="$event.preventDefault(); submit()">
          <label class="form-label"
            >User ID<input
              required
              minlength="3"
              maxlength="40"
              pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}"
              autocomplete="username"
              placeholder="Your staff user ID"
              [value]="username()"
              (input)="username.set($any($event.target).value)"
          /></label>
          @if (registering()) {
            <label class="form-label"
              >Enerbuff email<input
                required
                type="email"
                maxlength="254"
                autocomplete="email"
                placeholder="you@enerbuff.com"
                [value]="email()"
                (input)="email.set($any($event.target).value)"
            /></label>
          }
          <label class="form-label"
            >Password
            <div class="password-field">
              <input
                required
                [type]="showPassword() ? 'text' : 'password'"
                [attr.minlength]="registering() ? 12 : null"
                maxlength="128"
                [attr.autocomplete]="registering() ? 'new-password' : 'current-password'"
                placeholder="Enter your password"
                [value]="password()"
                (input)="password.set($any($event.target).value)"
              /><button
                type="button"
                (click)="showPassword.set(!showPassword())"
                [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
              >
                {{ showPassword() ? 'Hide' : 'Show' }}
              </button>
            </div>
            @if (registering()) {
              <small>Use 12–128 characters.</small>
            }
          </label>
          @if (registering()) {
            <label class="form-label"
              >Confirm password<input
                required
                [type]="showPassword() ? 'text' : 'password'"
                maxlength="128"
                autocomplete="new-password"
                placeholder="Re-enter your password"
                [value]="confirmation()"
                (input)="confirmation.set($any($event.target).value)"
            /></label>
          }
          @if (localError() || store.authError()) {
            <p class="auth-error" role="alert">{{ localError() || store.authError() }}</p>
          }
          <button class="button primary full" type="submit" [disabled]="store.authBusy()">
            {{
              store.authBusy()
                ? 'Please wait…'
                : registering()
                  ? 'Create staff account'
                  : 'Sign in'
            }}<eb-icon name="arrow" />
          </button>
        </form>
        <p class="auth-footnote">
          Dashboard accounts are separate from customer application accounts. Staff accounts have
          admin access.
        </p>
      </div>
    </section>
  </main>`,
})
export class StaffAuth {
  readonly store = inject(DashboardStore);
  readonly registering = signal(false);
  readonly username = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly confirmation = signal('');
  readonly showPassword = signal(false);
  readonly localError = signal('');
  readonly success = signal('');
  switchMode(register: boolean) {
    this.registering.set(register);
    this.localError.set('');
    this.success.set('');
    this.store.authError.set('');
    this.password.set('');
    this.confirmation.set('');
  }
  async submit() {
    this.localError.set('');
    this.success.set('');
    if (this.registering()) {
      if (!/^[^\s@]+@enerbuff\.com$/i.test(this.email().trim())) {
        this.localError.set('Use your @enerbuff.com email address.');
        return;
      }
      if (this.password() !== this.confirmation()) {
        this.localError.set('Passwords do not match.');
        return;
      }
      if (await this.store.register(this.username(), this.email(), this.password())) {
        this.registering.set(false);
        this.password.set('');
        this.confirmation.set('');
        this.success.set('Staff account created. Sign in with your user ID and password.');
      }
    } else {
      await this.store.login(this.username(), this.password());
      if (this.store.staff()) this.password.set('');
    }
  }
}
