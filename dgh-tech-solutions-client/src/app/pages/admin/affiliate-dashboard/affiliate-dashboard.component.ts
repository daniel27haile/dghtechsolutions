import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AffiliateBundle, AffiliateCoupon, AffiliatePayment, AffiliateProduct, AffiliateRequest } from '../../../core/models';
import {
  AffiliateService, COUPON_STATE_BADGE, COUPON_STATE_LABEL, EVENT_LABEL, PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_BADGE, PAYMENT_STATUS_LABEL, REQUEST_TYPE_LABEL, money, rateLabel,
} from '../../../core/services/affiliate.service';

type Tab = 'products' | 'payments' | 'commissions' | 'requests';

/** The only page an affiliate can open: their coupons, earnings, payments and the items they may promote. */
@Component({
  selector: 'app-affiliate-dashboard',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="aff">
      @if (loading()) {
        <p class="text-muted">Loading…</p>
      } @else if (!b()) {
        <div class="alert alert--error" role="alert">{{ error() || 'Could not load your dashboard.' }}</div>
      } @else {
        @let bal = b()!.balance;
        <header class="aff__head">
          <div>
            <h1>Welcome, {{ firstName() }}</h1>
            <p>Share your coupon code. Customers get a discount and you earn a commission on every sale.</p>
          </div>
        </header>

        @if (notice()) { <div class="alert alert--success" role="status">{{ notice() }}</div> }
        @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

        @if (awaiting().length) {
          <div class="alert alert--warning" role="status">
            DGH recorded {{ awaiting().length === 1 ? 'a payment' : awaiting().length + ' payments' }} to you.
            Check your account, then confirm below.
            <button type="button" class="link-btn" (click)="tab.set('payments')">Review payments</button>
          </div>
        }

        <div class="aff-figs">
          <div class="aff-fig"><div class="aff-fig__label">Total earned</div><div class="aff-fig__value">{{ money(bal.earned) }}</div><div class="aff-fig__sub">{{ bal.salesCount }} {{ bal.salesCount === 1 ? 'sale' : 'sales' }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Received</div><div class="aff-fig__value">{{ money(bal.paid) }}</div><div class="aff-fig__sub">Payments you confirmed</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Waiting for you</div><div class="aff-fig__value">{{ money(bal.pending) }}</div><div class="aff-fig__sub">Sent, not yet confirmed</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Available to request</div><div class="aff-fig__value">{{ money(bal.available) }}</div>@if (bal.requested) { <div class="aff-fig__sub">{{ money(bal.requested) }} already requested</div> }</div>
        </div>

        <!-- Coupons -->
        <section class="aff-panel" aria-labelledby="my-coupons">
          <div class="aff-panel__head"><h2 id="my-coupons">Your coupon</h2></div>
          @for (c of b()!.coupons; track c._id) {
            <div class="aff-coupon">
              <div class="aff-coupon__code">{{ c.code }}</div>
              <div class="aff-coupon__facts">
                <span [class]="'badge ' + stateBadge[c.state]">{{ stateLabel[c.state] }}</span>
                <span>Customer saves <strong>{{ rate(c.discountType, c.discountValue) }}</strong></span>
                <span>You earn <strong>{{ c.commissionType === 'percentage' ? c.commissionValue + '% of each sale' : money(c.commissionValue) + ' per order' }}</strong></span>
                <span>Valid {{ c.startsAt | date:'mediumDate' }} – {{ c.expiresAt | date:'mediumDate' }}</span>
                <span>Used <strong>{{ c.redemptionCount }}</strong>@if (c.maxRedemptions) { of {{ c.maxRedemptions }} } times</span>
              </div>
              <div class="aff-coupon__actions">
                <button type="button" class="btn btn--secondary btn--sm" (click)="copy(c.code)">{{ copied() === c.code ? 'Copied' : 'Copy code' }}</button>
                @if (!openFor(c._id)) {
                  <button type="button" class="btn btn--secondary btn--sm" (click)="startCouponRequest(c, (c.state === 'expired' || expiringSoon(c)) ? 'renewal' : 'coupon_change')">Request a change</button>
                }
              </div>
            </div>
            @if (openFor(c._id); as r) {
              <p class="aff-hint coupon-note">{{ requestLabel[r.type] }} requested on {{ r.createdAt | date:'mediumDate' }}. DGH will get back to you.</p>
            }
            @if (couponReq()?.couponId === c._id) {
              <div class="aff-inline">
                <div class="form-group">
                  <label class="form-label" for="cr-type">What do you need?</label>
                  <select id="cr-type" class="form-control" [(ngModel)]="couponReqType">
                    <option value="renewal">Renew the coupon (extend the end date)</option>
                    <option value="coupon_change">Change something else</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="cr-msg">Message {{ couponReqType === 'renewal' ? '(optional)' : '' }}</label>
                  <textarea id="cr-msg" class="form-control" rows="3" maxlength="1000" [(ngModel)]="couponReqMessage"
                            [placeholder]="couponReqType === 'renewal' ? 'Anything DGH should know' : 'e.g. a higher discount for a school group'"></textarea>
                </div>
                <div class="aff-inline__actions">
                  <button type="button" class="btn btn--primary btn--sm" (click)="sendCouponRequest()" [disabled]="busy()">Send request</button>
                  <button type="button" class="btn btn--secondary btn--sm" (click)="couponReq.set(null)">Cancel</button>
                </div>
              </div>
            }
          } @empty {
            <p class="aff-empty">You don't have a coupon yet. DGH will set one up for you.</p>
          }
        </section>

        <div class="aff-tabs" role="tablist">
          <button type="button" role="tab" [class.is-active]="tab() === 'products'" [attr.aria-selected]="tab() === 'products'" (click)="tab.set('products')">What to promote <span>{{ products().length }}</span></button>
          <button type="button" role="tab" [class.is-active]="tab() === 'payments'" [attr.aria-selected]="tab() === 'payments'" (click)="tab.set('payments')">Payments @if (awaiting().length) { <span>{{ awaiting().length }}</span> }</button>
          <button type="button" role="tab" [class.is-active]="tab() === 'commissions'" [attr.aria-selected]="tab() === 'commissions'" (click)="tab.set('commissions')">Sales <span>{{ b()!.commissions.length }}</span></button>
          <button type="button" role="tab" [class.is-active]="tab() === 'requests'" [attr.aria-selected]="tab() === 'requests'" (click)="tab.set('requests')">My requests</button>
        </div>

        @switch (tab()) {
          @case ('products') {
            <section class="aff-panel" aria-label="What to promote">
              <p class="aff-hint" style="margin-top: 0">Your coupon works on these. Share the link together with your code.</p>
              @if (products().length) {
                <ul class="prod-grid">
                  @for (p of products(); track p._id) {
                    <li class="prod">
                      @if (p.thumbnailUrl) { <img class="prod__img" [src]="p.thumbnailUrl" alt="" loading="lazy" /> } @else { <div class="prod__img prod__img--blank" aria-hidden="true"></div> }
                      <div class="prod__body">
                        <div class="prod__title">{{ p.title }}</div>
                        <div class="prod__sub">{{ p.by }} · {{ p.price ? money(p.price) : 'Free' }}</div>
                        <div class="prod__actions">
                          <button type="button" class="btn btn--secondary btn--sm" (click)="copyLink(p)">{{ copied() === p._id ? 'Link copied' : 'Copy link' }}</button>
                          <a class="btn btn--ghost btn--sm" [href]="p.path" target="_blank" rel="noopener">View</a>
                        </div>
                      </div>
                    </li>
                  }
                </ul>
              } @else {
                <p class="aff-empty">Nothing to promote right now.</p>
              }
              <p class="aff-hint" style="margin: 1rem 0 0">Courses, premium features and full My Learning access will be added here when they can be bought with a coupon.</p>
            </section>
          }

          @case ('payments') {
            <section class="aff-panel" aria-labelledby="my-pay">
              <div class="aff-panel__head">
                <h2 id="my-pay">Payments</h2>
                @if (!payReq() && !openPaymentRequest()) {
                  <button type="button" class="btn btn--primary btn--sm" (click)="startPaymentRequest()" [disabled]="bal.available <= 0">Request payment</button>
                }
              </div>
              @if (openPaymentRequest(); as r) {
                <p class="aff-hint">You asked for {{ money(r.amount) }} on {{ r.createdAt | date:'mediumDate' }}. DGH will record the transfer here when it's sent.</p>
              } @else if (bal.available <= 0 && !payReq()) {
                <p class="aff-hint">Nothing to request right now. Your earnings appear here after customers use your coupon.</p>
              }
              @if (payReq()) {
                <div class="aff-inline">
                  <div class="form-group">
                    <label class="form-label" for="pr-amt">Amount (up to {{ money(bal.available) }})</label>
                    <input id="pr-amt" class="form-control" type="number" min="0.01" step="0.01" [max]="bal.available" [(ngModel)]="payAmount" />
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="pr-msg">Message <span class="text-muted">(optional)</span></label>
                    <textarea id="pr-msg" class="form-control" rows="2" maxlength="1000" [(ngModel)]="payMessage" placeholder="e.g. please send to my usual account"></textarea>
                  </div>
                  <div class="aff-inline__actions">
                    <button type="button" class="btn btn--primary btn--sm" (click)="sendPaymentRequest()" [disabled]="busy()">Send request</button>
                    <button type="button" class="btn btn--secondary btn--sm" (click)="payReq.set(false)">Cancel</button>
                  </div>
                </div>
              }

              @if (b()!.payments.length) {
                <ul class="aff-list" style="margin-top: 1rem">
                  @for (p of b()!.payments; track p._id) {
                    <li class="aff-item">
                      <div class="aff-item__main">
                        <div class="aff-item__title">
                          <span class="aff-amount">{{ money(p.amount) }}</span>
                          <span [class]="'badge ' + payBadge[p.status]">{{ p.status === 'awaiting_confirmation' ? 'Please confirm' : payLabel[p.status] }}</span>
                        </div>
                        <div class="aff-item__sub">{{ methodLabel[p.method] }}@if (p.reference) { · ref {{ p.reference }} } · sent {{ p.paidAt | date:'mediumDate' }}</div>
                        <ol class="aff-events">
                          @for (e of p.events; track $index) {
                            <li class="aff-event">
                              <span class="aff-event__what">{{ eventLabel[e.action] }}</span> by {{ e.byRole === 'affiliate' ? 'you' : e.byName }} · {{ e.at | date:'medium' }}
                              @if (e.note) { <span class="aff-event__note">{{ e.note }}</span> }
                            </li>
                          }
                        </ol>
                        @if (disputing() === p._id) {
                          <div class="aff-inline">
                            <div class="form-group">
                              <label class="form-label" for="dp-reason">What's wrong with this payment?</label>
                              <textarea id="dp-reason" class="form-control" rows="3" maxlength="1000" [(ngModel)]="disputeReason" placeholder="e.g. I haven't received it, or the amount is different"></textarea>
                            </div>
                            <div class="aff-inline__actions">
                              <button type="button" class="btn btn--danger btn--sm" (click)="dispute(p)" [disabled]="busy() || !disputeReason.trim()">Send dispute</button>
                              <button type="button" class="btn btn--secondary btn--sm" (click)="disputing.set(null)">Cancel</button>
                            </div>
                          </div>
                        }
                      </div>
                      @if (p.status === 'awaiting_confirmation' && disputing() !== p._id) {
                        <div class="aff-item__side">
                          <button type="button" class="btn btn--primary btn--sm" (click)="confirm(p)" [disabled]="busy()">I received it</button>
                          <button type="button" class="btn btn--secondary btn--sm" (click)="disputing.set(p._id); disputeReason = ''">Report a problem</button>
                        </div>
                      }
                    </li>
                  }
                </ul>
              } @else if (!payReq()) {
                <p class="aff-empty">No payments yet.</p>
              }
            </section>
          }

          @case ('commissions') {
            <section class="aff-panel" aria-label="Sales">
              @if (b()!.commissions.length) {
                <div class="table-wrap">
                  <table class="data-table">
                    <thead><tr><th>Date</th><th>Coupon</th><th>Sale</th><th>Your commission</th></tr></thead>
                    <tbody>
                      @for (c of b()!.commissions; track c._id) {
                        <tr>
                          <td class="nowrap">{{ c.createdAt | date:'mediumDate' }}</td>
                          <td><code>{{ c.couponCode }}</code></td>
                          <td class="nowrap">{{ money(c.saleAmount) }}</td>
                          <td class="nowrap">
                            @if (c.status === 'reversed') {
                              <s class="text-muted">{{ money(c.amount) }}</s> <span class="text-muted small">Reversed: {{ c.reversedReason }}</span>
                            } @else { <strong>{{ money(c.amount) }}</strong> }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="aff-empty">No sales yet. Each purchase made with your coupon appears here.</p>
              }
            </section>
          }

          @case ('requests') {
            <section class="aff-panel" aria-label="My requests">
              @if (b()!.requests.length) {
                <ul class="aff-list">
                  @for (r of b()!.requests; track r._id) {
                    <li class="aff-item">
                      <div class="aff-item__main">
                        <div class="aff-item__title">
                          {{ requestLabel[r.type] }}@if (r.amount) { · {{ money(r.amount) }} }
                          <span [class]="'badge ' + (r.status === 'open' ? 'badge--warning' : r.status === 'done' ? 'badge--success' : 'badge--muted')">{{ r.status === 'open' ? 'Waiting' : r.status === 'done' ? 'Done' : 'Declined' }}</span>
                        </div>
                        <div class="aff-item__sub">Sent {{ r.createdAt | date:'mediumDate' }}</div>
                        @if (r.message) { <div class="aff-item__note">{{ r.message }}</div> }
                        @if (r.adminNote) { <div class="aff-item__note"><strong>DGH:</strong> {{ r.adminNote }}</div> }
                      </div>
                    </li>
                  }
                </ul>
              } @else {
                <p class="aff-empty">No requests yet.</p>
              }
            </section>
          }
        }
      }
    </div>
  `,
  styleUrls: ['../affiliates/aff-shared.scss'],
  styles: [`
    .small { font-size: var(--fs-sm); }
    .coupon-note { margin: .5rem 0 0; }
    .link-btn { background: none; border: 0; padding: 0; margin-left: .35rem; font: inherit; font-weight: 600; color: inherit; text-decoration: underline; cursor: pointer; }
    .prod-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1rem; }
    .prod { border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; display: flex; flex-direction: column; background: var(--surface); }
    .prod__img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; display: block; background: var(--surface-2); }
    .prod__body { padding: .85rem 1rem 1rem; display: flex; flex-direction: column; gap: .3rem; flex: 1; }
    .prod__title { font-weight: var(--fw-semibold); color: var(--ink); line-height: var(--lh-snug); }
    .prod__sub { font-size: var(--fs-sm); color: var(--muted); }
    .prod__actions { margin-top: auto; padding-top: .5rem; display: flex; gap: .5rem; flex-wrap: wrap; }
    @media (max-width: 640px) { .prod-grid { grid-template-columns: 1fr; } }
  `],
})
export class AffiliateDashboardComponent implements OnInit {
  private svc = inject(AffiliateService);

  b = signal<AffiliateBundle | null>(null);
  products = signal<AffiliateProduct[]>([]);
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  notice = signal('');
  copied = signal('');
  tab = signal<Tab>('products');
  couponReq = signal<{ couponId: string } | null>(null);
  payReq = signal(false);
  disputing = signal<string | null>(null);

  couponReqType: 'renewal' | 'coupon_change' = 'renewal';
  couponReqMessage = '';
  payAmount = 0;
  payMessage = '';
  disputeReason = '';

  money = money;
  rate = rateLabel;
  stateLabel = COUPON_STATE_LABEL;
  stateBadge = COUPON_STATE_BADGE;
  payLabel = PAYMENT_STATUS_LABEL;
  payBadge = PAYMENT_STATUS_BADGE;
  methodLabel = PAYMENT_METHOD_LABEL;
  requestLabel = REQUEST_TYPE_LABEL;
  eventLabel = EVENT_LABEL;

  firstName = computed(() => (this.b()?.affiliate.fullName ?? '').split(/\s+/)[0]);
  awaiting = computed(() => (this.b()?.payments ?? []).filter(p => p.status === 'awaiting_confirmation'));
  openPaymentRequest = computed(() => (this.b()?.requests ?? []).find(r => r.type === 'payment' && r.status === 'open'));
  private primaryCode = computed(() => {
    const cs = this.b()?.coupons ?? [];
    return (cs.find(c => c.state === 'active') ?? cs[0])?.code ?? '';
  });

  ngOnInit(): void {
    this.load(true);
    this.svc.myProducts().subscribe({ next: r => this.products.set(r.data ?? []), error: () => this.products.set([]) });
  }

  private load(first = false): void {
    this.svc.me().subscribe({
      next: r => {
        this.b.set(r.data!);
        if (first && r.data!.payments.some(p => p.status === 'awaiting_confirmation')) this.tab.set('payments');
        this.loading.set(false);
      },
      error: e => { this.error.set(e?.error?.message || 'Could not load your dashboard.'); this.loading.set(false); },
    });
  }
  private done(message: string): void { this.busy.set(false); this.error.set(''); this.notice.set(message); this.load(); }
  private fail(e: any, fallback: string): void { this.busy.set(false); this.notice.set(''); this.error.set(e?.error?.message || fallback); }

  openFor(couponId: string): AffiliateRequest | undefined {
    return this.b()?.requests.find(r => r.couponId === couponId && r.status === 'open' && r.type !== 'payment');
  }
  expiringSoon(c: AffiliateCoupon): boolean {
    return !!c.expiresAt && new Date(c.expiresAt).getTime() - Date.now() < 14 * 86_400_000;
  }

  private writeClipboard(text: string, key: string): void {
    const ok = () => { this.copied.set(key); setTimeout(() => this.copied() === key && this.copied.set(''), 2000); };
    navigator.clipboard?.writeText(text).then(ok, () => this.fail(null, 'Could not copy. Select the text and copy it instead.'))
      ?? this.fail(null, 'Copying is not available in this browser.');
  }
  copy(code: string): void { this.writeClipboard(code, code); }
  copyLink(p: AffiliateProduct): void {
    const url = new URL(p.path, location.origin).toString();
    const code = this.primaryCode();
    this.writeClipboard(code ? `${p.title}: ${url} (use code ${code} for a discount)` : url, p._id);
  }

  startCouponRequest(c: AffiliateCoupon, type: 'renewal' | 'coupon_change'): void {
    this.couponReqType = type;
    this.couponReqMessage = '';
    this.couponReq.set({ couponId: c._id });
  }
  sendCouponRequest(): void {
    const couponId = this.couponReq()!.couponId;
    if (this.couponReqType === 'coupon_change' && !this.couponReqMessage.trim()) { this.fail(null, 'Tell DGH what you would like changed.'); return; }
    this.busy.set(true);
    this.svc.request({ type: this.couponReqType, couponId, message: this.couponReqMessage.trim() }).subscribe({
      next: () => { this.couponReq.set(null); this.done('Request sent. DGH will review it.'); },
      error: e => this.fail(e, 'Could not send the request.'),
    });
  }

  startPaymentRequest(): void {
    this.payAmount = this.b()?.balance.available ?? 0;
    this.payMessage = '';
    this.payReq.set(true);
  }
  sendPaymentRequest(): void {
    const amount = Number(this.payAmount);
    if (!(amount > 0)) { this.fail(null, 'Enter the amount you would like to be paid.'); return; }
    this.busy.set(true);
    this.svc.request({ type: 'payment', amount, message: this.payMessage.trim() }).subscribe({
      next: () => { this.payReq.set(false); this.done(`Payment request for ${money(amount)} sent.`); },
      error: e => this.fail(e, 'Could not send the request.'),
    });
  }

  confirm(p: AffiliatePayment): void {
    this.busy.set(true);
    this.svc.confirmPayment(p._id).subscribe({
      next: () => this.done(`Thanks. You confirmed receiving ${money(p.amount)}.`),
      error: e => this.fail(e, 'Could not confirm the payment.'),
    });
  }
  dispute(p: AffiliatePayment): void {
    this.busy.set(true);
    this.svc.disputePayment(p._id, this.disputeReason.trim()).subscribe({
      next: () => { this.disputing.set(null); this.done('Problem reported. DGH will look into it and reply here.'); },
      error: e => this.fail(e, 'Could not report the problem.'),
    });
  }
}
