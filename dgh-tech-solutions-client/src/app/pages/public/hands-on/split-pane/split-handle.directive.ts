import { Directive, ElementRef, HostListener, inject, input, model } from '@angular/core';

/**
 * A draggable divider between two panes (the diagram and the write-up, the brief and the rest, or
 * the editor and the output below it). Put it on the element between them; `width` is the size in px
 * of the pane AFTER the handle (side 'after', the default) or BEFORE it (side 'before'). With
 * orientation 'horizontal' the handle is a horizontal bar and `width` is that pane's height.
 *
 * Mouse/touch: drag. Keyboard: arrows (Shift = bigger steps), Home/End.
 * Double-click puts the default size back; a default of 0 means "the layout's own size" (`width` 0).
 * The size is remembered in this browser.
 */
@Directive({
  selector: '[appSplitHandle]',
  standalone: true,
  host: {
    role: 'separator',
    tabindex: '0',
    // A vertical bar separates panes side by side; a horizontal bar, panes above and below.
    '[attr.aria-orientation]': "orientation() === 'horizontal' ? 'horizontal' : 'vertical'",
    '[attr.aria-valuenow]': 'width() || null',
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
  /** Which side of the handle the sized pane is on. */
  readonly side = input<'after' | 'before'>('after');
  /** 'vertical': panes side by side (drag left/right). 'horizontal': panes stacked (drag up/down). */
  readonly orientation = input<'vertical' | 'horizontal'>('vertical');

  private el = inject(ElementRef<HTMLElement>);
  dragging = false;
  private startPos = 0;
  private startW = 0;

  constructor() {
    queueMicrotask(() => {
      const key = this.storageKey();
      if (!key) return;
      try { const v = Number(localStorage.getItem(key)); if (v) this.width.set(this.clamp(v)); } catch { /* storage unavailable */ }
    });
  }

  private get stacked(): boolean { return this.orientation() === 'horizontal'; }

  maxWidth(): number {
    const box = this.el.nativeElement.parentElement?.getBoundingClientRect();
    const size = box ? (this.stacked ? box.height : box.width) : 1200;
    return Math.max(this.min(), Math.round(size * this.maxShare()));
  }
  private clamp(w: number): number { return Math.round(Math.min(this.maxWidth(), Math.max(this.min(), w))); }
  private set(w: number): void {
    this.width.set(this.clamp(w));
    const key = this.storageKey();
    if (key) { try { localStorage.setItem(key, String(this.width())); } catch { /* storage unavailable */ } }
  }
  /** The pane's size now: the stored one, or (while it's 0, "the layout's own size") its measured size. */
  private current(): number {
    if (this.width()) return this.width();
    const host = this.el.nativeElement as HTMLElement;
    const pane = this.side() === 'after' ? host.nextElementSibling : host.previousElementSibling;
    const box = pane?.getBoundingClientRect();
    return box ? Math.round(this.stacked ? box.height : box.width) : this.min();
  }

  @HostListener('pointerdown', ['$event'])
  down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    this.dragging = true;
    this.startPos = this.stacked ? e.clientY : e.clientX;
    this.startW = this.current();
    this.el.nativeElement.setPointerCapture?.(e.pointerId);
  }
  @HostListener('pointermove', ['$event'])
  move(e: PointerEvent): void {
    // The pane after the handle (right or below) grows when you drag toward the start (left or up).
    if (!this.dragging) return;
    const pos = this.stacked ? e.clientY : e.clientX;
    this.set(this.startW + (this.startPos - pos) * (this.side() === 'after' ? 1 : -1));
  }
  @HostListener('pointerup') @HostListener('pointercancel')
  up(): void { this.dragging = false; }

  @HostListener('dblclick') reset(): void {
    if (this.defaultWidth()) { this.set(this.defaultWidth()); return; }
    this.width.set(0);
    const key = this.storageKey();
    if (key) { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } }
  }

  @HostListener('keydown', ['$event'])
  key(e: KeyboardEvent): void {
    const step = (e.shiftKey ? 80 : 24) * (this.side() === 'after' ? 1 : -1);
    const [grow, shrink] = this.stacked ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (e.key === grow) this.set(this.current() + step);
    else if (e.key === shrink) this.set(this.current() - step);
    else if (e.key === 'Home') this.set(this.maxWidth());
    else if (e.key === 'End') this.set(this.min());
    else return;
    e.preventDefault();
  }
}
