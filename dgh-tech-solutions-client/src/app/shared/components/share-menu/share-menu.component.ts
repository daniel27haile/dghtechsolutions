import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, signal } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/**
 * "Share" button with a small menu: the device's share sheet (where available), copy link,
 * LinkedIn, X, WhatsApp and email. Plain links to each site's public share URL: no scripts,
 * no tracking pixels. `url` may be a path ("/hands-on/x"); it is made absolute with this origin.
 *
 * On a phone with a share sheet (iOS, Android), the button opens that sheet straight away: it has
 * copy, messages and every app the person uses. Otherwise phones get the menu as a bottom sheet over
 * a dimmed page, and larger screens a menu under the button that follows it when the page scrolls.
 * (It used to close on scroll and resize, which phones fire when the address bar moves: the menu
 * closed as soon as it opened.)
 */
@Component({
  selector: 'app-share-menu',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="sm-btn" [class.sm-btn--primary]="primary()" (click)="toggle()"
            [attr.aria-expanded]="open()" aria-haspopup="true" [attr.aria-controls]="menuId">
      <app-icon name="share" [size]="15" />{{ label() }}
    </button>
    @if (open()) {
      <div class="sm-backdrop" (click)="close()" aria-hidden="true"></div>
      <div class="sm-menu" [id]="menuId" role="dialog" [attr.aria-label]="heading()" [style.top.px]="pos()?.top" [style.left.px]="pos()?.left">
        <div class="sm-menu__head">
          <p class="sm-menu__title">{{ heading() }}</p>
          <button type="button" class="sm-close" (click)="close(true)" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </div>
        @if (canNativeShare) {
          <button type="button" class="sm-item" (click)="nativeShare()"><app-icon name="share" [size]="16" />Share via…</button>
        }
        <button type="button" class="sm-item" (click)="copy()">
          <app-icon [name]="copied() ? 'check' : 'link'" [size]="16" />{{ copied() ? 'Link copied' : 'Copy link' }}
        </button>
        <a class="sm-item" [href]="links().linkedin" target="_blank" rel="noopener noreferrer" (click)="close()">
          <span class="sm-mark" aria-hidden="true">in</span>LinkedIn
        </a>
        <a class="sm-item" [href]="links().x" target="_blank" rel="noopener noreferrer" (click)="close()">
          <span class="sm-mark" aria-hidden="true">X</span>X
        </a>
        <a class="sm-item" [href]="links().whatsapp" target="_blank" rel="noopener noreferrer" (click)="close()">
          <app-icon name="phone" [size]="16" />WhatsApp
        </a>
        <a class="sm-item" [href]="links().email" (click)="close()"><app-icon name="mail" [size]="16" />Email</a>
        @if (note()) { <p class="sm-menu__note">{{ note() }}</p> }
        <span class="sr-only" aria-live="polite">{{ copied() ? 'Link copied' : '' }}</span>
      </div>
    }
  `,
  styles: [`
    :host { position: relative; display: inline-block; }
    .sm-btn {
      display: inline-flex; align-items: center; gap: .4rem; min-height: 32px; padding: 0 .7rem;
      font: inherit; font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--ink-2);
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-sm); cursor: pointer;
    }
    .sm-btn:hover { border-color: var(--brand); color: var(--brand); }
    .sm-btn:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    /* Fixed, placed from the button (toggle()), so a scrolling or clipped parent can't cut it off. */
    .sm-menu {
      position: fixed; z-index: 1000; width: 15rem; padding: .4rem;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: 0 12px 32px rgba(15, 23, 42, .14);
    }
    .sm-menu__head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
    .sm-menu__title { margin: .3rem .5rem .4rem; font-size: var(--fs-xs); font-weight: var(--fw-semibold); color: var(--muted); }
    .sm-close, .sm-backdrop { display: none; }
    .sm-menu__note { margin: .4rem .5rem .3rem; padding-top: .45rem; border-top: 1px solid var(--line); font-size: var(--fs-xs); color: var(--muted); line-height: 1.45; }
    .sm-item {
      display: flex; align-items: center; gap: .6rem; width: 100%; min-height: 38px; padding: 0 .55rem;
      font: inherit; font-size: var(--fs-sm); color: var(--ink); text-align: left; text-decoration: none;
      background: none; border: 0; border-radius: var(--radius-sm); cursor: pointer;
    }
    .sm-item:hover, .sm-item:focus-visible { background: var(--surface-2); outline: none; }
    .sm-item app-icon { color: var(--muted); }
    .sm-mark {
      display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px;
      font-size: 10px; font-weight: 700; color: var(--muted); border: 1.5px solid currentColor; border-radius: 3px;
    }
    .sm-btn--primary { background: var(--brand); border-color: var(--brand); color: #fff; }
    .sm-btn--primary:hover { background: var(--brand-hover); color: #fff; }
    /* Phones: a bottom sheet over a dimmed page, with a close button and larger rows. */
    @media (max-width: 640px) {
      .sm-backdrop { display: block; position: fixed; inset: 0; z-index: 999; background: rgba(15, 23, 42, .4); }
      .sm-menu {
        left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto; max-height: 85vh; overflow-y: auto;
        padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom)); border: 0; border-radius: 16px 16px 0 0;
        box-shadow: 0 -8px 32px rgba(15, 23, 42, .18);
      }
      .sm-menu__title { margin: .25rem .5rem; font-size: var(--fs-md); color: var(--ink); }
      .sm-close {
        display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px;
        background: none; border: 0; border-radius: 50%; color: var(--ink-2); cursor: pointer;
      }
      .sm-close:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
      .sm-item { min-height: 48px; font-size: var(--fs-md); }
    }
  `],
})
export class ShareMenuComponent {
  private host = inject(ElementRef<HTMLElement>);
  /** Path or absolute URL to share. */
  readonly url = input.required<string>();
  /** Short line that goes with the link ("Try this Python question: …"). */
  readonly text = input<string>('');
  readonly label = input<string>('Share');
  readonly heading = input<string>('Share with a friend');
  /** Small print under the options (e.g. what the recipient can do). */
  readonly note = input<string>('');
  /** Filled brand button (e.g. "Challenge a friend" after a pass). */
  readonly primary = input<boolean>(false);
  /** Menu position in the viewport, set when it opens: below the button, or above when there's no room. */
  readonly pos = signal<{ top: number; left: number } | null>(null);

  readonly open = signal(false);
  readonly copied = signal(false);
  readonly menuId = `share-${Math.random().toString(36).slice(2, 8)}`;
  readonly canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  readonly absUrl = computed(() => new URL(this.url(), typeof location !== 'undefined' ? location.origin : 'https://dghtechsolutions.com').toString());
  readonly links = computed(() => {
    const u = encodeURIComponent(this.absUrl()), t = encodeURIComponent(this.text());
    return {
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
      x: `https://x.com/intent/post?text=${t}&url=${u}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent((this.text() ? this.text() + ' ' : '') + this.absUrl())}`,
      email: `mailto:?subject=${t}&body=${encodeURIComponent((this.text() ? this.text() + '\n\n' : '') + this.absUrl())}`,
    };
  });

  /** Phones and tablets with a share sheet use it directly. */
  private get preferNativeSheet(): boolean {
    return this.canNativeShare && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  }

  toggle(): void {
    if (!this.open() && this.preferNativeSheet) { void this.nativeShare(true); return; }
    if (!this.open()) this.place();
    this.open.update(o => !o);
    this.copied.set(false);
  }

  private place(): void {
    const btn = this.host.nativeElement.querySelector('button');
    if (!btn || typeof window === 'undefined') return;
    const r = btn.getBoundingClientRect(), W = 240, H = 330, gap = 6;
    const left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8));
    const below = r.bottom + gap + H <= window.innerHeight;
    this.pos.set({ left, top: below ? r.bottom + gap : Math.max(8, r.top - gap - H) });
  }

  /** Keeps the menu next to its button when the page scrolls or resizes (phones use a bottom sheet and ignore this). */
  @HostListener('window:resize')
  @HostListener('window:scroll')
  onViewportChange(): void { if (this.open()) this.place(); }

  close(returnFocus = false): void {
    this.open.set(false);
    if (returnFocus) this.host.nativeElement.querySelector('button')?.focus();
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.absUrl());
    } catch {
      // Older browsers / insecure origins: fall back to a hidden field.
      const field = document.createElement('textarea');
      field.value = this.absUrl();
      field.setAttribute('readonly', '');
      field.style.position = 'fixed'; field.style.opacity = '0';
      document.body.appendChild(field); field.select();
      try { document.execCommand('copy'); } finally { field.remove(); }
    }
    this.copied.set(true);
  }

  /** Opens the device's share sheet. From the button, a sheet that can't open falls back to the menu. */
  async nativeShare(fromButton = false): Promise<void> {
    try {
      await navigator.share({ title: this.text() || document.title, text: this.text(), url: this.absUrl() });
      this.close();
    } catch (e) {
      // Closing the sheet without sharing is an AbortError: nothing to do. Anything else: show the menu.
      if (fromButton && (e as DOMException)?.name !== 'AbortError') { this.place(); this.open.set(true); }
    }
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void { if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close(); }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.open()) this.close(true); }
}
