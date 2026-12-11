import { Directive, ElementRef, HostListener, inject, input, model } from '@angular/core';

/**
 * A draggable divider between two panes (the diagram and the write-up). Put it on the element
 * between them; `width` is the size in px of the pane AFTER the handle.
 *
 * Mouse/touch: drag. Keyboard: Left/Right arrows (Shift = bigger steps), Home/End.
 * Double-click puts the default width back. The width is remembered in this browser.
 */
@Directive({
  selector: '[appSplitHandle]',
  standalone: true,
  host: {
    role: 'separator',
    tabindex: '0',
    'aria-orientation': 'vertical',
    '[attr.aria-valuenow]': 'width()',
    '[attr.aria-valuemin]': 'min()',
    '[attr.aria-valuemax]': 'maxWidth()',
    '[class.is-dragging]': 'dragging',
  },
})
export class SplitHandleDirective {
  readonly width = model.required<number>();
  readonly min = input(260);
  /** Largest share of the container the pane may take. */
  readonly maxShare = input(0.6);
  readonly defaultWidth = input(380);
  /** localStorage key; empty = don't remember. */
  readonly storageKey = input('');

  private el = inject(ElementRef<HTMLElement>);
  dragging = false;
  private startX = 0;
  private startW = 0;

  constructor() {
    queueMicrotask(() => {
      const key = this.storageKey();
      if (!key) return;
      try { const v = Number(localStorage.getItem(key)); if (v) this.width.set(this.clamp(v)); } catch { /* storage unavailable */ }
    });
  }

  maxWidth(): number {
    const box = this.el.nativeElement.parentElement?.getBoundingClientRect().width ?? 1200;
    return Math.max(this.min(), Math.round(box * this.maxShare()));
  }
  private clamp(w: number): number { return Math.round(Math.min(this.maxWidth(), Math.max(this.min(), w))); }
  private set(w: number): void {
    this.width.set(this.clamp(w));
    const key = this.storageKey();
    if (key) { try { localStorage.setItem(key, String(this.width())); } catch { /* storage unavailable */ } }
  }

  @HostListener('pointerdown', ['$event'])
  down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    this.dragging = true;
    this.startX = e.clientX;
    this.startW = this.width();
    this.el.nativeElement.setPointerCapture?.(e.pointerId);
  }
  @HostListener('pointermove', ['$event'])
  move(e: PointerEvent): void {
    // The pane is to the right of the handle: dragging left makes it wider.
    if (this.dragging) this.set(this.startW + (this.startX - e.clientX));
  }
  @HostListener('pointerup') @HostListener('pointercancel')
  up(): void { this.dragging = false; }

  @HostListener('dblclick') reset(): void { this.set(this.defaultWidth()); }

  @HostListener('keydown', ['$event'])
  key(e: KeyboardEvent): void {
    const step = e.shiftKey ? 80 : 24;
    if (e.key === 'ArrowLeft') this.set(this.width() + step);
    else if (e.key === 'ArrowRight') this.set(this.width() - step);
    else if (e.key === 'Home') this.set(this.maxWidth());
    else if (e.key === 'End') this.set(this.min());
    else return;
    e.preventDefault();
  }
}
