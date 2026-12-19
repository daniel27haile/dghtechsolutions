import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RoundQuestionsComponent } from './round-questions.component';
import { AskedQuestion } from '../../../../../core/models';

describe('RoundQuestionsComponent', () => {
  let fixture: ComponentFixture<RoundQuestionsComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texts = () => Array.from(el().querySelectorAll('.rq__text')).map(t => t.textContent!.trim());
  const click = (sel: string) => { el().querySelector<HTMLButtonElement>(sel)!.click(); fixture.detectChanges(); };

  function render(questions: AskedQuestion[]): void {
    fixture = TestBed.createComponent(RoundQuestionsComponent);
    fixture.componentRef.setInput('questions', questions);
    fixture.detectChanges();
  }
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ question: `Question ${i + 1}`, ...(i === 6 ? { answer: 'Seventh answer' } : {}) }));

  it('pages through a long list ten at a time', () => {
    render(many(23));
    expect(texts().length).toBe(10);
    expect(el().querySelector('.rq__range')!.textContent).toContain('1–10 of 23');
    expect(el().querySelector<HTMLButtonElement>('[aria-label="Previous questions"]')!.disabled).toBeTrue();
    click('[aria-label="Next questions"]');
    click('[aria-label="Next questions"]');
    expect(texts()).toEqual(['Question 21', 'Question 22', 'Question 23']);
    expect(el().querySelector<HTMLButtonElement>('[aria-label="Next questions"]')!.disabled).toBeTrue();
  });

  it('shows every question at once, and back to pages', () => {
    render(many(23));
    click('.rq__more');
    expect(texts().length).toBe(23);
    click('.rq__more');
    expect(texts().length).toBe(10);
  });

  it('keeps answers hidden until their own button is pressed', () => {
    render([{ question: 'Design a traffic light', answer: 'A state machine' }, { question: 'No answer here' }]);
    expect(el().querySelector('.rq__a')).toBeNull();
    const btns = el().querySelectorAll<HTMLButtonElement>('.rq__ans-btn');
    expect(btns.length).withContext('only questions with an answer have the button').toBe(1);
    expect(btns[0].getAttribute('aria-expanded')).toBe('false');
    btns[0].click(); fixture.detectChanges();
    expect(el().querySelector('.rq__a')!.textContent).toContain('A state machine');
    btns[0].click(); fixture.detectChanges();
    expect(el().querySelector('.rq__a')).toBeNull();
  });

  it('searches questions and answers without opening answers', () => {
    render(many(12));
    const input = el().querySelector<HTMLInputElement>('.rq__search input')!;
    input.value = 'seventh'; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(texts()).toEqual(['Question 7']);
    expect(el().querySelector('.rq__a')).toBeNull();
    input.value = 'nothing like this'; input.dispatchEvent(new Event('input')); fixture.detectChanges();
    expect(el().querySelector('.rq__none')).not.toBeNull();
  });

  it('has no search or pager for a short list', () => {
    render(many(3));
    expect(el().querySelector('.rq__search')).toBeNull();
    expect(el().querySelector('.rq__pager')).toBeNull();
  });
});
