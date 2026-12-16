import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AffiliateBundle, AffiliateCoupon, AffiliatePayment, AffiliateRequest } from '../../../../core/models';
import {
  AffiliateService, COUPON_STATE_BADGE, COUPON_STATE_LABEL, CouponInput, EVENT_LABEL, PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_BADGE, PAYMENT_STATUS_LABEL, PaymentInput, REQUEST_TYPE_LABEL, money, rateLabel,
} from '../../../../core/services/affiliate.service';
import { CouponEditorComponent } from '../coupon-editor.component';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
type Tab = 'requests' | 'payments' | 'commissions' | 'profile';
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

@Component({
  selector: 'app-affiliate-detail',
  standalone: true,
  imports: [IconComponent, FormsModule, RouterLink, DatePipe, CouponEditorComponent],
  template: `
    <div class="aff">
      @if (loading()) {
        <p class="text-muted">Loading…</p>
      } @else if (!b()) {
        <a routerLink="/admin/affiliates" class="aff__back"><app-icon name="arrow-left" [size]="15" /> Affiliates</a>
        <div class="alert alert--error" role="alert">{{ error() || 'Affiliate not found.' }}</div>
      } @else {
        @let a = b()!.affiliate;
        @let bal = b()!.balance;
        <header class="aff__head">
          <div>
            <a routerLink="/admin/affiliates" class="aff__back"><app-icon name="arrow-left" [size]="15" /> Affiliates</a>
            <h1>{{ a.fullName }} @if (!a.isActive) { <span class="badge badge--muted">Deactivated</span> }</h1>
            <p>{{ a.email }} · {{ a.username }}@if (a.phone) { · {{ a.phone }} }@if (a.lastLogin) { · last signed in {{ a.lastLogin | date:'mediumDate' }} }</p>
          </div>
        </header>

        @if (notice()) { <div class="alert alert--success" role="status">{{ notice() }}</div> }
        @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

        <div class="aff-figs">
          <div class="aff-fig"><div class="aff-fig__label">Earned</div><div class="aff-fig__value">{{ money(bal.earned) }}</div><div class="aff-fig__sub">{{ bal.salesCount }} {{ bal.salesCount === 1 ? 'sale' : 'sales' }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Paid and confirmed</div><div class="aff-fig__value">{{ money(bal.paid) }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Waiting for confirmation</div><div class="aff-fig__value">{{ money(bal.pending) }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Owed now</div><div class="aff-fig__value">{{ money(bal.owed) }}</div>@if (bal.requested) { <div class="aff-fig__sub">{{ money(bal.requested) }} requested</div> }</div>
        </div>

        <!-- Coupons -->
        <section class="aff-panel" aria-labelledby="ad-coupons">
          <div class="aff-panel__head">
            <h2 id="ad-coupons">Coupons</h2>
            @if (editing() !== 'new') { <button type="button" class="btn btn--secondary btn--sm" (click)="editing.set('new')">+ New coupon</button> }
          </div>
          @if (editing() === 'new') {
            <div class="aff-inline"><app-coupon-editor [busy]="busy()" [suggestedCode]="suggestCode()" (save)="createCoupon($event)" (cancel)="editing.set(null)" /></div>
          }
          @for (c of b()!.coupons; track c._id) {
            @if (editing() === c._id) {
              <div class="aff-inline"><app-coupon-editor [coupon]="c" [busy]="busy()" (save)="saveCoupon(c, $event)" (cancel)="editing.set(null)" /></div>
            } @else {
              <div class="aff-coupon">
                <div class="aff-coupon__code">{{ c.code }}</div>
                <div class="aff-coupon__facts">
                  <span [class]="'badge ' + stateBadge[c.state]">{{ stateLabel[c.state] }}</span>
                  <span>Discount <strong>{{ rate(c.discountType, c.discountValue) }}</strong></span>
                  <span>Commission <strong>{{ rate(c.commissionType, c.commissionValue) }}</strong></span>
                  <span>{{ c.startsAt | date:'mediumDate' }} – {{ c.expiresAt | date:'mediumDate' }}</span>
                  <span>Used <strong>{{ c.redemptionCount }}</strong>@if (c.maxRedemptions) { of {{ c.maxRedemptions }} }</span>
                </div>
                <div class="aff-coupon__actions">
                  <button type="button" class="btn btn--secondary btn--sm" (click)="editing.set(c._id)">Edit</button>
                  @if (c.state === 'expired') { <button type="button" class="btn btn--secondary btn--sm" (click)="renew(c)" [disabled]="busy()">Renew 90 days</button> }
                </div>
              </div>
            }
          } @empty {
            @if (editing() !== 'new') { <p class="aff-empty">No coupon yet. Create one so they can start promoting.</p> }
          }
        </section>

        <div class="aff-tabs" role="tablist">
          <button type="button" role="tab" [class.is-active]="tab() === 'requests'" [attr.aria-selected]="tab() === 'requests'" (click)="tab.set('requests')">Requests @if (openRequests().length) { <span>{{ openRequests().length }}</span> }</button>
          <button type="button" role="tab" [class.is-active]="tab() === 'payments'" [attr.aria-selected]="tab() === 'payments'" (click)="tab.set('payments')">Payments <span>{{ b()!.payments.length }}</span></button>
          <button type="button" role="tab" [class.is-active]="tab() === 'commissions'" [attr.aria-selected]="tab() === 'commissions'" (click)="tab.set('commissions')">Commissions <span>{{ b()!.commissions.length }}</span></button>
          <button type="button" role="tab" [class.is-active]="tab() === 'profile'" [attr.aria-selected]="tab() === 'profile'" (click)="tab.set('profile')">Profile</button>
        </div>

        @switch (tab()) {
          @case ('requests') {
            <section class="aff-panel" aria-label="Requests">
              @if (sortedRequests().length) {
                <ul class="aff-list">
                  @for (r of sortedRequests(); track r._id) {
                    <li class="aff-item">
                      <div class="aff-item__main">
                        <div class="aff-item__title">
                          {{ requestLabel[r.type] }}@if (r.amount) { · {{ money(r.amount) }} }@if (couponCode(r.couponId); as code) { · {{ code }} }
                          <span [class]="'badge ' + requestBadge(r)">{{ r.status === 'open' ? 'Open' : r.status === 'done' ? 'Done' : 'Declined' }}</span>
                        </div>
                        <div class="aff-item__sub">Sent {{ r.createdAt | date:'medium' }}@if (r.resolvedAt) { · closed {{ r.resolvedAt | date:'mediumDate' }} }</div>
                        @if (r.message) { <div class="aff-item__note">{{ r.message }}</div> }
                        @if (r.adminNote) { <div class="aff-item__note text-muted">Your note: {{ r.adminNote }}</div> }
                        @if (resolving() === r._id) {
                          <div class="aff-inline">
                            <div class="form-group">
                              <label class="form-label" for="rq-note">Note to the affiliate <span class="text-muted">(optional)</span></label>
                              <textarea id="rq-note" class="form-control" rows="2" [(ngModel)]="resolveNote" maxlength="500"></textarea>
                            </div>
                            <div class="aff-inline__actions">
                              @if (r.type !== 'payment') { <button type="button" class="btn btn--primary btn--sm" (click)="resolve(r, 'done')" [disabled]="busy()">Mark done</button> }
                              <button type="button" class="btn btn--secondary btn--sm" (click)="resolve(r, 'declined')" [disabled]="busy()">Decline</button>
                              <button type="button" class="btn btn--secondary btn--sm" (click)="resolving.set(null)">Cancel</button>
                            </div>
                          </div>
                        }
                      </div>
                      @if (r.status === 'open' && resolving() !== r._id) {
                        <div class="aff-item__side">
                          @if (r.type === 'payment') {
                            <button type="button" class="btn btn--primary btn--sm" (click)="startPayment(r)">Record payment</button>
                          } @else {
                            @if (couponById(r.couponId); as c) { <button type="button" class="btn btn--secondary btn--sm" (click)="editing.set(c._id)">Edit coupon</button> }
                          }
                          <button type="button" class="btn btn--secondary btn--sm" (click)="resolving.set(r._id); resolveNote = ''">{{ r.type === 'payment' ? 'Decline' : 'Resolve' }}</button>
                        </div>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="aff-empty">No requests. Renewal, coupon change and payment requests from this affiliate appear here.</p>
              }
            </section>
          }

          @case ('payments') {
            <section class="aff-panel" aria-labelledby="ad-pay">
              <div class="aff-panel__head">
                <h2 id="ad-pay">Payments</h2>
                @if (!payForm()) { <button type="button" class="btn btn--primary btn--sm" (click)="startPayment(null)" [disabled]="bal.owed <= 0">Record payment</button> }
              </div>
              <p class="aff-hint">Record each transfer after you send it. The affiliate confirms receipt from their dashboard, and the history below is kept as a record for both sides.</p>

              @if (payForm()) {
                <div class="aff-inline">
                  @if (pay.requestId) { <p class="aff-hint">For their payment request of {{ money(requestAmount()) }}.</p> }
                  <div class="form-row">
                    <div class="form-group">
                      <label class="form-label" for="pay-amt">Amount (owed {{ money(bal.owed) }})</label>
                      <input id="pay-amt" class="form-control" type="number" min="0.01" step="0.01" [max]="bal.owed" [(ngModel)]="pay.amount" />
                    </div>
                    <div class="form-group">
                      <label class="form-label" for="pay-method">Method</label>
                      <select id="pay-method" class="form-control" [(ngModel)]="pay.method">
                        @for (m of methods; track m) { <option [value]="m">{{ methodLabel[m] }}</option> }
                      </select>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-group">
                      <label class="form-label" for="pay-ref">Reference {{ pay.method === 'bank_transfer' ? '' : '(optional)' }}</label>
                      <input id="pay-ref" class="form-control" [(ngModel)]="pay.reference" maxlength="120" placeholder="Bank transaction or receipt number" />
                    </div>
                    <div class="form-group">
                      <label class="form-label" for="pay-date">Paid on</label>
                      <input id="pay-date" class="form-control" type="date" [max]="maxDate" [(ngModel)]="pay.paidAt" />
                    </div>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="pay-note">Note <span class="text-muted">(optional)</span></label>
                    <textarea id="pay-note" class="form-control" rows="2" maxlength="500" [(ngModel)]="pay.note"></textarea>
                  </div>
                  <div class="aff-inline__actions">
                    <button type="button" class="btn btn--primary btn--sm" (click)="recordPayment()" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save payment' }}</button>
                    <button type="button" class="btn btn--secondary btn--sm" (click)="payForm.set(false)">Cancel</button>
                  </div>
                </div>
              }

              @if (b()!.payments.length) {
                <ul class="aff-list" [style.margin-top]="payForm() ? '1rem' : null">
                  @for (p of b()!.payments; track p._id) {
                    <li class="aff-item">
                      <div class="aff-item__main">
                        <div class="aff-item__title">
                          <span class="aff-amount">{{ money(p.amount) }}</span>
                          <span [class]="'badge ' + payBadge[p.status]">{{ payLabel[p.status] }}</span>
                        </div>
                        <div class="aff-item__sub">{{ methodLabel[p.method] }}@if (p.reference) { · ref {{ p.reference }} } · paid {{ p.paidAt | date:'mediumDate' }}</div>
                        <ol class="aff-events">
                          @for (e of p.events; track $index) {
                            <li class="aff-event">
                              <span class="aff-event__what">{{ eventLabel[e.action] }}</span> by {{ e.byName }} · {{ e.at | date:'medium' }}
                              @if (e.note) { <span class="aff-event__note">{{ e.note }}</span> }
                            </li>
                          }
                        </ol>
                        @if (acting()?.id === p._id) {
                          <div class="aff-inline">
                            <div class="form-group">
                              <label class="form-label" for="pa-note">{{ acting()!.kind === 'void' ? 'Why are you voiding this payment?' : 'Your reply to the affiliate' }}</label>
                              <textarea id="pa-note" class="form-control" rows="2" maxlength="500" [(ngModel)]="actNote"></textarea>
                            </div>
                            <div class="aff-inline__actions">
                              <button type="button" class="btn btn--sm" [class.btn--danger]="acting()!.kind === 'void'" [class.btn--primary]="acting()!.kind !== 'void'" (click)="act(p)" [disabled]="busy() || !actNote.trim()">
                                {{ acting()!.kind === 'void' ? 'Void payment' : 'Send reply' }}
                              </button>
                              <button type="button" class="btn btn--secondary btn--sm" (click)="acting.set(null)">Cancel</button>
                            </div>
                          </div>
                        }
                      </div>
                      @if (acting()?.id !== p._id && (p.status === 'disputed' || p.status === 'awaiting_confirmation')) {
                        <div class="aff-item__side">
                          @if (p.status === 'disputed') { <button type="button" class="btn btn--primary btn--sm" (click)="startAct(p, 'respond')">Respond</button> }
                          <button type="button" class="btn btn--secondary btn--sm" (click)="startAct(p, 'void')">Void</button>
                        </div>
                      }
                    </li>
                  }
                </ul>
              } @else if (!payForm()) {
                <p class="aff-empty">No payments recorded yet.</p>
              }
            </section>
          }

          @case ('commissions') {
            <section class="aff-panel" aria-label="Commissions">
              @if (b()!.commissions.length) {
                <div class="table-wrap">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Coupon</th><th>Customer</th><th>Sale</th><th>Commission</th><th></th></tr></thead>
                    <tbody>
                      @for (c of b()!.commissions; track c._id) {
                        <tr>
                          <td class="nowrap">{{ c.createdAt | date:'mediumDate' }}</td>
                          <td><code>{{ c.couponCode }}</code></td>
                          <td>{{ c.customerEmail }}</td>
                          <td class="nowrap">{{ money(c.saleAmount) }}</td>
                          <td class="nowrap">
                            @if (c.status === 'reversed') {
                              <s class="text-muted">{{ money(c.amount) }}</s>
                              <div class="text-muted small">Reversed: {{ c.reversedReason }}</div>
                            } @else { <strong>{{ money(c.amount) }}</strong> <span class="text-muted small">({{ rate(c.commissionType, c.commissionValue) }})</span> }
                          </td>
                          <td>
                            @if (c.status === 'earned') {
                              @if (reversing() === c._id) {
                                <div class="rev">
                                  <input class="form-control" [(ngModel)]="reverseReason" placeholder="Reason, e.g. refunded" maxlength="300" aria-label="Reason for reversing" />
                                  <button type="button" class="btn btn--danger btn--sm" (click)="reverse(c._id)" [disabled]="busy() || !reverseReason.trim()">Reverse</button>
                                  <button type="button" class="btn btn--secondary btn--sm" (click)="reversing.set(null)">Cancel</button>
                                </div>
                              } @else {
                                <button type="button" class="btn btn--secondary btn--sm" (click)="reversing.set(c._id); reverseReason = ''">Reverse</button>
                              }
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
                <p class="aff-hint" style="margin: .75rem 0 0">Reverse a commission only when the sale is refunded or turns out to be invalid. Reversed commissions stay in the history.</p>
              } @else {
                <p class="aff-empty">No sales with their coupon yet.</p>
              }
            </section>
          }

          @case ('profile') {
            <section class="aff-panel" aria-label="Profile">
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label" for="pf-name">Full name</label>
                  <input id="pf-name" class="form-control" [(ngModel)]="profile.fullName" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="pf-phone">Phone</label>
                  <input id="pf-phone" class="form-control" [(ngModel)]="profile.phone" />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label" for="pf-payout">How you pay them</label>
                <input id="pf-payout" class="form-control" [(ngModel)]="profile.payoutDetails" maxlength="300" placeholder="e.g. CBE, account ending 1234" />
                <span class="form-hint">A reminder for you. Don't store full account numbers here.</span>
              </div>
              <div class="form-group">
                <label class="form-label" for="pf-pass">New password <span class="text-muted">(leave empty to keep the current one)</span></label>
                <input id="pf-pass" class="form-control" type="password" autocomplete="new-password" [(ngModel)]="profile.password" />
              </div>
              <label class="form-check" style="margin-bottom: 1rem">
                <input type="checkbox" [(ngModel)]="profile.isActive" /> Account is active
              </label>
              @if (a.isActive && !profile.isActive) {
                <p class="aff-hint" style="margin-top: 0">Deactivating signs them out and turns off all their coupons. Their history and balance are kept.</p>
              }
              <div class="aff__actions">
                <button type="button" class="btn btn--primary" (click)="saveProfile()" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save profile' }}</button>
              </div>
            </section>
          }
        }
      }
    </div>
  `,
  styleUrls: ['../aff-shared.scss'],
  styles: [`
    .aff__head h1 { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
    .small { font-size: var(--fs-sm); }
    .rev { display: flex; gap: .4rem; flex-wrap: wrap; min-width: 240px; .form-control { flex: 1 1 140px; min-width: 0; } }
    .aff-coupon__facts .badge { align-self: center; }
  `],
})
export class AffiliateDetailComponent implements OnInit {
  private svc = inject(AffiliateService);
  private route = inject(ActivatedRoute);
  private id = this.route.snapshot.paramMap.get('id')!;

  b = signal<AffiliateBundle | null>(null);
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  notice = signal(history.state?.created ? 'Affiliate created. Share their email or username and password with them.' : '');
  tab = signal<Tab>('requests');
  editing = signal<string | null>(null);
  resolving = signal<string | null>(null);
  reversing = signal<string | null>(null);
  acting = signal<{ id: string; kind: 'void' | 'respond' } | null>(null);
  payForm = signal(false);

  resolveNote = '';
  reverseReason = '';
  actNote = '';
  maxDate = today();
  pay: PaymentInput = this.blankPayment();
  profile = { fullName: '', phone: '', payoutDetails: '', password: '', isActive: true };

  money = money;
  rate = rateLabel;
  stateLabel = COUPON_STATE_LABEL;
  stateBadge = COUPON_STATE_BADGE;
  payLabel = PAYMENT_STATUS_LABEL;
  payBadge = PAYMENT_STATUS_BADGE;
  methodLabel = PAYMENT_METHOD_LABEL;
  requestLabel = REQUEST_TYPE_LABEL;
  eventLabel = EVENT_LABEL;
  methods = Object.keys(PAYMENT_METHOD_LABEL) as AffiliatePayment['method'][];

  openRequests = computed(() => (this.b()?.requests ?? []).filter(r => r.status === 'open'));
  sortedRequests = computed(() => {
    const all = this.b()?.requests ?? [];
    return [...all.filter(r => r.status === 'open'), ...all.filter(r => r.status !== 'open')];
  });

  ngOnInit(): void { this.load(true); }

  private load(first = false): void {
    this.svc.get(this.id).subscribe({
      next: r => {
        const data = r.data!;
        this.b.set(data);
        const a = data.affiliate;
        this.profile = { fullName: a.fullName, phone: a.phone ?? '', payoutDetails: a.payoutDetails ?? '', password: '', isActive: a.isActive };
        if (first && !data.requests.some(q => q.status === 'open')) this.tab.set(data.payments.length ? 'payments' : 'commissions');
        this.loading.set(false);
      },
      error: e => { this.error.set(e?.error?.message || 'Could not load this affiliate.'); this.loading.set(false); },
    });
  }

  private done(message: string): void {
    this.busy.set(false);
    this.error.set('');
    this.notice.set(message);
    this.load();
  }
  private fail(e: any, fallback: string): void {
    this.busy.set(false);
    this.notice.set('');
    this.error.set(e?.error?.message || fallback);
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  suggestCode(): string {
    const first = (this.b()?.affiliate.fullName ?? '').split(/\s+/)[0].replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12);
    return first ? `${first}${new Date().getFullYear() % 100}` : '';
  }
  couponById(id: string | null): AffiliateCoupon | undefined { return id ? this.b()?.coupons.find(c => c._id === id) : undefined; }
  couponCode(id: string | null): string { return this.couponById(id)?.code ?? ''; }
  requestBadge(r: AffiliateRequest): string { return r.status === 'open' ? 'badge--warning' : r.status === 'done' ? 'badge--success' : 'badge--muted'; }
  requestAmount(): number { return this.b()?.requests.find(r => r._id === this.pay.requestId)?.amount ?? 0; }

  // ── Coupons ──
  createCoupon(input: CouponInput): void {
    this.busy.set(true);
    this.svc.createCoupon(this.id, input).subscribe({
      next: () => { this.editing.set(null); this.done(`Coupon ${input.code} created.`); },
      error: e => this.fail(e, 'Could not create the coupon.'),
    });
  }
  saveCoupon(c: AffiliateCoupon, input: CouponInput): void {
    this.busy.set(true);
    this.svc.updateCoupon(this.id, c._id, input).subscribe({
      next: () => { this.editing.set(null); this.done(`Coupon ${input.code} saved.`); },
      error: e => this.fail(e, 'Could not save the coupon.'),
    });
  }
  renew(c: AffiliateCoupon): void {
    const end = new Date(Date.now() + 90 * 86_400_000);
    end.setHours(23, 59, 59, 0);
    this.busy.set(true);
    this.svc.updateCoupon(this.id, c._id, { expiresAt: end.toISOString(), active: true }).subscribe({
      next: () => this.done(`${c.code} renewed until ${end.toLocaleDateString()}.`),
      error: e => this.fail(e, 'Could not renew the coupon.'),
    });
  }

  // ── Requests ──
  resolve(r: AffiliateRequest, status: 'done' | 'declined'): void {
    this.busy.set(true);
    this.svc.resolveRequest(r._id, status, this.resolveNote.trim()).subscribe({
      next: () => { this.resolving.set(null); this.done(status === 'done' ? 'Request marked done.' : 'Request declined.'); },
      error: e => this.fail(e, 'Could not update the request.'),
    });
  }

  // ── Payments ──
  private blankPayment(): PaymentInput {
    return { amount: 0, method: 'bank_transfer', reference: '', paidAt: today(), note: '' };
  }
  startPayment(r: AffiliateRequest | null): void {
    const owed = this.b()?.balance.owed ?? 0;
    this.pay = { ...this.blankPayment(), amount: Math.min(r?.amount ?? owed, owed), ...(r ? { requestId: r._id } : {}) };
    this.payForm.set(true);
    this.tab.set('payments');
  }
  recordPayment(): void {
    const amount = Number(this.pay.amount);
    if (!(amount > 0)) { this.fail(null, 'Enter the amount you paid.'); return; }
    if (this.pay.method === 'bank_transfer' && !this.pay.reference.trim()) { this.fail(null, 'Add the bank reference so the affiliate can match the transfer.'); return; }
    this.busy.set(true);
    this.svc.recordPayment(this.id, { ...this.pay, amount, paidAt: new Date(`${this.pay.paidAt}T12:00:00`).toISOString() }).subscribe({
      next: () => { this.payForm.set(false); this.done(`Payment of ${money(amount)} recorded. The affiliate will be asked to confirm they received it.`); },
      error: e => this.fail(e, 'Could not record the payment.'),
    });
  }
  startAct(p: AffiliatePayment, kind: 'void' | 'respond'): void { this.acting.set({ id: p._id, kind }); this.actNote = ''; }
  act(p: AffiliatePayment): void {
    const kind = this.acting()!.kind;
    this.busy.set(true);
    const req = kind === 'void' ? this.svc.voidPayment(p._id, this.actNote.trim()) : this.svc.respondToDispute(p._id, this.actNote.trim());
    req.subscribe({
      next: () => { this.acting.set(null); this.done(kind === 'void' ? 'Payment voided. The amount is owed again.' : 'Reply sent. The payment is waiting for their confirmation again.'); },
      error: e => this.fail(e, 'Could not update the payment.'),
    });
  }

  // ── Commissions ──
  reverse(commissionId: string): void {
    this.busy.set(true);
    this.svc.reverseCommission(commissionId, this.reverseReason.trim()).subscribe({
      next: () => { this.reversing.set(null); this.done('Commission reversed.'); },
      error: e => this.fail(e, 'Could not reverse the commission.'),
    });
  }

  // ── Profile ──
  saveProfile(): void {
    const p = this.profile;
    if (!p.fullName.trim()) { this.fail(null, 'Full name is required.'); return; }
    if (p.password && p.password.length < 8) { this.fail(null, 'The new password must be at least 8 characters.'); return; }
    this.busy.set(true);
    const { password, ...rest } = p;
    this.svc.update(this.id, { ...rest, ...(password ? { password } : {}) }).subscribe({
      next: () => this.done('Profile saved.'),
      error: e => this.fail(e, 'Could not save the profile.'),
    });
  }
}
