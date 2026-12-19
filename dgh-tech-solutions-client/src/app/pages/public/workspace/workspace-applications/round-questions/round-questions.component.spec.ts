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

  describe('answering on the card', () => {
    let changes: { index: number; answer: string }[];
    let commits: number;
    function renderEditable(questions: AskedQuestion[]): void {
      render(questions);
      changes = []; commits = 0;
      fixture.componentInstance.answerChange.subscribe(e => changes.push(e));
      fixture.componentInstance.commit.subscribe(() => commits++);
      fixture.componentRef.setInput('editable', true);
      fixture.detectChanges();
    }
    const ten = () => Array.from({ length: 10 }, (_, i) => ({ question: `Q${i + 1}`, ...(i < 2 ? { answer: `A${i + 1}` } : {}) }));

    it('offers Add answer only when editable', () => {
      render([{ question: 'Q1' }]);
      expect(el().querySelector('.rq__add-btn')).toBeNull();
      fixture.componentRef.setInput('editable', true); fixture.detectChanges();
      expect(el().querySelector('.rq__add-btn')).not.toBeNull();
    });

    it('filters to the questions that still need an answer', () => {
      renderEditable(ten());
      const chips = Array.from(el().querySelectorAll<HTMLButtonElement>('.rq__chip'));
      expect(chips.map(c => c.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['All 10', 'Needs an answer 8', 'Answered 2']);
      chips[1].click(); fixture.detectChanges();
      expect(texts()).toEqual(['Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10']);
    });

    it('reports typing, saves on Done, and Save and next moves to the next open question', () => {
      renderEditable(ten());
      click('.rq__add-btn');                                  // Q3
      const box = el().querySelector<HTMLTextAreaElement>('.rq__input')!;
      box.value = 'A3'; box.dispatchEvent(new Event('input')); fixture.detectChanges();
      expect(changes).toEqual([{ index: 2, answer: 'A3' }]);
      click('.rq__next');
      expect(commits).toBe(1);
      expect(el().querySelector<HTMLTextAreaElement>('.rq__input')!.getAttribute('aria-label')).toBe('Answer to question 4');
      click('.rq__done');
      expect(commits).toBe(2);
      expect(el().querySelector('.rq__input')).toBeNull();
    });

    it('edits a saved answer from its answer view', () => {
      renderEditable(ten());
      click('.rq__ans-btn');
      click('.rq__edit-btn');
      expect(el().querySelector<HTMLTextAreaElement>('.rq__input')!.value).toBe('A1');
    });
  });
});
