import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Affiliate, AffiliateBundle, AffiliateCommission, AffiliateCoupon, AffiliateListItem,
  AffiliatePayment, AffiliateProduct, AffiliateRequest, ApiResponse, CommissionPayer,
} from '../models';

export interface CouponInput {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  commissionType: 'percentage' | 'fixed';
  commissionValue: number;
  startsAt: string;
  expiresAt: string;
  maxRedemptions: number | null;
  active?: boolean;
}

export interface PaymentInput {
  amount: number;
  method: AffiliatePayment['method'];
  reference: string;
  paidAt: string;
  note: string;
  requestId?: string;
}

@Injectable({ providedIn: 'root' })
export class AffiliateService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/affiliates`;

  // ── Admin ──
  list(): Observable<ApiResponse<AffiliateListItem[]>> {
    return this.http.get<ApiResponse<AffiliateListItem[]>>(this.base);
  }
  get(id: string): Observable<ApiResponse<AffiliateBundle>> {
    return this.http.get<ApiResponse<AffiliateBundle>>(`${this.base}/${id}`);
  }
  create(body: Partial<Affiliate> & { password: string; coupon?: CouponInput }): Observable<ApiResponse<Affiliate>> {
    return this.http.post<ApiResponse<Affiliate>>(this.base, body);
  }
  update(id: string, body: Partial<Affiliate> & { password?: string }): Observable<ApiResponse<Affiliate>> {
    return this.http.put<ApiResponse<Affiliate>>(`${this.base}/${id}`, body);
  }
  createCoupon(id: string, body: CouponInput): Observable<ApiResponse<AffiliateCoupon>> {
    return this.http.post<ApiResponse<AffiliateCoupon>>(`${this.base}/${id}/coupons`, body);
  }
  updateCoupon(id: string, couponId: string, body: Partial<CouponInput>): Observable<ApiResponse<AffiliateCoupon>> {
    return this.http.put<ApiResponse<AffiliateCoupon>>(`${this.base}/${id}/coupons/${couponId}`, body);
  }
  reverseCommission(commissionId: string, reason: string): Observable<ApiResponse<AffiliateCommission>> {
    return this.http.patch<ApiResponse<AffiliateCommission>>(`${this.base}/commissions/${commissionId}/reverse`, { reason });
  }
  recordPayment(id: string, body: PaymentInput): Observable<ApiResponse<AffiliatePayment>> {
    return this.http.post<ApiResponse<AffiliatePayment>>(`${this.base}/${id}/payments`, body);
  }
  voidPayment(paymentId: string, reason: string): Observable<ApiResponse<AffiliatePayment>> {
    return this.http.post<ApiResponse<AffiliatePayment>>(`${this.base}/payments/${paymentId}/void`, { reason });
  }
  respondToDispute(paymentId: string, note: string): Observable<ApiResponse<AffiliatePayment>> {
    return this.http.post<ApiResponse<AffiliatePayment>>(`${this.base}/payments/${paymentId}/respond`, { note });
  }
  resolveRequest(requestId: string, status: 'done' | 'declined', adminNote: string): Observable<ApiResponse<AffiliateRequest>> {
    return this.http.patch<ApiResponse<AffiliateRequest>>(`${this.base}/requests/${requestId}`, { status, adminNote });
  }

  // ── Publishers ──
  directory(): Observable<ApiResponse<{ affiliates: { _id: string; fullName: string }[]; commissionPayer: CommissionPayer | null }>> {
    return this.http.get<ApiResponse<{ affiliates: { _id: string; fullName: string }[]; commissionPayer: CommissionPayer | null }>>(`${this.base}/directory`);
  }

  // ── Affiliate (own data) ──
  me(): Observable<ApiResponse<AffiliateBundle>> {
    return this.http.get<ApiResponse<AffiliateBundle>>(`${this.base}/me`);
  }
  myProducts(): Observable<ApiResponse<AffiliateProduct[]>> {
    return this.http.get<ApiResponse<AffiliateProduct[]>>(`${this.base}/me/products`);
  }
  request(body: { type: AffiliateRequest['type']; message?: string; couponId?: string; amount?: number }): Observable<ApiResponse<AffiliateRequest>> {
    return this.http.post<ApiResponse<AffiliateRequest>>(`${this.base}/me/requests`, body);
  }
  confirmPayment(paymentId: string, note = ''): Observable<ApiResponse<AffiliatePayment>> {
    return this.http.post<ApiResponse<AffiliatePayment>>(`${this.base}/me/payments/${paymentId}/confirm`, { note });
  }
  disputePayment(paymentId: string, reason: string): Observable<ApiResponse<AffiliatePayment>> {
    return this.http.post<ApiResponse<AffiliatePayment>>(`${this.base}/me/payments/${paymentId}/dispute`, { reason });
  }
}

/** Shared display helpers for the admin and affiliate pages. */
export const money = (n: number | null | undefined) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n) || 0);

export const rateLabel = (type: 'percentage' | 'fixed', value: number) =>
  type === 'percentage' ? `${value}%` : money(value);

export const COUPON_STATE_LABEL: Record<string, string> = { active: 'Active', scheduled: 'Starts later', expired: 'Expired', off: 'Turned off' };
export const COUPON_STATE_BADGE: Record<string, string> = { active: 'badge--success', scheduled: 'badge--primary', expired: 'badge--warning', off: 'badge--muted' };
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  awaiting_confirmation: 'Waiting for confirmation', confirmed: 'Confirmed', disputed: 'Disputed', voided: 'Voided',
};
export const PAYMENT_STATUS_BADGE: Record<string, string> = {
  awaiting_confirmation: 'badge--primary', confirmed: 'badge--success', disputed: 'badge--danger', voided: 'badge--muted',
};
export const PAYMENT_METHOD_LABEL: Record<string, string> = { bank_transfer: 'Bank transfer', mobile_money: 'Mobile money', cash: 'Cash', other: 'Other' };
export const REQUEST_TYPE_LABEL: Record<string, string> = { renewal: 'Coupon renewal', coupon_change: 'Coupon change', payment: 'Payment' };
export const EVENT_LABEL: Record<string, string> = {
  recorded: 'Payment recorded', confirmed: 'Receipt confirmed', disputed: 'Disputed', responded: 'Admin responded', voided: 'Voided',
};
export const PAYER_LABEL: Record<string, string> = {
  publisher: 'You pay the commission from your earnings',
  dgh: 'DGH pays the commission',
  split: 'Shared in proportion to each side\'s share of the sale',
};
