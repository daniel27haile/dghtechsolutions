import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ResourceCardComponent }     from './resource-card.component';
import { ToastService }              from '../../../../core/services/toast.service';
import { Resource }                  from '../../../../core/models';

const mockPaidResource: Resource = {
  _id: 'res1',
  title: 'Paid Resource',
  description: 'A paid resource',
  category: 'Interview Questions',
  type: 'PDF',
  isPaid: true,
  price: 19.99,
  isPublished: true,
  isFeatured: false,
};

const mockFreeResource: Resource = {
  _id: 'res2',
  title: 'Free Resource',
  description: 'A free resource',
  category: 'Useful Resources',
  type: 'PDF',
  isPaid: false,
  price: 0,
  isPublished: true,
  isFeatured: false,
};

describe('ResourceCardComponent — cart button states', () => {
  let fixture: ComponentFixture<ResourceCardComponent>;
  let component: ResourceCardComponent;
  let toastSvc: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    toastSvc = jasmine.createSpyObj('ToastService', ['show']);

    await TestBed.configureTestingModule({
      imports: [ResourceCardComponent],
      providers: [{ provide: ToastService, useValue: toastSvc }],
    }).compileComponents();

    fixture   = TestBed.createComponent(ResourceCardComponent);
    component = fixture.componentInstance;
    component.resource = mockPaidResource;
  });

  // ── showPriceBlock ───────────────────────────────────────────────────────────
  it('shows price block for paid, unpurchased resource not in cart', () => {
    component.purchased = false;
    component.inCart    = false;
    expect(component.showPriceBlock).toBeTrue();
  });

  it('does not show price block when purchased', () => {
    component.purchased = true;
    expect(component.showPriceBlock).toBeFalse();
  });

  // ── accessBadgeLabel ────────────────────────────────────────────────────────
  it('shows "Purchased" badge when purchased', () => {
    component.purchased = true;
    expect(component.accessBadgeLabel).toBe('Purchased');
  });

  it('shows "In Cart" badge when inCart and not purchased', () => {
    component.purchased = false;
    component.inCart    = true;
    expect(component.accessBadgeLabel).toBe('In Cart');
  });

  it('shows null badge for paid resource not in cart and not purchased', () => {
    component.purchased = false;
    component.inCart    = false;
    expect(component.accessBadgeLabel).toBeNull();
  });

  it('shows "Free" badge for free resource not saved', () => {
    component.resource  = mockFreeResource;
    component.purchased = false;
    component.saved     = false;
    expect(component.accessBadgeLabel).toBe('Free');
  });

  it('shows "Saved" badge for free resource that is saved', () => {
    component.resource  = mockFreeResource;
    component.purchased = false;
    component.saved     = true;
    expect(component.accessBadgeLabel).toBe('Saved');
  });

  // ── addToCart output ─────────────────────────────────────────────────────────
  it('emits addToCart when Add to Cart is clicked and not already adding', () => {
    component.purchased = false;
    component.inCart    = false;
    component.adding    = false;
    fixture.detectChanges();

    const spy = spyOn(component.addToCart, 'emit');
    const btn = fixture.nativeElement.querySelector('.res-card__act--cart') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    expect(spy).toHaveBeenCalled();
  });

  it('does NOT emit addToCart when adding is true (button is disabled)', () => {
    component.purchased = false;
    component.inCart    = false;
    component.adding    = true;
    fixture.detectChanges();

    const spy = spyOn(component.addToCart, 'emit');
    const btn = fixture.nativeElement.querySelector('.res-card__act--cart') as HTMLButtonElement;
    // Button should be disabled
    expect(btn?.disabled).toBeTrue();
    // No click event fires on a disabled button
    expect(spy).not.toHaveBeenCalled();
  });

  it('shows "Adding…" text while adding is true', () => {
    component.purchased = false;
    component.inCart    = false;
    component.adding    = true;
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('.res-card__act--cart') as HTMLButtonElement;
    expect(btn?.textContent?.trim()).toBe('Adding…');
  });

  // ── goToCart output ──────────────────────────────────────────────────────────
  it('emits goToCart when Go to Cart button is clicked', () => {
    component.purchased = false;
    component.inCart    = true;
    component.adding    = false;
    fixture.detectChanges();

    const spy = spyOn(component.goToCart, 'emit');
    const btn = fixture.nativeElement.querySelector('.res-card__act--in-cart') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    expect(spy).toHaveBeenCalled();
  });

  it('does NOT emit addToCart when in cart (shows Go to Cart instead)', () => {
    component.purchased = false;
    component.inCart    = true;
    component.adding    = false;
    fixture.detectChanges();

    const addSpy  = spyOn(component.addToCart, 'emit');
    const cartBtn = fixture.nativeElement.querySelector('.res-card__act--cart');
    expect(cartBtn).toBeNull(); // Add to Cart button should not exist
    expect(addSpy).not.toHaveBeenCalled();
  });

  // ── Purchased — never shows Add to Cart or Go to Cart ───────────────────────
  it('does not show Add to Cart or Go to Cart for purchased resources', () => {
    component.purchased = true;
    component.inCart    = false;
    fixture.detectChanges();

    const addBtn  = fixture.nativeElement.querySelector('.res-card__act--cart');
    const cartBtn = fixture.nativeElement.querySelector('.res-card__act--in-cart');
    expect(addBtn).toBeNull();
    expect(cartBtn).toBeNull();
  });
});
