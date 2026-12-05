import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SignupNudgeComponent } from './signup-nudge.component';
import { UserAuthService } from '../../../core/services/user-auth.service';

describe('SignupNudgeComponent', () => {
  let fixture: ComponentFixture<SignupNudgeComponent>;
  let auth: UserAuthService;
  const user = { _id: 'u1', name: 'U', email: 'u@example.com' };

  function create(signedIn: boolean) {
    localStorage.removeItem('dgh_signup_nudge_dismissed');
    localStorage.removeItem('dgh_user');
    if (signedIn) localStorage.setItem('dgh_user', JSON.stringify(user));
    TestBed.configureTestingModule({
      imports: [SignupNudgeComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(UserAuthService);
    fixture = TestBed.createComponent(SignupNudgeComponent);
    fixture.detectChanges();
    TestBed.flushEffects();
  }
  const card = () => fixture.nativeElement.querySelector('.sn-wrap');

  beforeEach(() => jasmine.clock().install());
  afterEach(() => { jasmine.clock().uninstall(); localStorage.removeItem('dgh_user'); });

  it('appears for signed-out visitors and disappears as soon as they sign in', () => {
    create(false);
    jasmine.clock().tick(25_100);
    fixture.detectChanges();
    expect(card()).not.toBeNull();

    auth.currentUser.set(user);          // signed in from the navbar / pop-up
    TestBed.flushEffects();
    jasmine.clock().tick(500);           // slide-out animation
    fixture.detectChanges();
    expect(card()).toBeNull();
  });

  it('never appears while signed in, and comes back after signing out', () => {
    create(true);
    jasmine.clock().tick(60_000);
    fixture.detectChanges();
    expect(card()).toBeNull();

    auth.currentUser.set(null);
    TestBed.flushEffects();
    jasmine.clock().tick(25_100);
    fixture.detectChanges();
    expect(card()).not.toBeNull();
  });

  it('a sign-in before the timer fires cancels it', () => {
    create(false);
    jasmine.clock().tick(10_000);
    auth.currentUser.set(user);
    TestBed.flushEffects();
    jasmine.clock().tick(30_000);
    fixture.detectChanges();
    expect(card()).toBeNull();
  });
});
