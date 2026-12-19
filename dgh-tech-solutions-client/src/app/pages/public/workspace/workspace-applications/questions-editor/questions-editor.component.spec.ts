import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { QuestionsEditorComponent } from './questions-editor.component';
import { AskedQuestion } from '../../../../../core/models';

@Component({
  standalone: true,
  imports: [QuestionsEditorComponent],
  template: `<app-questions-editor [(items)]="items" [saveState]="state()" (edited)="edits = edits + 1" (retry)="retries = retries + 1" (commit)="commits = commits + 1" />`,
})
class HostComponent {
  items = signal<AskedQuestion[]>([]);
  state = signal<'off' | 'idle' | 'saving' | 'saved' | 'error'>('off');
  edits = 0;
  retries = 0;
  commits = 0;
}

describe('QuestionsEditorComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el().querySelectorAll('.qe__row'));
  const type = (input: HTMLInputElement | HTMLTextAreaElement, value: string) => { input.value = value; input.dispatchEvent(new Event('input')); fixture.detectChanges(); };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('adds a question with Enter and clears the box for the next one', () => {
    const box = el().querySelector<HTMLInputElement>('.qe__add-input')!;
    type(box, '  Design a traffic light  ');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); fixture.detectChanges();
    expect(fixture.componentInstance.items()).toEqual([{ question: 'Design a traffic light' }]);
    expect(el().querySelector<HTMLInputElement>('.qe__add-input')!.value).toBe('');
  });

  it('adds a pasted list without numbers or bullets', () => {
    el().querySelector<HTMLButtonElement>('.qe__link')!.click(); fixture.detectChanges();
    type(el().querySelector<HTMLTextAreaElement>('#qe-paste')!, '1. First?\n\n2) Second?\n- Third?');
    const add = el().querySelector<HTMLButtonElement>('.qe__primary')!;
    expect(add.textContent).toContain('Add 3 questions');
    add.click(); fixture.detectChanges();
    expect(fixture.componentInstance.items().map(q => q.question)).toEqual(['First?', 'Second?', 'Third?']);
  });

  it('keeps saved answers closed until their button is pressed', () => {
    fixture.componentInstance.items.set([{ question: 'A', answer: 'Saved answer' }, { question: 'B' }]);
    fixture.detectChanges();
    expect(el().querySelector('.qe__answer')).toBeNull();
    const btn = rows()[0].querySelector<HTMLButtonElement>('.qe__btn')!;
    expect(btn.getAttribute('aria-label')).toBe('View the answer to question 1');
    btn.click(); fixture.detectChanges();
    expect(rows()[0].querySelector<HTMLTextAreaElement>('.qe__answer')!.value).toBe('Saved answer');
  });

  it('adds an answer and keeps it with its question when another row is removed', () => {
    fixture.componentInstance.items.set([{ question: 'A' }, { question: 'B' }, { question: 'C' }]);
    fixture.detectChanges();
    rows()[2].querySelector<HTMLButtonElement>('.qe__btn')!.click(); fixture.detectChanges();
    type(rows()[2].querySelector<HTMLTextAreaElement>('.qe__answer')!, 'Answer to C');
    rows()[0].querySelector<HTMLButtonElement>('.qe__icon')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.items()).toEqual([{ question: 'B' }, { question: 'C', answer: 'Answer to C' }]);
    expect(rows()[1].querySelector('.qe__answer')).withContext('the open answer moved up with its question').not.toBeNull();
    expect(rows()[0].querySelector('.qe__answer')).toBeNull();
  });

  it('pages a long list and shows the newest question after adding', () => {
    fixture.componentInstance.items.set(Array.from({ length: 12 }, (_, i) => ({ question: `Q${i + 1}` })));
    fixture.detectChanges();
    expect(rows().length).toBe(10);
    expect(el().querySelector('.qe__range')!.textContent).toContain('1–10 of 12');
    const box = el().querySelector<HTMLInputElement>('.qe__add-input')!;
    type(box, 'Q13');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); fixture.detectChanges();
    expect(rows().map(r => r.querySelector('textarea')!.value)).toEqual(['Q11', 'Q12', 'Q13']);
  });

  it('reports edits by the learner, not when the list is replaced', () => {
    fixture.componentInstance.items.set([{ question: 'A' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.edits).toBe(0);
    type(rows()[0].querySelector<HTMLTextAreaElement>('textarea')!, 'A2');
    expect(fixture.componentInstance.edits).toBe(1);
  });

  it('shows the save state, and offers a retry after a failed save', () => {
    expect(el().querySelector('.qe__save')).toBeNull();
    fixture.componentInstance.items.set([{ question: 'A' }]);
    fixture.componentInstance.state.set('saved'); fixture.detectChanges();
    expect(el().querySelector('.qe__save')!.textContent).toContain('Saved');
    fixture.componentInstance.state.set('error'); fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('.qe__retry')!.click();
    expect(fixture.componentInstance.retries).toBe(1);
  });

  it('Done saves the answer at once and closes its box', () => {
    fixture.componentInstance.items.set([{ question: 'A' }]);
    fixture.detectChanges();
    rows()[0].querySelector<HTMLButtonElement>('.qe__btn')!.click(); fixture.detectChanges();
    type(rows()[0].querySelector<HTMLTextAreaElement>('.qe__answer')!, 'My answer');
    rows()[0].querySelector<HTMLButtonElement>('.qe__done')!.click(); fixture.detectChanges();
    expect(fixture.componentInstance.commits).toBe(1);
    expect(rows()[0].querySelector('.qe__answer')).toBeNull();
    expect(fixture.componentInstance.items()[0].answer).toBe('My answer');
  });

  it('Cmd or Ctrl+Enter in an answer works like Done', () => {
    fixture.componentInstance.items.set([{ question: 'A', answer: 'Saved' }]);
    fixture.detectChanges();
    rows()[0].querySelector<HTMLButtonElement>('.qe__btn')!.click(); fixture.detectChanges();
    rows()[0].querySelector('.qe__answer')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.commits).toBe(1);
    expect(rows()[0].querySelector('.qe__answer')).toBeNull();
  });
});
