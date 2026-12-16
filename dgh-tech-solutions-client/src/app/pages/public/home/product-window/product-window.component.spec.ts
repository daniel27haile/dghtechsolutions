import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductWindowComponent, highlight } from './product-window.component';
import { ExerciseFolderSummary } from '../../../../core/models/exercise';

describe('ProductWindowComponent', () => {
  const folder = (slug: string) => ({ _id: slug, slug, title: slug, runtime: 'python', summary: '', levels: [], total: 1, passed: 0 }) as unknown as ExerciseFolderSummary;

  function render(folders: ExerciseFolderSummary[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ProductWindowComponent);
    fixture.componentRef.setInput('folders', folders);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const tabs = (el: HTMLElement) => Array.from(el.querySelectorAll('[role="tab"]')).map(t => t.textContent?.trim());

  it('shows the NumPy example only once its path is published', () => {
    expect(tabs(render([]).el)).toEqual(['JavaScript', 'SQL', 'React']);
    TestBed.resetTestingModule();
    expect(tabs(render([folder('numpy-beginner-to-advanced')]).el)).toEqual(['JavaScript', 'NumPy', 'SQL', 'React']);
  });

  it('switches the question with the tabs and links to its path when it is live', () => {
    const { el, fixture } = render([folder('sql-beginner-to-advanced')]);
    expect(el.querySelector('.pw__title')?.textContent).toBe('Sum of an array');
    expect(el.querySelector('.pw__open')?.getAttribute('href')).toBe('/hands-on');
    (el.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1]).click();
    fixture.detectChanges();
    expect(el.querySelector('.pw__title')?.textContent).toBe('Top earner in each department');
    expect(el.querySelector('.pw__open')?.getAttribute('href')).toBe('/hands-on/path/sql-beginner-to-advanced');
  });

  it('escapes code while highlighting it', () => {
    expect(highlight('x = "<b>"', 'python')).toBe('x = <span class="tk-s">"&lt;b&gt;"</span>');
  });
});
