import { TestBed } from '@angular/core/testing';
import { SqlResultsComponent } from './sql-results.component';
import { SqlOutput } from '../runtime/runners';

describe('SqlResultsComponent', () => {
  function render(output: SqlOutput): HTMLElement {
    const fixture = TestBed.createComponent(SqlResultsComponent);
    fixture.componentRef.setInput('output', output);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('groups statements without rows and renders result tables with NULLs', () => {
    const el = render({
      maxRows: 200,
      statements: [
        { columns: [], rows: [], rowCount: 0, affectedRows: 0 },
        { columns: [], rows: [], rowCount: 0, affectedRows: 3 },
        { columns: ['name', 'city'], rows: [['Ada', null]], rowCount: 1, affectedRows: 0 },
        { columns: [], rows: [], rowCount: 0, affectedRows: 1 },
      ],
    });
    const done = el.querySelectorAll('.sqlr__done');
    expect(done.length).toBe(2);
    expect(done[0].textContent).toContain('2 statements ran');
    expect(done[0].textContent).toContain('3 rows affected');
    expect(done[1].textContent).toContain('1 statement ran');
    expect(Array.from(el.querySelectorAll('th')).map(th => th.textContent)).toEqual(['name', 'city']);
    const cells = el.querySelectorAll('td');
    expect(cells[0].textContent).toBe('Ada');
    expect(cells[1].textContent).toBe('NULL');
    expect(cells[1].classList).toContain('is-null');
  });

  it('says when only part of a large result is shown', () => {
    const el = render({ maxRows: 1, statements: [{ columns: ['n'], rows: [['1']], rowCount: 500, affectedRows: 0 }] });
    expect(el.querySelector('.sqlr__meta')?.textContent).toContain('500 rows');
    expect(el.querySelector('.sqlr__meta')?.textContent).toContain('showing the first 1');
  });
});
