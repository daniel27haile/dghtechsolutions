import { Component, computed, signal } from '@angular/core';
import { UserAuthService } from '../../../../core/services/user-auth.service';
import { WorkspaceService } from '../../../../core/services/workspace.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-workspace-profile',
  standalone: true,
  imports: [],
  template: `
    <div class="profile-page">
      <h1 class="profile-title">Profile and settings</h1>

      <!-- User info card -->
      <div class="profile-card">
        <div class="profile-avatar">{{ initial() }}</div>
        <div class="profile-info">
          <p class="profile-name">{{ displayName() }}</p>
          <p class="profile-email">{{ userAuth.currentUser()?.email }}</p>
          @if (userAuth.currentUser()?.createdAt) {
            <p class="profile-since">Member since {{ formatDate(userAuth.currentUser()!.createdAt!) }}</p>
          }
        </div>
      </div>

      <!-- Edit name -->
      <div class="settings-section">
        <div class="settings-section-header" (click)="nameOpen.set(!nameOpen())">
          <span class="settings-section-title">Change Display Name</span>
          <span class="settings-chevron" [class.open]="nameOpen()">›</span>
        </div>
        @if (nameOpen()) {
          <div class="settings-section-body">
            <div class="form-field">
              <label class="form-label">Name</label>
              <input class="form-input" type="text" placeholder="Your name"
                     [value]="newName()" (input)="newName.set($any($event.target).value)" maxlength="100" />
            </div>
            @if (nameError()) { <p class="form-error">{{ nameError() }}</p> }
            @if (nameSuccess()) { <p class="form-success">Name updated successfully.</p> }
            <div class="form-actions">
              <button class="btn-save" (click)="saveName()" [disabled]="nameSaving()">
                {{ nameSaving() ? 'Saving...' : 'Save Name' }}
              </button>
            </div>
          </div>
        }
      </div>

      <!-- Change password -->
      <div class="settings-section">
        <div class="settings-section-header" (click)="pwOpen.set(!pwOpen())">
          <span class="settings-section-title">Change Password</span>
          <span class="settings-chevron" [class.open]="pwOpen()">›</span>
        </div>
        @if (pwOpen()) {
          <div class="settings-section-body">
            @if (!pwSuccess()) {
              <div class="form-field">
                <label class="form-label">Current password</label>
                <input class="form-input" type="password" placeholder="••••••••"
                       [value]="currentPw()" (input)="currentPw.set($any($event.target).value)" />
              </div>
              <div class="form-field">
                <label class="form-label">New password</label>
                <input class="form-input" type="password" placeholder="Min 8 characters"
                       [value]="newPw()" (input)="newPw.set($any($event.target).value)" />
              </div>
              <div class="form-field">
                <label class="form-label">Confirm new password</label>
                <input class="form-input" type="password" placeholder="Repeat new password"
                       [value]="confirmPw()" (input)="confirmPw.set($any($event.target).value)" />
              </div>
              @if (pwError()) { <p class="form-error">{{ pwError() }}</p> }
              <div class="form-actions">
                <button class="btn-save" (click)="savePassword()" [disabled]="pwSaving()">
                  {{ pwSaving() ? 'Saving...' : 'Update Password' }}
                </button>
              </div>
            } @else {
              <p class="form-success">Password updated successfully.</p>
              <button class="btn-link" (click)="resetPwForm()">Change again</button>
            }
          </div>
        }
      </div>

      <!-- Email announcements -->
      <div class="settings-section">
        <div class="settings-row">
          <div class="settings-row-text">
            <span class="settings-section-title" id="ann-label">Email announcements</span>
            <span class="settings-row-sub" id="ann-desc">New courses and live classes. Turn it off anytime.</span>
          </div>
          <button type="button" class="switch" role="switch"
                  [attr.aria-checked]="announcements()" aria-labelledby="ann-label" aria-describedby="ann-desc"
                  [disabled]="annSaving()" (click)="toggleAnnouncements()">
            <span class="switch-knob"></span>
          </button>
        </div>
        @if (annError()) { <p class="form-error settings-row-error">{{ annError() }}</p> }
      </div>

      <!-- Sign out -->
      <div class="settings-section settings-section--danger">
        <div class="settings-section-header" (click)="logout()">
          <span class="settings-section-title">Sign Out</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .profile-page {
      padding: 1.25rem 1.75rem;
      max-width: 600px;
      margin-left: auto;
      margin-right: auto;
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }

    .profile-title {
      font-size: var(--fs-3xl);
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 0.25rem;
    }

    /* ── Profile card ───────────────────────────────────────────────────────── */
    .profile-card {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 1.25rem 1.5rem;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .profile-avatar {
      width: 56px; height: 56px;
      border-radius: 50%;
      background: var(--brand);
      color: #fff;
      font-size: var(--fs-3xl);
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 2px 8px rgba(37,99,235,.35);
    }

    .profile-info { display: flex; flex-direction: column; gap: 0.2rem; }
    .profile-name  { color: #111827; font-size: var(--fs-lg); font-weight: 600; margin: 0; }
    .profile-email { color: #6b7280; font-size: var(--fs-base); margin: 0; }
    .profile-since { color: var(--muted); font-size: var(--fs-sm); margin: 0.1rem 0 0; }

    /* ── Settings sections ──────────────────────────────────────────────────── */
    .settings-section {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(15,23,42,.04);
    }

    .settings-section--danger { border-color: #fecaca; }

    .settings-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem 1.25rem; }
    .settings-row-text { display: flex; flex-direction: column; gap: 0.2rem; }
    .settings-row-sub { font-size: var(--fs-sm); color: var(--muted); line-height: 1.45; }
    .settings-row-error { padding: 0 1.25rem 1rem; }

    .switch {
      position: relative; flex-shrink: 0; width: 44px; height: 24px; padding: 0;
      border: 0; border-radius: 999px; background: #cbd5e1; cursor: pointer; transition: background 0.15s;
      &[aria-checked="true"] { background: var(--brand); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
      &:disabled { opacity: 0.6; cursor: default; }
    }
    .switch-knob {
      position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.2); transition: transform 0.15s;
    }
    .switch[aria-checked="true"] .switch-knob { transform: translateX(20px); }

    .settings-section--danger .settings-section-header:hover { background: #fef2f2; }

    .settings-section--danger .settings-section-title { color: #dc2626; }

    .settings-section--danger svg { color: #dc2626; }

    .settings-section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1.25rem;
      cursor: pointer;
      user-select: none;
      transition: background 0.15s;
      &:hover { background: #f8fafc; }
    }

    .settings-section-title {
      font-size: var(--fs-lg);
      font-weight: 600;
      color: #111827;
    }

    .settings-chevron {
      color: #6b7280;
      font-size: var(--fs-xl);
      line-height: 1;
      transition: transform 0.2s;
      display: inline-block;
      &.open { transform: rotate(90deg); }
    }

    .settings-section-body {
      padding: 1rem 1.25rem 1.25rem;
      border-top: 1px solid #f1f5f9;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    /* ── Form ───────────────────────────────────────────────────────────────── */
    .form-field { display: flex; flex-direction: column; gap: 0.35rem; }

    .form-label {
      font-size: var(--fs-md);
      font-weight: 500;
      color: #6b7280;
    }

    .form-input {
      width: 100%;
      padding: 0.6rem 0.875rem;
      background: #fff;
      border: 1.5px solid #e2e8f0;
      border-radius: 8px;
      color: #111827;
      font-size: var(--fs-base);
      outline: none;
      box-sizing: border-box;
      transition: border-color 0.15s, box-shadow 0.15s;
      font-family: inherit;
      &:focus { border-color: #1b5bd9; box-shadow: 0 0 0 3px rgba(37,99,235,.1); }
      &::placeholder { color: var(--muted); }
    }

    .form-error   { color: #dc2626; font-size: var(--fs-md); margin: 0; }
    .form-success { color: #16a34a; font-size: var(--fs-base); margin: 0; }

    .form-actions { display: flex; justify-content: flex-end; }

    .btn-save {
      padding: 0.55rem 1.25rem;
      background: #1b5bd9;
      border: 1.5px solid #1b5bd9;
      border-radius: 8px;
      color: #fff;
      font-size: var(--fs-base);
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
      &:hover { background: #154ab5; border-color: #154ab5; }
      &:disabled { opacity: 0.6; cursor: default; }
    }

    .btn-link {
      background: none;
      border: none;
      color: #1b5bd9;
      font-size: var(--fs-base);
      cursor: pointer;
      padding: 0;
      text-decoration: underline;
      &:hover { color: #154ab5; }
    }

    @media (max-width: 600px) {
      .profile-page { padding: 1rem; }
    }
  `],
})
export class WorkspaceProfileComponent {
  constructor(
    public  userAuth:     UserAuthService,
    private workspaceSvc: WorkspaceService,
    private toastSvc:     ToastService,
  ) {}

  displayName = computed(() => this.userAuth.currentUser()?.name || 'User');
  initial     = computed(() => (this.displayName()[0] ?? 'U').toUpperCase());

  // Name change
  nameOpen    = signal(false);
  newName     = signal(this.userAuth.currentUser()?.name ?? '');
  nameError   = signal('');
  nameSuccess = signal(false);
  nameSaving  = signal(false);

  saveName(): void {
    if (!this.newName().trim()) { this.nameError.set('Name is required.'); return; }
    this.nameError.set('');
    this.nameSaving.set(true);
    this.workspaceSvc.updateProfile(this.newName().trim()).subscribe({
      next: (r) => {
        const user = r.data!;
        // Update stored user so signal updates reactively
        const stored = JSON.parse(localStorage.getItem('dgh_user') || '{}');
        stored.name = user.name;
        localStorage.setItem('dgh_user', JSON.stringify(stored));
        this.userAuth.currentUser.set(user as any);
        this.nameSaving.set(false);
        this.nameSuccess.set(true);
        this.toastSvc.show('Name updated.', 'success');
        setTimeout(() => this.nameSuccess.set(false), 3000);
      },
      error: (e: { error?: { message?: string } }) => {
        this.nameSaving.set(false);
        this.nameError.set(e?.error?.message || 'Failed to update name.');
      },
    });
  }

  // Announcement emails
  announcements = computed(() => !!this.userAuth.currentUser()?.announcements);
  annSaving     = signal(false);
  annError      = signal('');

  toggleAnnouncements(): void {
    const on = !this.announcements();
    this.annSaving.set(true);
    this.annError.set('');
    this.userAuth.setAnnouncements(on).subscribe({
      next: () => {
        this.annSaving.set(false);
        this.toastSvc.show(on ? 'You\'ll get announcement emails.' : 'Announcement emails turned off.', 'success');
      },
      error: () => {
        this.annSaving.set(false);
        this.annError.set('Couldn\'t save that. Please try again.');
      },
    });
  }

  // Password change
  pwOpen      = signal(false);
  currentPw   = signal('');
  newPw       = signal('');
  confirmPw   = signal('');
  pwError     = signal('');
  pwSuccess   = signal(false);
  pwSaving    = signal(false);

  savePassword(): void {
    if (!this.currentPw() || !this.newPw() || !this.confirmPw()) {
      this.pwError.set('All fields are required.');
      return;
    }
    if (this.newPw() !== this.confirmPw()) {
      this.pwError.set('New passwords do not match.');
      return;
    }
    if (this.newPw().length < 8) {
      this.pwError.set('Password must be at least 8 characters.');
      return;
    }
    this.pwError.set('');
    this.pwSaving.set(true);
    this.workspaceSvc.changePassword(this.currentPw(), this.newPw()).subscribe({
      next: () => {
        this.pwSaving.set(false);
        this.pwSuccess.set(true);
        this.toastSvc.show('Password updated.', 'success');
      },
      error: (e: { error?: { message?: string } }) => {
        this.pwSaving.set(false);
        this.pwError.set(e?.error?.message || 'Failed to update password.');
      },
    });
  }

  resetPwForm(): void {
    this.pwSuccess.set(false);
    this.currentPw.set(''); this.newPw.set(''); this.confirmPw.set('');
    this.pwError.set('');
  }

  logout(): void {
    this.userAuth.logout();
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
}
