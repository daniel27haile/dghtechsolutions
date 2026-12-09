import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AffiliateListItem } from '../../../core/models';
import { AffiliateService, COUPON_STATE_BADGE, COUPON_STATE_LABEL, money } from '../../../core/services/affiliate.service';

@Component({
  selector: 'app-affiliates',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="aff">
      <header class="aff__head">
        <div>
          <h1>Affiliates</h1>
          <p>People who promote DGH with their own coupon code and earn a commission on each sale.</p>
        </div>
        <a routerLink="/admin/affiliates/new" class="btn btn--primary">+ New affiliate</a>
      </header>

      @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

      @if (!loading() && items().length) {
        <div class="aff-figs">
          <div class="aff-fig"><div class="aff-fig__label">Active affiliates</div><div class="aff-fig__value">{{ activeCount() }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Commission earned</div><div class="aff-fig__value">{{ money(totals().earned) }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Owed to affiliates</div><div class="aff-fig__value">{{ money(totals().owed) }}</div></div>
          <div class="aff-fig"><div class="aff-fig__label">Open requests</div><div class="aff-fig__value">{{ totals().requests }}</div></div>
        </div>
      }

      @if (loading()) {
        <p class="text-muted">Loading…</p>
      } @else if (!items().length) {
        <div class="aff-panel"><p class="aff-empty">No affiliates yet. Create an account for each person you approve, then share their login with them.</p></div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Affiliate</th><th>Coupon</th><th>Sales</th><th>Earned</th><th>Owed</th><th>Requests</th><th></th></tr>
            </thead>
            <tbody>
              @for (a of items(); track a._id) {
                <tr>
                  <td>
                    <a [routerLink]="['/admin/affiliates', a._id]" class="aff-name">{{ a.fullName }}</a>
                    <div class="text-muted small">{{ a.email }}</div>
                    @if (!a.isActive) { <span class="badge badge--muted">Deactivated</span> }
                  </td>
                  <td>
                    @if (a.coupon) {
                      <code class="code">{{ a.coupon.code }}</code>
                      <div><span [class]="'badge ' + stateBadge[a.coupon.state]">{{ stateLabel[a.coupon.state] }}</span></div>
                      @if (a.coupon.expiresAt) { <div class="text-muted small">until {{ a.coupon.expiresAt | date:'mediumDate' }}</div> }
                    } @else { <span class="text-muted">No coupon</span> }
                  </td>
                  <td class="nowrap">{{ a.balance.salesCount }}</td>
                  <td class="nowrap">{{ money(a.balance.earned) }}</td>
                  <td class="nowrap"><strong>{{ money(a.balance.owed) }}</strong></td>
                  <td>@if (a.openRequests) { <span class="badge badge--warning">{{ a.openRequests }} open</span> } @else { <span class="text-muted">—</span> }</td>
                  <td><a [routerLink]="['/admin/affiliates', a._id]" class="btn btn--secondary btn--sm">Open</a></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styleUrls: ['./aff-shared.scss'],
  styles: [`
    .aff-name { font-weight: var(--fw-semibold); color: var(--ink); &:hover { color: var(--brand); text-decoration: underline; } }
    .small { font-size: var(--fs-sm); }
    .code { font-family: var(--font-mono, ui-monospace, monospace); font-weight: 700; color: var(--ink); }
  `],
})
export class AffiliatesComponent implements OnInit {
  private svc = inject(AffiliateService);
  items = signal<AffiliateListItem[]>([]);
  loading = signal(true);
  error = signal('');
  money = money;
  stateLabel = COUPON_STATE_LABEL;
  stateBadge = COUPON_STATE_BADGE;

  activeCount = computed(() => this.items().filter(a => a.isActive).length);
  totals = computed(() => this.items().reduce((t, a) => ({
    earned: t.earned + a.balance.earned, owed: t.owed + a.balance.owed, requests: t.requests + a.openRequests,
  }), { earned: 0, owed: 0, requests: 0 }));

  ngOnInit(): void {
    this.svc.list().subscribe({
      next: r => { this.items.set(r.data ?? []); this.loading.set(false); },
      error: e => { this.error.set(e?.error?.message || 'Could not load affiliates.'); this.loading.set(false); },
    });
  }
}
