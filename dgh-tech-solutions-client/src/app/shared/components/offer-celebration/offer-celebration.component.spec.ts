import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OfferCelebrationComponent } from './offer-celebration.component';

describe('OfferCelebrationComponent', () => {
  let fixture: ComponentFixture<OfferCelebrationComponent>;
  let el: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(OfferCelebrationComponent);
    fixture.componentRef.setInput('company', 'Infosys');
    fixture.componentRef.setInput('jobTitle', 'Java Developer');
    fixture.componentRef.setInput('otherOpen', 2);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  it('congratulates, wishes well and lists the next steps', () => {
    expect(el.textContent).toContain('Java Developer · Infosys');
    expect(el.textContent).toContain('Wishing you a great start at Infosys.');
    expect(el.querySelectorAll('.oc__steps li').length).toBe(4);
    expect(el.textContent).toContain('2 other applications in progress');
  });

  it('closes from the button, the backdrop and Escape, but not from clicks inside', () => {
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    (el.querySelector('.oc__card') as HTMLElement).click();
    expect(closed).toBe(0);
    (el.querySelector('.oc__card .btn') as HTMLElement).click();
    (el.querySelector('.oc') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(3);
  });
});
