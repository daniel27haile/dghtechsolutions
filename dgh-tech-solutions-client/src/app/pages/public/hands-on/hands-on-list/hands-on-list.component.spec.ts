import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { HandsOnListComponent } from './hands-on-list.component';
import { ExerciseFolderSummary } from '../../../../core/models/exercise';

describe('HandsOnListComponent: "What\'s inside" level preview', () => {
  let fixture: ComponentFixture<HandsOnListComponent>;
  let http: HttpTestingController;

  const folder: ExerciseFolderSummary = {
    _id: 'f1', title: 'SQL: Beginner to Advanced', slug: 'sql', runtime: 'sql', summary: 'Learn SQL', total: 3, passed: 0,
    levels: [
      { level: 'Beginner', intro: 'Basics', total: 2, passed: 0, started: 0, locked: false, highlights: ['SELECT and FROM', 'WHERE'], moreTopics: 0, notes: 2 },
      { level: 'Intermediate', intro: 'Joins', total: 1, passed: 0, started: 0, locked: true, highlights: ['JOIN … ON', 'GROUP BY'], moreTopics: 3, notes: 2 },
      { level: 'Advanced', intro: '', total: 0, passed: 0, started: 0, locked: true, highlights: [], moreTopics: 0, notes: 0 },
    ],
  };

  beforeEach(() => {
    localStorage.removeItem('dgh_user');
    TestBed.configureTestingModule({
      imports: [HandsOnListComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HandsOnListComponent);
    fixture.detectChanges();
    http.match(r => r.url.endsWith('/exercises/folders')).forEach(r => r.flush({ success: true, data: [folder] }));
    http.match(() => true).forEach(r => r.flush({ success: true, data: [] }));
    fixture.detectChanges();
  });

  const el = (): HTMLElement => fixture.nativeElement;
  const tiles = () => Array.from(el().querySelectorAll<HTMLButtonElement>('.pc__lv'));
  const popover = () => el().querySelector<HTMLElement>('.lvp');
  const mouse = (b: HTMLElement) => {
    const e = new Event('pointerenter') as any; e.pointerType = 'mouse'; b.dispatchEvent(e); fixture.detectChanges();
  };

  it('renders the level tiles as buttons, and the card title as the link', () => {
    expect(tiles().length).toBe(3);
    expect(el().querySelector('.pc__link')?.getAttribute('href')).toBe('/hands-on/path/sql');
    expect(el().querySelector('.pc--path a .pc__lv')).toBeNull();
  });

  it('hovering a locked level shows its main topics, counts and how it unlocks', () => {
    mouse(tiles()[1]);
    const p = popover()!;
    expect(p.textContent).toContain("What's inside Medium");
    expect(p.textContent).toContain('1 question · 2 notes');
    expect(Array.from(p.querySelectorAll('.lvp__item')).map(i => i.textContent?.trim())).toEqual(['JOIN … ON', 'GROUP BY']);
    expect(p.textContent).toContain('+ 3 more topics in the notes');
    expect(p.textContent).toContain('Unlocks when you finish Easy');
    expect(tiles()[1].getAttribute('aria-expanded')).toBe('true');
  });

  it('an empty level says it is coming soon', () => {
    mouse(tiles()[2]);
    expect(popover()!.textContent).toContain('being written');
  });

  it('mouse: leaving hides it, unless it was clicked open', fakeAsync(() => {
    const levels = el().querySelector('.pc__levels')!;
    mouse(tiles()[0]);
    levels.dispatchEvent(new Event('mouseleave')); tick(200); fixture.detectChanges();
    expect(popover()).toBeNull();

    mouse(tiles()[0]);
    tiles()[0].click(); fixture.detectChanges();
    levels.dispatchEvent(new Event('mouseleave')); tick(200); fixture.detectChanges();
    expect(popover()).not.toBeNull();

    tiles()[0].click(); fixture.detectChanges();   // second click closes
    expect(popover()).toBeNull();
  }));

  it('touch: a tap opens it, another tap closes it, a press elsewhere closes it', () => {
    tiles()[1].click(); fixture.detectChanges();
    expect(popover()).not.toBeNull();
    tiles()[1].click(); fixture.detectChanges();
    expect(popover()).toBeNull();

    tiles()[1].click(); fixture.detectChanges();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); fixture.detectChanges();
    expect(popover()).toBeNull();
  });

  it('keyboard: focus opens it, Escape closes it', () => {
    tiles()[0].dispatchEvent(new Event('focus')); fixture.detectChanges();
    expect(popover()?.textContent).toContain("What's inside Easy");
    tiles()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); fixture.detectChanges();
    expect(popover()).toBeNull();
  });
});
