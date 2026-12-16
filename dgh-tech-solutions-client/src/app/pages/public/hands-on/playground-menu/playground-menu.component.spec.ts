import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlaygroundMenuComponent } from './playground-menu.component';
import { Playground } from '../../../../core/models/exercise';

describe('PlaygroundMenuComponent', () => {
  const pg = (i: number): Playground => ({ _id: 'p' + i, title: 'Playground ' + i, runtime: 'python', createdAt: '2026-12-01', updatedAt: '2026-12-0' + (i % 9 + 1) });

  function setup(signedIn: boolean, playgrounds: Playground[] = []) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PlaygroundMenuComponent);
    fixture.componentRef.setInput('signedIn', signedIn);
    fixture.componentRef.setInput('playgrounds', playgrounds);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const open = () => { el.querySelector<HTMLButtonElement>('.pm__btn')!.click(); fixture.detectChanges(); };
    return { fixture, el, open };
  }

  it('is closed until the button is pressed, then offers every language', () => {
    const { el, open } = setup(false);
    expect(el.querySelector('[role="menu"]')).toBeNull();
    open();
    expect(el.querySelector('.pm__btn')!.getAttribute('aria-expanded')).toBe('true');
    const langs = Array.from(el.querySelectorAll('.pm__grid .pm__name')).map(n => n.textContent?.trim());
    expect(langs).toEqual(['JavaScript', 'TypeScript', 'Python', 'HTML & CSS', 'React', 'PostgreSQL', 'System Design']);
    expect(el.querySelector('.pm__grid a')!.getAttribute('href')).toBe('/hands-on/playground?lang=javascript');
    expect(el.querySelector('.pm__empty')!.textContent).toContain('Sign in');
  });

  it('lists the five most recent playgrounds when signed in', () => {
    const { el, open } = setup(true, [1, 2, 3, 4, 5, 6, 7].map(pg));
    open();
    const rows = el.querySelectorAll('.pm__item--row');
    expect(rows.length).toBe(5);
    expect(rows[0].getAttribute('href')).toBe('/hands-on/playground/p1');
    expect(el.querySelector('.pm__more')!.textContent).toContain('2 more');
  });

  it('says where saved playgrounds appear when there are none yet', () => {
    const { el, open } = setup(true, []);
    open();
    expect(el.querySelector('.pm__empty')!.textContent).toContain('appear here');
  });

  it('moves with the arrow keys and closes on Escape', async () => {
    const { el, fixture, open } = setup(false);
    document.body.appendChild(el);
    try {
      open();
      await new Promise(r => setTimeout(r));
      const items = el.querySelectorAll<HTMLElement>('[role="menuitem"]');
      expect(document.activeElement).toBe(items[0]);
      el.querySelector('[role="menu"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      expect(document.activeElement).toBe(items[items.length - 1]);
      el.querySelector('[role="menu"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(el.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('.pm__btn'));
    } finally {
      el.remove();
    }
  });
});
