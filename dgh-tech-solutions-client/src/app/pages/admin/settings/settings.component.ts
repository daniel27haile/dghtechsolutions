import { Component, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SettingsService } from '../../../core/services/settings.service';

import { IconComponent } from '../../../shared/components/icon/icon.component';
@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [IconComponent, ReactiveFormsModule],
  template: `
    <div class="admin-page">
      <div class="page-header">
        <h1>Site settings</h1>
        @if (saved()) { <span class="saved-msg">Saved</span> }
      </div>

      <div class="form-panel">
        @if (loading()) {
          <p style="color:var(--clr-text-sub)">Loading...</p>
        } @else {
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="section-header">Brand</div>
            <div class="form-group">
              <label for="businessName">Business name <span class="hint">(used in message reply templates)</span></label>
              <input id="businessName" formControlName="businessName" class="form-control" />
            </div>
            <div class="row-2">
              <div class="form-group">
                <label for="logoText">Logo name <span class="hint">(alt text for the logo image)</span></label>
                <input id="logoText" formControlName="logoText" class="form-control" placeholder="DGH Tech Solutions" />
              </div>
              <div class="form-group">
                <label for="footerText">Footer copyright line</label>
                <input id="footerText" formControlName="footerText" class="form-control" placeholder="© 2026 DGH Tech Solutions. All rights reserved." />
              </div>
            </div>

            <div class="section-header">Contact</div>
            <div class="row-2">
              <div class="form-group">
                <label for="st-email">Email</label>
                <input id="st-email" formControlName="email" class="form-control" type="email" aria-describedby="st-email-err" />
                @if (form.get('email')?.invalid && form.get('email')?.touched) {
                  <p id="st-email-err" class="field-error" role="alert">Enter a full email address, like contact&#64;dghtechsolutions.com.</p>
                }
              </div>
              <div class="form-group">
                <label for="st-phone">Phone</label>
                <input id="st-phone" formControlName="phone" class="form-control" type="tel" placeholder="+1 206 555 0100" aria-describedby="st-phone-err" />
                @if (form.get('phone')?.invalid && form.get('phone')?.touched) {
                  <p id="st-phone-err" class="field-error" role="alert">Use digits only (spaces, +, ( ), - and . are fine), at least 7. Leave it empty to hide the phone number.</p>
                }
              </div>
            </div>
            <div class="form-group">
              <label>Location</label>
              <input formControlName="location" class="form-control" placeholder="United States (Remote)" />
            </div>

            <div class="section-header">Social links</div>
            <div class="row-2">
              <div class="form-group">
                <label>LinkedIn</label>
                <input formControlName="linkedin" class="form-control" placeholder="https://linkedin.com/in/..." />
              </div>
              <div class="form-group">
                <label>GitHub</label>
                <input formControlName="github" class="form-control" placeholder="https://github.com/..." />
              </div>
            </div>
            <div class="row-2">
              <div class="form-group">
                <label>Twitter / X</label>
                <input formControlName="twitter" class="form-control" placeholder="https://x.com/..." />
              </div>
              <div class="form-group">
                <label>Instagram</label>
                <input formControlName="instagram" class="form-control" placeholder="https://instagram.com/..." />
              </div>
            </div>
            <div class="row-2">
              <div class="form-group">
                <label>Facebook</label>
                <input formControlName="facebook" class="form-control" placeholder="https://facebook.com/..." />
              </div>
              <div class="form-group">
                <label>YouTube</label>
                <input formControlName="youtube" class="form-control" placeholder="https://youtube.com/..." />
              </div>
            </div>

            <div class="section-header">Publisher payouts</div>
            <div class="row-2">
              <div class="form-group">
                <label>Platform fee % <span class="hint">(taken from each sale before publisher payout)</span></label>
                <input formControlName="platformFeePercent" class="form-control" type="number" min="0" max="100" />
              </div>
              <div class="form-group">
                <label>Minimum payout ($)</label>
                <input formControlName="payoutMinimumAmount" class="form-control" type="number" min="0" />
              </div>
            </div>
            <div class="form-group" style="max-width:260px">
              <label>Payout waiting period (days) <span class="hint">(between approved payouts)</span></label>
              <input formControlName="payoutWaitingDays" class="form-control" type="number" min="0" />
            </div>

            @if (errorMsg()) { <div class="alert-error">{{ errorMsg() }}</div> }

            <div class="form-actions">
              <button type="submit" class="btn btn--primary" [disabled]="saving()">
                {{ saving() ? 'Saving...' : 'Save Settings' }}
              </button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
  styles: [`
    .field-error { margin: .35rem 0 0; font-size: var(--fs-sm, .85rem); color: #b91c1c; }
    .admin-page { max-width:900px; }
    .page-header { display:flex; align-items:center; gap:1rem; margin-bottom:1.5rem; }
    h1 { font-size:var(--fs-2xl); font-weight:700; color:var(--clr-dark); margin:0; }
    .saved-msg { font-size:var(--fs-md); font-weight:600; color:#16a34a; background:#dcfce7; padding:.3rem .85rem; border-radius:999px; }
    .form-panel { background:#fff; border-radius:12px; border:1px solid #e5e7eb; box-shadow:0 1px 3px rgba(0,0,0,.05); padding:2rem; }
    .section-header { font-size:var(--fs-base); font-weight:var(--fw-semibold); color:var(--ink); margin:2rem 0 1rem; padding-bottom:.5rem; border-bottom:1px solid var(--line); }
    .section-header:first-child { margin-top:0; }
    .row-2 { display:grid; grid-template-columns:1fr 1fr; gap:1.25rem; }
    @media(max-width:600px) { .row-2 { grid-template-columns:1fr; } }
    .form-group { display:flex; flex-direction:column; gap:.4rem; margin-bottom:1.25rem; }
    label { font-size:var(--fs-md); font-weight:600; color:var(--clr-dark); }
    .hint { font-size:var(--fs-sm); font-weight:400; color:var(--clr-text-muted); }
    .alert-error { background:#fef2f2; border:1px solid #fecaca; color:#dc2626; padding:.75rem 1rem; border-radius:8px; font-size:var(--fs-md); margin-bottom:1rem; }
    .form-actions { margin-top:1.5rem; }
  `],
})
export class AdminSettingsComponent implements OnInit {
  form!: FormGroup;
  loading  = signal(true);
  saving   = signal(false);
  saved    = signal(false);
  errorMsg = signal('');

  constructor(private fb: FormBuilder, private settingsSvc: SettingsService) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      businessName:    [''],
      logoText:        [''],
      email:           ['', Validators.email],
      // Shown on every page and dialed from the Contact page, so it must be a real number (or empty).
      phone:           ['', Validators.pattern(/^\s*(\+?[\d\s().-]{7,})?\s*$/)],
      location:        [''],
      linkedin:        [''],
      github:          [''],
      twitter:         [''],
      instagram:       [''],
      facebook:        [''],
      youtube:         [''],
      footerText:            [''],
      platformFeePercent:    [20],
      payoutMinimumAmount:   [20],
      payoutWaitingDays:     [30],
    });

    this.settingsSvc.get().subscribe({
      next: (r) => {
        const d = r.data;
        if (d) {
          this.form.patchValue({
            businessName:    d.businessName    ?? '',
            logoText:        d.logoText        ?? '',
            email:           d.email           ?? '',
            phone:           d.phone           ?? '',
            location:        d.location        ?? '',
            linkedin:        d.socialLinks?.linkedin  ?? '',
            github:          d.socialLinks?.github    ?? '',
            twitter:         d.socialLinks?.twitter   ?? '',
            instagram:       d.socialLinks?.instagram ?? '',
            facebook:        d.socialLinks?.facebook  ?? '',
            youtube:         d.socialLinks?.youtube   ?? '',
            footerText:            d.footerText      ?? '',
            platformFeePercent:    (d as any).platformFeePercent   ?? 20,
            payoutMinimumAmount:   (d as any).payoutMinimumAmount  ?? 20,
            payoutWaitingDays:     (d as any).payoutWaitingDays    ?? 30,
          });
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMsg.set('Fix the highlighted fields before saving.');
      return;
    }
    this.saving.set(true);
    this.saved.set(false);
    this.errorMsg.set('');
    const v = this.form.value;
    const payload = {
      businessName:    v.businessName,
      logoText:        v.logoText,
      email:           v.email,
      phone:           v.phone,
      location:        v.location,
      socialLinks: {
        linkedin:  v.linkedin,
        github:    v.github,
        twitter:   v.twitter,
        instagram: v.instagram,
        facebook:  v.facebook,
        youtube:   v.youtube,
      },
      footerText:            v.footerText,
      platformFeePercent:    +v.platformFeePercent,
      payoutMinimumAmount:   +v.payoutMinimumAmount,
      payoutWaitingDays:     +v.payoutWaitingDays,
    };
    this.settingsSvc.update(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 3000);
      },
      error: (e) => { this.errorMsg.set(e?.error?.message || 'Save failed.'); this.saving.set(false); },
    });
  }
}
