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
    expect(kinds).toEqual(['pre.ex-console', 'div.rc-table', 'figure.rc-chart', 'pre.ex-console']);
    expect(el.querySelectorAll('pre')[0].querySelectorAll('.ex-log').length).toBe(2);
    expect(el.querySelector('.rc-meta')?.textContent).toContain('2 rows × 1 column');
    expect(el.querySelector('tbody th')?.textContent).toBe('0');
    const missing = el.querySelector('td.is-null');
    expect(missing?.textContent).toBe('NaN');
    expect(el.querySelector('img')?.getAttribute('alt')).toBe('Chart: Sales');
  });
});
