import { Component, OnDestroy, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UserAuthService } from '../../../core/services/user-auth.service';

/**
 * Opened from the link in an announcement email. Unsubscribing takes one button press and no
 * sign-in. It's a button rather than automatic on page load, because some mail scanners open links.
 */
@Component({
  selector: 'app-unsubscribe',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="unsub">
      <div class="unsub__card">
        @switch (state()) {
          @case ('done') {
            <h1>You're unsubscribed</h1>
            <p>You won't get announcement emails from DGH Tech Solutions any more.
              If you change your mind, turn them back on in <a routerLink="/workspace/profile">Profile &amp; Settings</a>.</p>
            <a routerLink="/" class="unsub__secondary">Back to the site</a>
          }
          @case ('invalid') {
            <h1>This link doesn't work</h1>
            <p>{{ message() || 'The unsubscribe link is incomplete or has expired.' }}</p>
            <p>You can turn announcement emails off in <a routerLink="/workspace/profile">Profile &amp; Settings</a> after signing in.</p>
          }
          @default {
            <h1>Unsubscribe from announcements?</h1>
            <p>You'll stop getting emails about new courses and live classes from DGH Tech Solutions.</p>
            @if (message()) { <p class="unsub__error" role="alert">{{ message() }}</p> }
            <button type="button" class="unsub__primary" [disabled]="state() === 'working'" (click)="confirm()">
              {{ state() === 'working' ? 'Unsubscribing…' : 'Unsubscribe' }}
            </button>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .unsub { min-height: calc(100vh - 220px); display: flex; align-items: center; justify-content: center; padding: 3rem 1.25rem; background: var(--surface); }
    .unsub__card { width: 100%; max-width: 460px; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 2rem; box-shadow: 0 1px 3px rgba(15,23,42,.05); }
    h1 { margin: 0 0 .75rem; font-size: var(--fs-2xl); font-weight: 700; color: var(--ink); }
    p { margin: 0 0 1rem; font-size: var(--fs-base); line-height: 1.6; color: var(--muted); }
    a { color: var(--brand); font-weight: 600; }
    .unsub__error { color: #dc2626; }
    .unsub__primary {
      width: 100%; padding: .75rem; border: 0; border-radius: 10px; background: var(--brand); color: #fff;
      font: inherit; font-weight: 600; cursor: pointer;
      &:hover:not(:disabled) { background: var(--brand-hover); }
      &:disabled { opacity: .6; cursor: default; }
    }
    .unsub__secondary { display: inline-block; font-size: var(--fs-sm); }
  `],
})
export class UnsubscribeComponent implements OnDestroy {
  private route = inject(ActivatedRoute);
  private userAuth = inject(UserAuthService);
  private meta = inject(Meta);

  private u = this.route.snapshot.queryParamMap.get('u') ?? '';
  private t = this.route.snapshot.queryParamMap.get('t') ?? '';

  state = signal<'ready' | 'working' | 'done' | 'invalid'>(this.u && this.t ? 'ready' : 'invalid');
  message = signal('');

  constructor() {
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
  }

  ngOnDestroy(): void { this.meta.removeTag('name="robots"'); }

  confirm(): void {
    this.state.set('working');
    this.message.set('');
    this.userAuth.unsubscribe(this.u, this.t).subscribe({
      next: () => {
        this.state.set('done');
        // If this browser is signed in as the same learner, keep the switch in settings in step.
        this.userAuth.refresh();
      },
      error: (e: { status?: number; error?: { message?: string } }) => {
        if (e?.status === 400) { this.state.set('invalid'); this.message.set(''); return; }
        this.state.set('ready');
        this.message.set('Something went wrong. Please try again.');
      },
    });
  }
}
