import {
  Component, OnDestroy, inject, signal, effect, untracked, NgZone,
} from '@angular/core';
import { AuthModalService } from '../../../core/services/auth-modal.service';
import { UserAuthService }  from '../../../core/services/user-auth.service';

const DISMISSED_KEY = 'dgh_signup_nudge_dismissed';

@Component({
  selector: 'app-signup-nudge',
  standalone: true,
  template: `
    @if (visible()) {
      <aside
        class="sn-wrap"
        [class.sn-wrap--in]="entering()"
        role="complementary"
        aria-label="Create a free account"
      >
        <button class="sn-close" type="button" aria-label="Close sign-up prompt" (click)="close()">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>

        <div class="sn-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
          </svg>
        </div>

        <h3>Get more from DGH</h3>
        <p>Create a free account to:</p>

        <ul class="sn-list" aria-label="Account benefits">
          <li>Track progress through every resource</li>
          <li>Save free courses to your library</li>
          <li>Manage study tracks and tasks</li>
          <li>Resume exactly where you left off</li>
        </ul>

        <button class="sn-cta" type="button" (click)="openSignup()">
          Create Free Account
        </button>
        <button class="sn-dismiss" type="button" (click)="dismiss()">
          Not interested
        </button>
      </aside>
    }
  `,
  styles: [`
    .sn-wrap {
      position: fixed;
      bottom: 1.5rem;
      right: 1.5rem;
      z-index: 400;
      width: 300px;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 1.4rem 1.4rem 1.1rem;
      box-shadow: 0 8px 40px rgba(0,0,0,.13), 0 2px 12px rgba(0,0,0,.07);
      transform: translateY(calc(100% + 2rem));
      transition: transform .4s cubic-bezier(.34, 1.56, .64, 1);
    }

    .sn-wrap.sn-wrap--in {
      transform: translateY(0);
    }

    .sn-close {
      position: absolute;
      top: .7rem;
      right: .7rem;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      border: none;
      background: #f1f5f9;
      color: #64748b;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background .15s, color .15s;
      flex-shrink: 0;
    }

    .sn-close:hover {
      background: #e2e8f0;
      color: #0f172a;
    }

    .sn-icon {
      width: 42px;
      height: 42px;
      border-radius: 11px;
      background: #eff6ff;
      color: #1b5bd9;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: .85rem;
    }

    h3 {
      font-size: .97rem;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 .25rem;
    }

    p {
      font-size: .8rem;
      color: #64748b;
      margin: 0 0 .55rem;
    }

    .sn-list {
      list-style: none;
      padding: 0;
      margin: 0 0 1rem;
      display: flex;
      flex-direction: column;
      gap: .35rem;
    }

    .sn-list li {
      font-size: .8rem;
      color: #374151;
      padding-left: .95rem;
      position: relative;
      line-height: 1.5;
    }

    .sn-list li::before {
      content: '';
      position: absolute;
      left: 0;
      top: .45rem;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: #1b5bd9;
    }

    .sn-cta {
      display: block;
      width: 100%;
      padding: .6rem 1rem;
      border-radius: 8px;
      border: none;
      background: #1b5bd9;
      color: #fff;
      font-size: .86rem;
      font-weight: 600;
      cursor: pointer;
      transition: background .15s;
      margin-bottom: .55rem;
    }

    .sn-cta:hover {
      background: #154ab5;
    }

    .sn-dismiss {
      display: block;
      width: 100%;
      background: none;
      border: none;
      font-size: .76rem;
      color: var(--muted);
      cursor: pointer;
      text-align: center;
      padding: .2rem;
      transition: color .15s;
    }

    .sn-dismiss:hover {
      color: #64748b;
    }

    @media (max-width: 480px) {
      .sn-wrap {
        bottom: 0;
        right: 0;
        left: 0;
        width: 100%;
        border-radius: 16px 16px 0 0;
        transform: translateY(100%);
      }

      .sn-wrap.sn-wrap--in {
        transform: translateY(0);
      }
    }
  `],
})
export class SignupNudgeComponent implements OnDestroy {
  private modalSvc = inject(AuthModalService);
  private userAuth = inject(UserAuthService);
  private ngZone   = inject(NgZone);

  visible  = signal(false);
  entering = signal(false);

  private showTimer?:  ReturnType<typeof setTimeout>;
  private enterTimer?: ReturnType<typeof setTimeout>;
  private exitTimer?:  ReturnType<typeof setTimeout>;

  constructor() {
    // Follows sign-in state: signing in (from anywhere: navbar, sign-in pop-up, another tab
    // restoring the session) hides the card at once; signing out starts the timer again.
    effect(() => {
      const loggedIn = this.userAuth.isLoggedIn();
      untracked(() => {
        if (loggedIn) this.hideNow();
        else if (this.shouldShow() && !this.visible()) this.scheduleNext();
      });
    });
  }

  /** Signed in: no card, and nothing pending to show one later. */
  private hideNow(): void {
    clearTimeout(this.showTimer);
    clearTimeout(this.enterTimer);
    if (this.visible()) this.slideOut(() => {});
  }

  ngOnDestroy(): void {
    clearTimeout(this.showTimer);
    clearTimeout(this.enterTimer);
    clearTimeout(this.exitTimer);
  }

  private shouldShow(): boolean {
    if (this.userAuth.isLoggedIn()) return false;
    if (typeof localStorage !== 'undefined' && localStorage.getItem(DISMISSED_KEY)) return false;
    return true;
  }

  private scheduleNext(): void {
    clearTimeout(this.showTimer);
    // Run the timer outside Angular's zone so it doesn't trigger CD every tick,
    // then re-enter the zone when it fires so signal updates are picked up.
    this.showTimer = this.ngZone.runOutsideAngular(() =>
      setTimeout(() => this.ngZone.run(() => this.show()), 25_000)
    );
  }

  private show(): void {
    if (!this.shouldShow()) return;
    this.visible.set(true);
    this.enterTimer = this.ngZone.runOutsideAngular(() =>
      setTimeout(() => this.ngZone.run(() => this.entering.set(true)), 20)
    );
  }

  private slideOut(after: () => void): void {
    this.entering.set(false);
    clearTimeout(this.exitTimer);
    this.exitTimer = this.ngZone.runOutsideAngular(() =>
      setTimeout(() => this.ngZone.run(() => {
        this.visible.set(false);
        after();
      }), 420)
    );
  }

  close(): void {
    this.slideOut(() => {
      if (this.shouldShow()) this.scheduleNext();
    });
  }

  dismiss(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DISMISSED_KEY, '1');
    }
    this.slideOut(() => {});
  }

  openSignup(): void {
    this.modalSvc.open(null, 'signup');
    this.slideOut(() => {
      if (this.shouldShow()) this.scheduleNext();
    });
  }
}
