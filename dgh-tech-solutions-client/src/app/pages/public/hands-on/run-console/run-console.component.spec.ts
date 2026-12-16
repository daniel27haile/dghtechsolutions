import { TestBed } from '@angular/core/testing';
import { RunConsoleComponent } from './run-console.component';
import { LogLine } from '../runtime/program';

describe('RunConsoleComponent', () => {
  function render(logs: LogLine[]): HTMLElement {
    const fixture = TestBed.createComponent(RunConsoleComponent);
    fixture.componentRef.setInput('logs', logs);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('keeps text, tables and charts in the order they were produced', () => {
    const el = render([
      { level: 'log', text: 'first' },
      { level: 'warn', text: 'careful' },
      { level: 'log', text: '', table: { columns: ['', 'price'], rows: [['0', '9.5'], ['1', null]], rowCount: 2, index: true, nullText: 'NaN' } },
      { level: 'log', text: '', image: 'data:image/png;base64,AAAA', alt: 'Chart: Sales' },
      { level: 'log', text: 'last' },
    ]);
    const kinds = Array.from(el.children).map(c => c.tagName.toLowerCase() + (c.className ? '.' + c.className : ''));
    expect(kinds).toEqual(['div.ex-console', 'section.rc-card rc-table', 'figure.rc-card rc-chart', 'div.ex-console']);
    expect(el.querySelectorAll('.ex-console')[0].querySelectorAll('.ex-log').length).toBe(2);
    expect(el.querySelector('.rc-note--warn')?.textContent).toContain('careful');
    expect(el.querySelector('.rc-meta')?.textContent).toContain('2 rows · 1 column');
    expect(el.querySelector('tbody th')?.textContent).toBe('0');
    const missing = el.querySelector('td.is-null');
    expect(missing?.textContent).toBe('NaN');
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Chart: Sales');
    expect(el.querySelector('.rc-chart .rc-meta')?.textContent?.trim()).toBe('Sales');
    expect(el.querySelector('.rc-chart a[download]')?.getAttribute('href')).toBe('data:image/png;base64,AAAA');
  });

  it('labels pandas tables and right-aligns their number columns', () => {
    const el = render([
      { level: 'log', text: '', table: { columns: ['', 'name', 'score'], rows: [['0', 'Abel', '72'], ['1', 'Hana', null]], rowCount: 500, index: true, nullText: 'NaN', kind: 'DataFrame', dtype: null, numeric: [false, false, true] } },
      { level: 'log', text: '', table: { columns: ['', 'visitors'], rows: [['Mon', '120']], rowCount: 1, index: true, nullText: 'NaN', kind: 'Series', dtype: 'int64', numeric: [false, true] } },
    ]);
    const [frame, series] = Array.from(el.querySelectorAll('.rc-table'));
    expect(frame.querySelector('.rc-meta')?.textContent).toContain('DataFrame');
    expect(frame.querySelector('.rc-meta')?.textContent).toContain('500 rows · 2 columns');
    expect(Array.from(frame.querySelectorAll('thead th')).map(th => th.classList.contains('is-num'))).toEqual([false, false, true]);
    expect(frame.querySelector('.rc-foot')?.textContent).toContain('Showing the first 2 of 500 rows');
    expect(series.querySelector('.rc-meta')?.textContent).toContain('Series');
    expect(series.querySelector('.rc-meta')?.textContent).toContain('1 value · int64');
  });

  it('shows NumPy arrays with their shape and dtype', () => {
    const el = render([
      { level: 'log', text: '', table: { columns: ['0', '1', '2'], rows: [['1', '2', null]], rowCount: 1, index: false, nullText: 'nan', kind: 'ndarray', dtype: 'float64', numeric: [true, true, true], shape: [3], headerIsIndex: true } },
      { level: 'log', text: '', table: { columns: ['', '0', '1'], rows: [['0', '1', '2'], ['1', '3', '4']], rowCount: 300, index: true, nullText: 'nan', kind: 'ndarray', dtype: 'int64', numeric: [false, true, true], shape: [300, 80], headerIsIndex: true } },
    ]);
    const [vector, matrix] = Array.from(el.querySelectorAll('.rc-table'));
    expect(vector.querySelector('.rc-meta')?.textContent).toContain('3 values · float64');
    expect(vector.querySelector('td.is-null')?.textContent).toBe('nan');
    expect(vector.querySelector('thead th')?.classList).toContain('rc-pos');
    expect(matrix.querySelector('.rc-meta')?.textContent).toContain('300 × 80 · int64');
    expect(matrix.querySelector('.rc-foot')?.textContent).toContain('Showing the first 2 of 300 rows and the first 2 of 80 columns');
  });

  it('groups warnings into one note and links their locations to the editor', () => {
    const fixture = TestBed.createComponent(RunConsoleComponent);
    fixture.componentRef.setInput('logs', [
      { level: 'log', text: 'ok' },
      { level: 'warn', text: 'Type errors (the code still runs):\nmain.ts:3:7 Type string is not assignable to type number.' },
      { level: 'warn', text: 'other.ts:1:1 Not in the editor' },
      { level: 'error', text: 'Could not save' },
    ]);
    fixture.componentRef.setInput('files', ['main.ts']);
    const went: unknown[] = [];
    fixture.componentInstance.goTo.subscribe(l => went.push(l));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.rc-note').length).toBe(2);
    expect(el.querySelector('.rc-note--warn')?.querySelectorAll('.ex-log').length).toBe(3);
    const link = el.querySelector('button.rc-loc') as HTMLButtonElement;
    expect(link.textContent).toBe('main.ts:3:7');
    expect(el.querySelector('span.rc-loc')?.textContent).toBe('other.ts:1:1');
    link.click();
    expect(went).toEqual([jasmine.objectContaining({ file: 'main.ts', line: 3, column: 7 })]);
    expect(el.querySelector('.rc-note--error')?.getAttribute('role')).toBe('alert');
  });

  it('works out number columns when the table has no column types', () => {
    const el = render([{ level: 'log', text: '', table: { columns: ['', 'a', 'b'], rows: [['0', '1.5', 'x'], ['1', null, 'y']], rowCount: 2, index: true, nullText: 'NaN' } }]);
    expect(Array.from(el.querySelectorAll('thead th')).map(th => th.classList.contains('is-num'))).toEqual([false, true, false]);
  });
});
