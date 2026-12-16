import { Component, computed, ElementRef, OnInit, OnDestroy, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { UserAuthService } from '../../../core/services/user-auth.service';

@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="workspace">
      <aside class="workspace__sidebar">
        <div class="workspace__user">
          <div class="workspace__avatar">{{ initial() }}</div>
          <div class="workspace__user-info">
            <span class="workspace__user-name">{{ displayName() }}</span>
            <span class="workspace__user-email">{{ userAuth.currentUser()?.email }}</span>
          </div>
        </div>

        <div class="workspace__nav-scroller">
        <nav class="workspace__nav" aria-label="Workspace navigation">
          <span class="workspace__nav-section">Workspace</span>

          <a class="workspace__nav-link"
             routerLink="overview"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            Overview
          </a>

          <a class="workspace__nav-link"
             routerLink="courses"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>
            My courses
          </a>

          <a class="workspace__nav-link"
             routerLink="library"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            My library
          </a>

          <a class="workspace__nav-link"
             routerLink="tasks"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
            My tasks
          </a>

          <a class="workspace__nav-link"
             routerLink="applications"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            Job applications
          </a>

          <a class="workspace__nav-link"
             routerLink="insights"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
            Job search insights
          </a>

          <div class="workspace__nav-divider"></div>
          <span class="workspace__nav-section">Account</span>

          <a class="workspace__nav-link"
             routerLink="profile"
             routerLinkActive="workspace__nav-link--active">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            Profile &amp; Settings
          </a>
        </nav>
        </div>
      </aside>

      <main class="workspace__content">
        @if (askAnnouncements()) {
          <section class="ask" aria-labelledby="ask-title">
            <div class="ask__text">
              <p class="ask__title" id="ask-title">Hear about new courses and live classes?</p>
              <p class="ask__sub">We'll email you when something new opens. Unsubscribe anytime.</p>
            </div>
            <div class="ask__actions">
              <button type="button" class="ask__no" [disabled]="askSaving()" (click)="answer(false)">No thanks</button>
              <button type="button" class="ask__yes" [disabled]="askSaving()" (click)="answer(true)">Yes, email me</button>
            </div>
          </section>
        }
        <router-outlet />
      </main>
    </div>
  `,
  styles: [`
    .ask {
      display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap;
      margin: 1.25rem 1.75rem 0; padding: 0.9rem 1.1rem;
      background: #fff; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }
    .ask__text { display: flex; flex-direction: column; gap: 0.15rem; }
    .ask__title { margin: 0; font-size: var(--fs-base); font-weight: 600; color: var(--ink); }
    .ask__sub { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
    .ask__actions { display: flex; gap: 0.5rem; }
    .ask__no, .ask__yes {
      font: inherit; font-size: var(--fs-sm); font-weight: 600; padding: 0.45rem 0.9rem; border-radius: 8px; cursor: pointer;
      &:disabled { opacity: 0.6; cursor: default; }
    }
    .ask__no { background: #fff; color: var(--ink); border: 1px solid var(--line-2); &:hover:not(:disabled) { background: var(--surface); } }
    .ask__yes { background: var(--brand); color: #fff; border: 1px solid var(--brand); &:hover:not(:disabled) { background: var(--brand-hover); } }
    @media (max-width: 600px) { .ask { margin: 1rem 1rem 0; } }

    .workspace {
      display: flex;
      min-height: calc(100vh - 80px);
      background: #f8fafc;
    }

    .workspace__sidebar {
      width: 248px;
      flex-shrink: 0;
      background: #fff;
      border-right: 1px solid #e5e7eb;
      padding: 1.25rem 0;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .workspace__user {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0 1.125rem 0.25rem;
    }

    .workspace__avatar {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: #1b5bd9;
      color: #fff;
      font-weight: 700;
      font-size: var(--fs-lg);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .workspace__user-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .workspace__user-name {
      color: #111827;
      font-weight: 600;
      font-size: var(--fs-lg);
      line-height: 1.3;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .workspace__user-email {
      color: var(--muted);
      font-size: var(--fs-md);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .workspace__nav {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding: 0 0.75rem;
    }

    .workspace__nav-section {
      display: block;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: var(--muted);
      padding: 0.5rem 0.875rem 0.35rem;
      margin-top: 0.15rem;
    }

    .workspace__nav-divider {
      height: 1px;
      background: #e5e7eb;
      margin: 0.5rem 0.75rem 0.3rem;
    }

    .workspace__nav-link {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.625rem 0.875rem;
      border-radius: 8px;
      color: var(--body);
      font-size: var(--fs-base);
      font-weight: 500;
      line-height: 1.35;
      text-decoration: none;
      transition: background 0.15s, color 0.15s;
      border: 1px solid transparent;

      svg { flex-shrink: 0; width: 20px; height: 20px; color: var(--muted); }

      &:hover {
        background: #f1f5f9;
        color: #111827;
      }
    }

    .workspace__nav-link--active {
      background: #eff6ff;
      color: #154ab5;
      border-color: #bfdbfe;
      font-weight: 600;
      svg { color: currentColor; }
    }

    .workspace__content {
      flex: 1;
      min-width: 0;
    }

    @media (max-width: 768px) {
      .workspace { flex-direction: column; }

      .workspace__sidebar {
        width: 100%;
        padding: 1rem 1rem 0.5rem;
        gap: 0.75rem;
        border-right: none;
        border-bottom: 1px solid #e5e7eb;
        /* Contain the scrollable nav so it cannot cause page overflow */
        overflow: hidden;
      }

      .workspace__user { padding: 0; }

      /* Scroll container: clips overflow and shows the right-edge fade */
      .workspace__nav-scroller {
        position: relative;
        margin: 0 -1rem;
      }

      .workspace__nav-scroller::after {
        content: '';
        position: absolute;
        right: 0;
        top: 0;
        bottom: 0;
        width: 2.5rem;
        background: linear-gradient(to right, transparent, #fff);
        pointer-events: none;
        z-index: 1;
      }

      .workspace__nav {
        flex-direction: row;
        padding: 0 1rem;
        overflow-x: auto;
        gap: 0.25rem;
        scrollbar-width: none;
        align-items: center;
        scroll-padding-inline: 1rem;
        &::-webkit-scrollbar { display: none; }
      }

      .workspace__nav-section { display: none; }
      .workspace__nav-divider { display: none; }

      .workspace__nav-link {
        flex-shrink: 0;
        padding: 0.5rem 0.875rem;
        font-size: var(--fs-base);
        white-space: nowrap;
        gap: 0.4rem;

        svg { display: none; }
      }
    }
  `],
})
export class WorkspaceComponent implements OnInit, OnDestroy {
  private _navSub?: Subscription;

  constructor(
    public  userAuth: UserAuthService,
    private router:   Router,
    private el:       ElementRef,
  ) {}

  displayName = computed(() => this.userAuth.currentUser()?.name || 'User');
  /** Learners who joined before announcements existed are asked once (only after a fresh read of the account). */
  askAnnouncements = computed(() => this.userAuth.currentUser()?.announcementsAsked === false);
  askSaving = signal(false);

  answer(on: boolean): void {
    this.askSaving.set(true);
    this.userAuth.setAnnouncements(on).subscribe({
      next: () => this.askSaving.set(false),
      error: () => this.askSaving.set(false),
    });
  }
  initial     = computed(() => (this.displayName()[0] ?? 'U').toUpperCase());

  ngOnInit(): void {
    this.userAuth.refresh();
    // Scroll the active tab into view on every navigation (mobile)
    this._navSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => setTimeout(() => this._scrollActiveTab(), 80));
    // Also scroll on first load
    setTimeout(() => this._scrollActiveTab(), 80);
  }

  ngOnDestroy(): void { this._navSub?.unsubscribe(); }

  private _scrollActiveTab(): void {
    const active: HTMLElement | null =
      this.el.nativeElement.querySelector('.workspace__nav-link--active');
    if (active) active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
}
