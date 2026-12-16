import { Component, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AffiliateService } from '../../../../core/services/affiliate.service';
import { CouponEditorComponent } from '../coupon-editor.component';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
@Component({
  selector: 'app-affiliate-form',
  standalone: true,
  imports: [IconComponent, FormsModule, RouterLink, CouponEditorComponent],
  template: `
    <div class="aff aff--narrow">
      <header class="aff__head">
        <div>
          <a routerLink="/admin/affiliates" class="aff__back"><app-icon name="arrow-left" [size]="15" /> Affiliates</a>
          <h1>New affiliate</h1>
          <p>Create the account after you approve the person, then send them their username and password.</p>
        </div>
      </header>

      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

      <section class="aff-panel" aria-labelledby="af-account">
        <div class="aff-panel__head"><h2 id="af-account">Account</h2></div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="af-name">Full name</label>
            <input id="af-name" class="form-control" [(ngModel)]="m.fullName" (ngModelChange)="suggest()" autocomplete="off" />
          </div>
          <div class="form-group">
            <label class="form-label" for="af-email">Email</label>
            <input id="af-email" class="form-control" type="email" [(ngModel)]="m.email" autocomplete="off" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="af-user">Username</label>
            <input id="af-user" class="form-control" [(ngModel)]="m.username" (input)="userTouched = true" autocomplete="off" />
            <span class="form-hint">They sign in with their email or this username.</span>
          </div>
          <div class="form-group">
            <label class="form-label" for="af-pass">Temporary password</label>
            <div class="pw">
              <input id="af-pass" class="form-control" [type]="showPw() ? 'text' : 'password'" [(ngModel)]="m.password" autocomplete="new-password" />
              <button type="button" class="btn btn--secondary btn--sm" (click)="showPw.set(!showPw())">{{ showPw() ? 'Hide' : 'Show' }}</button>
              <button type="button" class="btn btn--secondary btn--sm" (click)="generate()">Generate</button>
            </div>
            <span class="form-hint">At least 8 characters. Ask them to change it after signing in.</span>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="af-phone">Phone <span class="opt">(optional)</span></label>
            <input id="af-phone" class="form-control" [(ngModel)]="m.phone" />
          </div>
          <div class="form-group">
            <label class="form-label" for="af-payout">How you pay them <span class="opt">(optional)</span></label>
            <input id="af-payout" class="form-control" [(ngModel)]="m.payoutDetails" maxlength="300" placeholder="e.g. CBE, account ending 1234" />
            <span class="form-hint">A reminder for you. Don't store full account numbers here.</span>
          </div>
        </div>
      </section>

      <section class="aff-panel" aria-labelledby="af-coupon">
        <div class="aff-panel__head">
          <h2 id="af-coupon">Coupon</h2>
          <label class="form-check"><input type="checkbox" [(ngModel)]="withCoupon" /> Create their coupon now</label>
        </div>
        @if (withCoupon) {
          <app-coupon-editor #coupon [showActions]="false" [suggestedCode]="suggestedCode()" />
        } @else {
          <p class="aff-empty">You can add a coupon later from the affiliate's page.</p>
        }
      </section>

      <div class="aff__actions">
        <button type="button" class="btn btn--primary" (click)="save()" [disabled]="saving()">{{ saving() ? 'Creating…' : 'Create affiliate' }}</button>
        <a routerLink="/admin/affiliates" class="btn btn--secondary">Cancel</a>
      </div>
    </div>
  `,
  styleUrls: ['../aff-shared.scss'],
  styles: [`
    .aff--narrow { max-width: 860px; }
    .pw { display: flex; gap: .5rem; .form-control { flex: 1; min-width: 0; } }
    .opt { font-weight: 400; color: var(--muted); }
  `],
})
export class AffiliateFormComponent {
  private svc = inject(AffiliateService);
  private router = inject(Router);
  @ViewChild('coupon') couponEditor?: CouponEditorComponent;

  m = { fullName: '', email: '', username: '', password: '', phone: '', payoutDetails: '' };
  withCoupon = true;
  showPw = signal(false);
  saving = signal(false);
  error = signal('');
  suggestedCode = signal('');
  userTouched = false;

  suggest(): void {
    const first = this.m.fullName.trim().split(/\s+/)[0] ?? '';
    const clean = first.replace(/[^a-z0-9]/gi, '');
    if (!this.userTouched || !this.m.username) this.m.username = clean.toLowerCase();
    this.suggestedCode.set(clean ? `${clean.toUpperCase().slice(0, 12)}10` : '');
    if (this.couponEditor && !this.couponEditor.coupon && (!this.couponEditor.m.code || this.couponEditor.m.code.endsWith('10'))) {
      this.couponEditor.m.code = this.suggestedCode();
    }
  }

  generate(): void {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint32Array(14);
    crypto.getRandomValues(bytes);
    this.m.password = Array.from(bytes, b => chars[b % chars.length]).join('');
    this.showPw.set(true);
  }

  save(): void {
    this.error.set('');
    if (!this.m.fullName.trim() || !this.m.email.trim() || !this.m.username.trim()) { this.error.set('Full name, email and username are required.'); return; }
    if (this.m.password.length < 8) { this.error.set('The password must be at least 8 characters.'); return; }
    this.saving.set(true);
    this.svc.create({ ...this.m, ...(this.withCoupon && this.couponEditor ? { coupon: this.couponEditor.value() } : {}) }).subscribe({
      next: r => this.router.navigate(['/admin/affiliates', r.data!._id], { state: { created: true } }),
      error: e => { this.error.set(e?.error?.message || 'Could not create the affiliate.'); this.saving.set(false); },
    });
  }
}
