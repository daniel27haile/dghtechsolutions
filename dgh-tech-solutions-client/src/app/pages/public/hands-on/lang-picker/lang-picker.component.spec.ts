import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { LangPickerComponent } from './lang-picker.component';
import { ExerciseRuntime } from '../../../../core/models/exercise';

describe('LangPickerComponent', () => {
  let fixture: ComponentFixture<LangPickerComponent>;
  let el: HTMLElement;
  let chosen: ExerciseRuntime[];

  beforeEach(() => {
    fixture = TestBed.createComponent(LangPickerComponent);
    fixture.componentRef.setInput('value', 'react');
    fixture.componentRef.setInput('options', ['javascript', 'python', 'react', 'sql']);
    chosen = [];
    fixture.componentInstance.changed.subscribe(r => chosen.push(r));
    fixture.detectChanges();
    el = fixture.nativeElement;
    document.body.appendChild(el);
  });
  afterEach(() => el.remove());

  const button = () => el.querySelector('.lp__btn') as HTMLButtonElement;
  const key = (target: Element, k: string) => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); fixture.detectChanges(); };

  it('shows the current language and opens a list with it selected', () => {
    expect(button().textContent).toContain('React');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    button().click();
    fixture.detectChanges();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    const opts = el.querySelectorAll('[role=option]');
    expect(opts.length).toBe(4);
    expect(opts[2].getAttribute('aria-selected')).toBe('true');
    expect(opts[2].querySelector('.lp__tick')).not.toBeNull();
    expect(el.querySelector('.lp__close')?.getAttribute('aria-label')).toBe('Close');
  });

  it('chooses a language with the keyboard and closes', fakeAsync(() => {
    button().click();
    fixture.detectChanges();
    flushMicrotasks();
    const list = el.querySelector('[role=listbox]')!;
    expect(document.activeElement).toBe(list);
    key(list, 'ArrowDown');          // react -> sql
    key(list, 'Enter');
    flushMicrotasks();
    expect(chosen).toEqual(['sql']);
    expect(el.querySelector('[role=listbox]')).toBeNull();
    expect(document.activeElement).toBe(button());
  }));

  it('closes on Escape or the close button without changing the language', () => {
    button().click();
    fixture.detectChanges();
    key(el.querySelector('[role=listbox]')!, 'Escape');
    expect(el.querySelector('[role=listbox]')).toBeNull();
    button().click();
    fixture.detectChanges();
    (el.querySelector('.lp__close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=listbox]')).toBeNull();
    expect(chosen).toEqual([]);
  });

  it('does not emit when the current language is clicked', () => {
    button().click();
    fixture.detectChanges();
    (el.querySelectorAll('[role=option]')[2] as HTMLElement).click();
    fixture.detectChanges();
    expect(chosen).toEqual([]);
  });
});
