import { TestBed } from '@angular/core/testing';
import { ShareMenuComponent } from './share-menu.component';

describe('ShareMenuComponent', () => {
  function make(url = '/hands-on/py-e-01?share=tok_1234567890', text = 'Try this Python question: Add two numbers') {
    const f = TestBed.createComponent(ShareMenuComponent);
    f.componentRef.setInput('url', url);
    f.componentRef.setInput('text', text);
    f.detectChanges();
    return f;
  }

  it('opens a menu with copy link and each network, keeping the share token in the link', () => {
    const f = make();
    const el: HTMLElement = f.nativeElement;
    const btn = el.querySelector('button')!;
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click(); f.detectChanges();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const abs = `${location.origin}/hands-on/py-e-01?share=tok_1234567890`;
    const hrefs = Array.from(el.querySelectorAll('a')).map(a => a.getAttribute('href')!);
    expect(hrefs[0]).toBe(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(abs)}`);
    expect(hrefs[1]).toContain('https://x.com/intent/post?text=Try%20this%20Python%20question');
    expect(hrefs[2]).toBe(`https://wa.me/?text=${encodeURIComponent('Try this Python question: Add two numbers ' + abs)}`);
    expect(hrefs[3]).toMatch(/^mailto:\?subject=/);
    expect(el.textContent).toContain('Copy link');
  });

  it('copies the absolute link and closes on Escape', async () => {
    const f = make();
    const spy = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    f.nativeElement.querySelector('button').click(); f.detectChanges();
    await f.componentInstance.copy(); f.detectChanges();
    expect(spy).toHaveBeenCalledWith(`${location.origin}/hands-on/py-e-01?share=tok_1234567890`);
    expect(f.nativeElement.textContent).toContain('Link copied');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); f.detectChanges();
    expect(f.componentInstance.open()).toBeFalse();
  });

  it('stays open when the page scrolls or resizes (phones fire these when the address bar moves)', () => {
    const f = make();
    f.nativeElement.querySelector('button').click(); f.detectChanges();
    window.dispatchEvent(new Event('scroll')); window.dispatchEvent(new Event('resize')); f.detectChanges();
    expect(f.componentInstance.open()).toBeTrue();
    expect(f.nativeElement.querySelector('.sm-menu')).not.toBeNull();
  });

  it('closes from the close button and the backdrop', () => {
    const f = make();
    const el: HTMLElement = f.nativeElement;
    el.querySelector('button')!.click(); f.detectChanges();
    (el.querySelector('.sm-close') as HTMLButtonElement).click(); f.detectChanges();
    expect(f.componentInstance.open()).toBeFalse();
    el.querySelector('button')!.click(); f.detectChanges();
    (el.querySelector('.sm-backdrop') as HTMLElement).click(); f.detectChanges();
    expect(f.componentInstance.open()).toBeFalse();
  });
});
