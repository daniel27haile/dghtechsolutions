import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MessagesComponent } from './messages.component';

const msg = (i: number, status = 'new') => ({ _id: `m${i}`, name: `N${i}`, email: `n${i}@x.test`, message: 'Hello', status, createdAt: '2026-11-01' });

describe('Admin MessagesComponent', () => {
  let fixture: ComponentFixture<MessagesComponent>;
  let http: HttpTestingController;

  const respond = (data: unknown[], page = 1, pages = 2, total = 25) =>
    http.expectOne(r => r.url.endsWith('/contact/messages')).flush({
      success: true, data, counts: { all: 25, new: 22, read: 0, replied: 0, archived: 3 },
      pagination: { page, limit: 20, total, pages },
    });

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MessagesComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MessagesComponent);
    fixture.detectChanges();
    http.match(r => r.url.endsWith('/settings')).forEach(r => r.flush({ success: true, data: {} }));
  });

  afterEach(() => http.verify());

  it('shows inbox-wide counts from the API, not just the loaded page', () => {
    respond(Array.from({ length: 20 }, (_, i) => msg(i)));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.unread-badge')?.textContent).toContain('22 new');
    expect(el.querySelector('.pager')?.textContent).toContain('Page 1 of 2');
  });

  it('requests the next page and the selected status from the server', () => {
    respond([msg(1)]);
    fixture.componentInstance.goPage(2);
    const p2 = http.expectOne(r => r.url.endsWith('/contact/messages'));
    expect(p2.request.params.get('page')).toBe('2');
    p2.flush({ success: true, data: [msg(21)], pagination: { page: 2, limit: 20, total: 25, pages: 2 } });

    fixture.componentInstance.setStatus('archived');
    const arch = http.expectOne(r => r.url.endsWith('/contact/messages'));
    expect(arch.request.params.get('status')).toBe('archived');
    expect(arch.request.params.get('page')).toBe('1');
    arch.flush({ success: true, data: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } });
  });

  it('message headers are keyboard operable', () => {
    respond([msg(1)]);
    fixture.detectChanges();
    const header: HTMLElement = fixture.nativeElement.querySelector('.msg-header');
    expect(header.getAttribute('tabindex')).toBe('0');
    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(header.getAttribute('aria-expanded')).toBe('true');
  });
});
