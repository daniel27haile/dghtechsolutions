import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { signal } from '@angular/core';

import { ResourcesComponent } from './resources.component';
import { ResourceService }   from '../../../core/services/resource.service';
import { PaymentService }    from '../../../core/services/payment.service';
import { UserAuthService }   from '../../../core/services/user-auth.service';
import { CartService }       from '../../../core/services/cart.service';
import { ToastService }      from '../../../core/services/toast.service';
import { Resource }          from '../../../core/models';

const mockResource: Resource = {
  _id: 'res1',
  title: 'Test Resource',
  description: 'Test',
  category: 'Interview Questions',
  type: 'PDF',
  isPaid: true,
  price: 9.99,
  isPublished: true,
  isFeatured: false,
};

function makeCartData(items: string[] = []) {
  return {
    items: items.map(id => ({ resourceId: id, title: '', price: 0 })),
    couponCode: null,
    couponDiscount: 0,
    subtotal: 0,
    total: 0,
    itemCount: items.length,
  };
}

describe('ResourcesComponent — add-to-cart flow', () => {
  let fixture: ComponentFixture<ResourcesComponent>;
  let component: ResourcesComponent;

  let resourceSvc: jasmine.SpyObj<ResourceService>;
  let paymentSvc: jasmine.SpyObj<PaymentService>;
  let userAuthSvc: jasmine.SpyObj<UserAuthService>;
  let cartSvc: jasmine.SpyObj<CartService>;
  let toastSvc: jasmine.SpyObj<ToastService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    resourceSvc  = jasmine.createSpyObj('ResourceService', ['getPublished']);
    paymentSvc   = jasmine.createSpyObj('PaymentService', ['getMyLibrary']);
    userAuthSvc  = jasmine.createSpyObj('UserAuthService', ['isLoggedIn']);
    cartSvc      = jasmine.createSpyObj('CartService', [
      'addItem', 'addToGuestCart', 'isInCart', 'load', 'openDrawer',
    ], {
      cart: signal(makeCartData()),
      guestItems: signal([]),
      totalItemCount: signal(0),
      open: signal(false),
    });
    toastSvc     = jasmine.createSpyObj('ToastService', ['show']);
    router       = jasmine.createSpyObj('Router', ['navigate']);

    resourceSvc.getPublished.and.returnValue(
      of({ success: true, data: [mockResource] })
    );
    userAuthSvc.isLoggedIn.and.returnValue(false); // guest by default
    cartSvc.isInCart.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [ResourcesComponent],
      providers: [
        { provide: ResourceService,  useValue: resourceSvc },
        { provide: PaymentService,   useValue: paymentSvc },
        { provide: UserAuthService,  useValue: userAuthSvc },
        { provide: CartService,      useValue: cartSvc },
        { provide: ToastService,     useValue: toastSvc },
        { provide: Router,           useValue: router },
      ],
    }).compileComponents();

    fixture   = TestBed.createComponent(ResourcesComponent);
    component = fixture.componentInstance;
  });

  // ── 1. Clicking Add to Cart calls the API (authenticated user) ──────────────
  it('should call cartSvc.addItem when authenticated user adds to cart', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(of({ success: true, data: makeCartData(['res1']) }));
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(cartSvc.addItem).toHaveBeenCalledWith('res1');
  }));

  // ── 2. Add to Cart does NOT navigate to /cart ────────────────────────────────
  it('should NOT navigate to /cart after adding to cart', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(of({ success: true, data: makeCartData(['res1']) }));
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(router.navigate).not.toHaveBeenCalledWith(['/cart']);
    expect(router.navigate).not.toHaveBeenCalledWith(jasmine.arrayContaining(['/cart']));
  }));

  // ── 3. Add to Cart does NOT open the cart drawer automatically ───────────────
  it('should NOT open cart drawer after adding to cart', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(of({ success: true, data: makeCartData(['res1']) }));
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(cartSvc.openDrawer).not.toHaveBeenCalled();
  }));

  // ── 4. Success toast is shown ────────────────────────────────────────────────
  it('should show a success toast after adding to cart', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(of({ success: true, data: makeCartData(['res1']) }));
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(toastSvc.show).toHaveBeenCalled();
    const msg: string = toastSvc.show.calls.mostRecent().args[0] as string;
    expect(msg.toLowerCase()).toContain('cart');
  }));

  // ── 5. addingIds set during in-flight request, cleared after ────────────────
  it('should track addingIds while the request is in flight', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    // Use a cold observable that we control
    let resolve!: (v: unknown) => void;
    const pending = new Promise(r => (resolve = r));
    cartSvc.addItem.and.returnValue(
      new Observable<any>((obs: { next: (v: unknown) => void; complete: () => void }) => {
        pending.then(() => { obs.next({ success: true, data: makeCartData(['res1']) }); obs.complete(); });
      })
    );
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    // While in flight, addingIds should contain 'res1'
    expect(component.addingIds().has('res1')).toBeTrue();

    resolve(null);
    tick();

    // After complete, addingIds should be cleared
    expect(component.addingIds().has('res1')).toBeFalse();
  }));

  // ── 6. Double-click prevention ───────────────────────────────────────────────
  it('should not call addItem twice on rapid double-click', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(of({ success: true, data: makeCartData(['res1']) }));
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    // Manually set addingIds to simulate an in-flight request
    component.addingIds.set(new Set(['res1']));
    component.addResourceToCart(mockResource);
    tick();

    // addItem should NOT have been called (guard kicked in)
    expect(cartSvc.addItem).not.toHaveBeenCalled();
  }));

  // ── 7. RESOURCE_ALREADY_OWNED: updates purchasedIds, no error toast ──────────
  it('should silently update purchasedIds on RESOURCE_ALREADY_OWNED', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(
      throwError(() => ({ error: { errorCode: 'RESOURCE_ALREADY_OWNED' } }))
    );
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(component.purchasedIds().has('res1')).toBeTrue();
    expect(toastSvc.show).not.toHaveBeenCalledWith(jasmine.anything(), 'error');
  }));

  // ── 8. RESOURCE_ALREADY_IN_CART: syncs cart, no error toast ─────────────────
  it('should call cartSvc.load() on RESOURCE_ALREADY_IN_CART', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(
      throwError(() => ({ error: { errorCode: 'RESOURCE_ALREADY_IN_CART' } }))
    );
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(cartSvc.load).toHaveBeenCalled();
    expect(toastSvc.show).not.toHaveBeenCalledWith(jasmine.anything(), 'error');
  }));

  // ── 9. General error shows user-friendly message ─────────────────────────────
  it('should show a user-friendly error toast on generic failure', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(true);
    cartSvc.addItem.and.returnValue(
      throwError(() => ({ error: { message: 'Server Error' } }))
    );
    paymentSvc.getMyLibrary.and.returnValue(of({ success: true, data: { purchased: [], savedFree: [] } }));

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(toastSvc.show).toHaveBeenCalledWith(jasmine.anything(), 'error');
  }));

  // ── 10. Guest user stays on page and does NOT open drawer ───────────────────
  it('should add to guest cart without opening drawer for unauthenticated users', fakeAsync(() => {
    userAuthSvc.isLoggedIn.and.returnValue(false);

    fixture.detectChanges();
    tick();

    component.addResourceToCart(mockResource);
    tick();

    expect(cartSvc.addToGuestCart).toHaveBeenCalled();
    expect(cartSvc.openDrawer).not.toHaveBeenCalled();
    expect(cartSvc.addItem).not.toHaveBeenCalled();
  }));

  // ── 11. openResource navigates to detail page, NOT to /cart ─────────────────
  it('openResource should navigate to /resources/:id, not to cart', () => {
    component.openResource(mockResource);
    expect(router.navigate).toHaveBeenCalledWith(['/resources', 'res1'], jasmine.anything());
  });
});
