import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AffiliateCoupon } from '../../../core/models';
import { CouponInput } from '../../../core/services/affiliate.service';

const toDateInput = (d: string | Date | null | undefined) => {
  if (!d) return '';
  const x = new Date(d);
  return isNaN(x.getTime()) ? '' : new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Coupon fields for an affiliate: customer discount, affiliate commission and validity window. */
@Component({
  selector: 'app-coupon-editor',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="ce">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" [for]="uid + '-code'">Coupon code</label>
          <input class="form-control ce__code" [id]="uid + '-code'" [(ngModel)]="m.code" (ngModelChange)="m.code = ($event || '').toUpperCase()"
                 maxlength="30" placeholder="e.g. HELEN10" autocomplete="off" />
          <span class="form-hint">Letters, numbers, dashes. Customers type this at checkout.</span>
        </div>
        <div class="form-group">
          <label class="form-label" [for]="uid + '-max'">Usage limit <span class="opt">(optional)</span></label>
          <input class="form-control" type="number" min="1" step="1" [id]="uid + '-max'" [(ngModel)]="m.maxRedemptions" placeholder="No limit" />
        </div>
      </div>

      <div class="form-row">
        <fieldset class="ce__pair">
          <legend class="form-label">Customer discount</legend>
          <div class="ce__inputs">
            <input class="form-control" type="number" min="0" step="0.01" [(ngModel)]="m.discountValue" aria-label="Discount amount" />
            <select class="form-control" [(ngModel)]="m.discountType" aria-label="Discount type">
              <option value="percentage">% off</option>
              <option value="fixed">$ off</option>
            </select>
          </div>
        </fieldset>
        <fieldset class="ce__pair">
          <legend class="form-label">Affiliate commission</legend>
          <div class="ce__inputs">
            <input class="form-control" type="number" min="0" step="0.01" [(ngModel)]="m.commissionValue" aria-label="Commission amount" />
            <select class="form-control" [(ngModel)]="m.commissionType" aria-label="Commission type">
              <option value="percentage">% of sale</option>
              <option value="fixed">$ per order</option>
            </select>
          </div>
          <span class="form-hint">Worked out on what the customer actually pays, after the discount.</span>
        </fieldset>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label" [for]="uid + '-start'">Valid from</label>
          <input class="form-control" type="date" [id]="uid + '-start'" [(ngModel)]="m.startsAt" />
        </div>
        <div class="form-group">
          <label class="form-label" [for]="uid + '-end'">Valid until</label>
          <input class="form-control" type="date" [id]="uid + '-end'" [(ngModel)]="m.expiresAt" />
          <span class="form-hint">The coupon stops working after this day.</span>
        </div>
      </div>

      @if (coupon) {
        <label class="form-check ce__active"><input type="checkbox" [(ngModel)]="m.active" /> Coupon is turned on</label>
      }

      @if (showActions) {
        <div class="ce__actions">
          <button type="button" class="btn btn--primary btn--sm" (click)="submit()" [disabled]="busy">{{ busy ? 'Saving…' : (coupon ? 'Save coupon' : 'Create coupon') }}</button>
          <button type="button" class="btn btn--secondary btn--sm" (click)="cancel.emit()">Cancel</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .ce__pair { border: 0; margin: 0 0 1.1rem; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: .4rem; }
    .ce__inputs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .5rem; }
    .ce__code:not(:placeholder-shown) { text-transform: uppercase; font-weight: 600; letter-spacing: .04em; }
    .ce__active { margin-bottom: 1rem; }
    .ce__actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .opt { font-weight: 400; color: var(--muted); }
    @media (max-width: 640px) { .form-control { font-size: 16px; } }
  `],
})
export class CouponEditorComponent implements OnInit {
  @Input() coupon: AffiliateCoupon | null = null;
  @Input() suggestedCode = '';
  @Input() showActions = true;
  @Input() busy = false;
  @Output() save = new EventEmitter<CouponInput>();
  @Output() cancel = new EventEmitter<void>();

  private static seq = 0;
  uid = `ce${++CouponEditorComponent.seq}`;

  m = {
    code: '', discountType: 'percentage' as 'percentage' | 'fixed', discountValue: 10,
    commissionType: 'percentage' as 'percentage' | 'fixed', commissionValue: 10,
    startsAt: toDateInput(new Date()), expiresAt: toDateInput(new Date(Date.now() + 90 * 86_400_000)),
    maxRedemptions: null as number | null, active: true,
  };

  ngOnInit(): void {
    const c = this.coupon;
    if (c) {
      this.m = {
        code: c.code, discountType: c.discountType, discountValue: c.discountValue,
        commissionType: c.commissionType, commissionValue: c.commissionValue,
        startsAt: toDateInput(c.startsAt), expiresAt: toDateInput(c.expiresAt),
        maxRedemptions: c.maxRedemptions, active: c.active,
      };
    } else if (this.suggestedCode) {
      this.m.code = this.suggestedCode;
    }
  }

  /** Dates are whole days: valid from the start of the first day to the end of the last. */
  value(): CouponInput {
    const day = (d: string, end: boolean) => (d ? new Date(`${d}T${end ? '23:59:59' : '00:00:00'}`).toISOString() : '');
    return {
      code: this.m.code.trim().toUpperCase(),
      discountType: this.m.discountType, discountValue: Number(this.m.discountValue),
      commissionType: this.m.commissionType, commissionValue: Number(this.m.commissionValue),
      startsAt: day(this.m.startsAt, false), expiresAt: day(this.m.expiresAt, true),
      maxRedemptions: this.m.maxRedemptions ? Number(this.m.maxRedemptions) : null,
      ...(this.coupon ? { active: this.m.active } : {}),
    };
  }

  submit(): void { this.save.emit(this.value()); }
}
