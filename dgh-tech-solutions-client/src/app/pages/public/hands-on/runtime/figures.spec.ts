import { SecurityContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { FIGURES, figureNames, renderFigure } from './figures';
import { inline } from './figure-kit';
import { renderInstructions } from './instructions';

describe('hands-on: note figures', () => {
  it('a ```figure fence renders the named diagram and ignores the fence body', () => {
    const html = renderInstructions('Before.\n\n```figure box-model\nignored text\n```\n\nAfter.', { headings: true });
    expect(html).toContain('<figure class="fig fig--box-model">');
    expect(html).not.toContain('ignored text');
    expect(html).toContain('<p>Before.</p>');
    expect(html).toContain('<p>After.</p>');
  });

  it('works in every path: CSS, programming and SQL diagrams are all registered', () => {
    for (const name of ['box-model', 'references', 'js-event-loop', 'py-decorator', 'react-render-cycle', 'ts-narrowing', 'sql-joins']) {
      expect(renderInstructions('```figure ' + name + '\n```')).withContext(name).toContain(`fig--${name}`);
    }
  });

  it('an unknown name shows a visible placeholder, not a broken page', () => {
    expect(renderInstructions('```figure nope\n```')).toContain('fig-missing');
    expect(renderFigure('')).toContain('fig-missing');
  });

  it('every figure has a label and a caption, and no markup the sanitizer would strip', () => {
    expect(figureNames().length).toBeGreaterThan(60);
    for (const name of figureNames()) {
      const f = FIGURES[name];
      expect(f.label.trim()).withContext(name).not.toBe('');
      expect(f.caption.trim()).withContext(name).not.toBe('');
      expect(f.html).withContext(name).not.toMatch(/<svg|<script|<iframe|\sstyle=|\son\w+=/i);
      const out = renderFigure(name);
      expect(out).withContext(name).toContain(`fig--${name}`);
      expect(out).withContext(name).toContain('role="img"');
    }
  });

  it('Angular\'s [innerHTML] sanitizer keeps every figure intact', () => {
    const sanitizer = TestBed.inject(DomSanitizer);
    const warn = spyOn(console, 'warn');
    for (const name of figureNames()) {
      const out = sanitizer.sanitize(SecurityContext.HTML, renderFigure(name)) ?? '';
      expect(out).withContext(name).toContain(`fig--${name}`);
    }
    // Angular warns "sanitizing HTML stripped some content" when it removes anything.
    expect(warn.calls.allArgs().filter(a => String(a[0]).includes('sanitiz'))).toEqual([]);
  });

  it('caption text marks ✓ and ✕ as pass and fail', () => {
    expect(inline('ok ✓ no ✕')).toBe('ok <span class="fg-ok">✓</span> no <span class="fg-no">✕</span>');
  });
});
