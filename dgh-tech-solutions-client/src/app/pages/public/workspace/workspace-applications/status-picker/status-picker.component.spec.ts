import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { StatusPickerComponent } from './status-picker.component';
import { ApplicationStatus } from '../../../../../core/models';

describe('StatusPickerComponent', () => {
  let fixture: ComponentFixture<StatusPickerComponent>;
  let el: HTMLElement;
  let chosen: ApplicationStatus[];

  beforeEach(() => {
    fixture = TestBed.createComponent(StatusPickerComponent);
    fixture.componentRef.setInput('value', 'Applied');
    chosen = [];
    fixture.componentInstance.changed.subscribe(s => chosen.push(s));
    fixture.detectChanges();
    el = fixture.nativeElement;
    document.body.appendChild(el);
  });
  afterEach(() => el.remove());

  const button = () => el.querySelector('.sp__btn') as HTMLButtonElement;

  it('shows the status with a dropdown arrow and lists every status in two groups', () => {
    expect(button().textContent).toContain('Applied');
    expect(button().querySelector('.sp__chev')).not.toBeNull();
    button().click();
    fixture.detectChanges();
    expect(el.querySelectorAll('[role=option]').length).toBe(8);
    expect(Array.from(el.querySelectorAll('.sp__group')).map(g => g.textContent!.trim())).toEqual(['In progress', 'Outcome']);
    expect(el.querySelector('[aria-selected=true]')!.textContent).toContain('Applied');
  });

  it('chooses with a click or the keyboard, and ignores the current status', fakeAsync(() => {
    button().click(); fixture.detectChanges();
    (el.querySelectorAll('[role=option]')[4] as HTMLElement).click();   // Offer
    fixture.detectChanges(); flushMicrotasks();
    expect(chosen).toEqual(['Offer']);
    expect(el.querySelector('[role=listbox]')).toBeNull();

    button().click(); fixture.detectChanges(); flushMicrotasks();
    const list = el.querySelector('[role=listbox]')!;
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));   // Applied again: no change
    fixture.detectChanges();
    expect(chosen).toEqual(['Offer']);
  }));
});
