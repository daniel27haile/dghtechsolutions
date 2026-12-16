/**
 * Draws the free drawings (design.json "sketch") inside the canvas, under the blocks, so they pan and
 * zoom with the diagram. Presentation only: it reports pointer-downs on an item or a handle, and text
 * edits; the design canvas owns the gestures and the document.
 *
 * Unfilled shapes only react on their outline, so clicks inside a region box still reach the canvas.
 */
import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, computed, effect, input, output, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  ConnectorGeo, Pt, SKETCH_SIDES, SketchItem, SketchSide, anchorPoint, colorHex, connectorGeometry, fontFamily, fontPx, hasBox, headsOf, sketchBounds, strokePath,
  textAlign, wireWidth,
} from '../runtime/design/sketch';
import { groupColor, sketchIcon } from './sketch-icons';
import { brandFallbackLabel, brandIcon, brandIconUrl, isBrandIconId, loadBrandIcons } from './arch-icons';
import { SkIconComponent } from './sk-icon.component';

/** v0, v1…: a bend point; a0, a1…: the middle of a part of the wire (drag to add a bend point there). */
export type SketchHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'p0' | 'p1' | 'mid' | `v${number}` | `a${number}`;
export interface SketchPointer { event: PointerEvent; id: string; handle: SketchHandle; }

export type TextFormatKey = 'bold' | 'italic' | 'underline' | 'bigger' | 'smaller';

@Component({
  selector: 'app-sketch-layer',
  standalone: true,
  imports: [NgTemplateOutlet, SkIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'dc-sketch', '[class.is-interactive]': 'interactive()' },
  template: `
    <svg class="dc-sketch__svg" width="1" height="1" overflow="visible" aria-hidden="true">
      @for (s of items(); track s.id) {
        <svg:g class="dc-sk dc-sk--{{ s.kind }}" [class.is-filled]="s.fill" [class.is-selected]="s.id === selectedId()" [class.is-target]="targets().includes(s.id)"
               (pointerdown)="down($event, s.id, 'move')" (mousedown)="stop($event)" (touchstart)="stop($event)" (dblclick)="dbl($event, s.id)">
          <ng-container *ngTemplateOutlet="shape; context: { $implicit: s }" />
        </svg:g>
      }
      @if (draft(); as d) {
        <svg:g class="dc-sk dc-sk--draft dc-sk--{{ d.kind }}"><ng-container *ngTemplateOutlet="shape; context: { $implicit: d }" /></svg:g>
      }
      <!-- Side anchors of the shapes a wire can attach to (the Wire tool, or while dragging a wire's end). -->
      @for (id of anchorIds(); track id) {
        @if (boxById(id); as t) {
          @for (side of sides; track side) {
            @let a = anchor(t, side);
            <svg:circle class="dc-sk__anchor" [class.is-active]="activeAnchor()?.id === id && activeAnchor()?.side === side" r="5" [attr.cx]="a.x" [attr.cy]="a.y" />
          }
        }
      }
      <!-- Quick connect: four dots outside the selected shape or block; drag one to draw a wire from that side. -->
      @if (interactive() && connectFrom(); as cf) {
        @for (side of sides; track side) {
          @let q = quickDot(cf, side);
          <svg:g class="dc-sk__qc" (pointerdown)="quick($event, cf.id, side)" (mousedown)="stop($event)" (touchstart)="stop($event)">
            <svg:title>Drag to connect</svg:title>
            <svg:circle class="dc-sk__qc-hit" r="11" [attr.cx]="q.x" [attr.cy]="q.y" />
            <svg:circle class="dc-sk__qc-dot" r="5.5" [attr.cx]="q.x" [attr.cy]="q.y" />
          </svg:g>
        }
      }
      @if (selected(); as s) {
        @if (interactive()) {
          @if (box(s)) {
            @let b = bounds(s);
            <svg:rect class="dc-sk__sel" [attr.x]="b.x - 6" [attr.y]="b.y - 6" [attr.width]="b.w + 12" [attr.height]="b.h + 12" rx="4" />
            @for (h of corners; track h) {
              <svg:rect class="dc-sk__handle dc-sk__handle--{{ h }}" width="10" height="10"
                        [attr.x]="(h === 'nw' || h === 'sw' ? b.x : b.x + b.w) - 5" [attr.y]="(h === 'nw' || h === 'ne' ? b.y : b.y + b.h) - 5"
                        (pointerdown)="down($event, s.id, h)" (mousedown)="stop($event)" (touchstart)="stop($event)" />
            }
          } @else if (s.kind === 'line' || s.kind === 'arrow') {
            @let g = geo(s);
            <!-- Ends (drag onto a shape or one of its side anchors to attach) and the middle (drag to bend). -->
            <svg:circle class="dc-sk__handle dc-sk__handle--end" [class.is-attached]="!!s.from" r="6" [attr.cx]="g.p0.x" [attr.cy]="g.p0.y"
                        (pointerdown)="down($event, s.id, 'p0')" (mousedown)="stop($event)" (touchstart)="stop($event)" />
            <svg:circle class="dc-sk__handle dc-sk__handle--end" [class.is-attached]="!!s.to" r="6" [attr.cx]="g.p1.x" [attr.cy]="g.p1.y"
                        (pointerdown)="down($event, s.id, 'p1')" (mousedown)="stop($event)" (touchstart)="stop($event)" />
            @if (s.route === 'elbow') {
              @if (g.bendAxis !== 'none') {
                <svg:rect class="dc-sk__handle dc-sk__handle--mid dc-sk__handle--{{ g.bendAxis }}" width="11" height="11" [attr.x]="g.mid.x - 5.5" [attr.y]="g.mid.y - 5.5"
                          [attr.transform]="'rotate(45 ' + g.mid.x + ' ' + g.mid.y + ')'"
                          (pointerdown)="down($event, s.id, 'mid')" (mousedown)="stop($event)" (touchstart)="stop($event)" />
              }
            } @else {
              <!-- "+" in the middle of each part: drag it to add a bend point. Bend points: drag to move, double-click to remove. -->
              @for (m of g.segMids; track $index) {
                <svg:g class="dc-sk__add" (pointerdown)="down($event, s.id, $any('a' + $index))" (mousedown)="stop($event)" (touchstart)="stop($event)">
                  <svg:circle r="6" [attr.cx]="m.x" [attr.cy]="m.y" />
                  <svg:path [attr.d]="'M' + (m.x - 3) + ' ' + m.y + 'h6M' + m.x + ' ' + (m.y - 3) + 'v6'" />
                </svg:g>
              }
              @for (v of g.via; track $index) {
                <svg:circle class="dc-sk__handle dc-sk__handle--via" r="5.5" [attr.cx]="v.x" [attr.cy]="v.y"
                            (pointerdown)="down($event, s.id, $any('v' + $index))" (dblclick)="dropVia($event, s.id, $index)"
                            (mousedown)="stop($event)" (touchstart)="stop($event)" />
              }
            }
          } @else {
            @let b = bounds(s);
            <svg:rect class="dc-sk__sel" [attr.x]="b.x - 6" [attr.y]="b.y - 6" [attr.width]="b.w + 12" [attr.height]="b.h + 12" rx="4" />
          }
        }
      }
    </svg>

    <ng-template #shape let-s>
      @let c = hex(s);
      @switch (s.kind) {
        @case ('rect') {
          <svg:rect class="dc-sk__hit" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" rx="8" />
          <svg:rect class="dc-sk__line" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" rx="8"
                    [attr.stroke]="c" [attr.fill]="s.fill ? c : 'none'" [class.is-dashed]="s.dashed" />
          <ng-container *ngTemplateOutlet="boxLabel; context: { $implicit: s }" />
        }
        @case ('ellipse') {
          <svg:ellipse class="dc-sk__hit" [attr.cx]="s.x + s.w / 2" [attr.cy]="s.y + s.h / 2" [attr.rx]="s.w / 2" [attr.ry]="s.h / 2" />
          <svg:ellipse class="dc-sk__line" [attr.cx]="s.x + s.w / 2" [attr.cy]="s.y + s.h / 2" [attr.rx]="s.w / 2" [attr.ry]="s.h / 2"
                       [attr.stroke]="c" [attr.fill]="s.fill ? c : 'none'" [class.is-dashed]="s.dashed" />
          <ng-container *ngTemplateOutlet="boxLabel; context: { $implicit: s }" />
        }
        @case ('line') { <ng-container *ngTemplateOutlet="wire; context: { $implicit: s }" /> }
        @case ('arrow') { <ng-container *ngTemplateOutlet="wire; context: { $implicit: s }" /> }
        @case ('pen') {
          <svg:path class="dc-sk__hit" [attr.d]="pen(s)" />
          <svg:path class="dc-sk__line dc-sk__pen" [attr.d]="pen(s)" [attr.stroke]="c" fill="none" />
        }
        @case ('icon') {
          <svg:rect class="dc-sk__hit dc-sk__hit--box" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" />
          @if (isBrand(s)) {
            <!-- Official icon: the provider's own file, original colours, never stretched. -->
            <svg:image class="dc-sk__brand" [attr.href]="brandUrl(s)" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h"
                       preserveAspectRatio="xMidYMid meet" />
            <svg:foreignObject [attr.x]="s.x + s.w / 2 - capW(s) / 2" [attr.y]="s.y + s.h + 4" [attr.width]="capW(s)" height="48">
              @if (s.id === editingId()) {
                <textarea #editor class="dc-sk__edit dc-sk__edit--caption" [style]="textCss(s)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Caption" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
              } @else {
                <div class="dc-sk__name" [style]="textCss(s)"><span>{{ s.text ?? brandLabel(s) }}</span></div>
              }
            </svg:foreignObject>
          } @else {
            @let ic = icon(s);
            @let col = iconColor(s);
            @let k = Math.min(s.w, s.h) * 0.62 / 24;
            <svg:rect class="dc-sk__tile" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" [attr.rx]="Math.min(s.w, s.h) * 0.2"
                      [attr.fill]="col" [attr.stroke]="col" />
            @if (ic) {
              <svg:g class="dc-sk__icon" appSkIcon [node]="ic.node" [attr.stroke]="col"
                     [attr.transform]="'translate(' + (s.x + (s.w - 24 * k) / 2) + ' ' + (s.y + (s.h - 24 * k) / 2) + ') scale(' + k + ')'" />
            }
            <svg:foreignObject [attr.x]="s.x + s.w / 2 - capW(s) / 2" [attr.y]="s.y + s.h + 4" [attr.width]="capW(s)" height="48">
              @if (s.id === editingId()) {
                <textarea #editor class="dc-sk__edit dc-sk__edit--caption" [style]="textCss(s)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Caption" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
              } @else {
                <div class="dc-sk__name" [style]="textCss(s)"><span>{{ s.text ?? ic?.label ?? '' }}</span></div>
              }
            </svg:foreignObject>
          }
        }
        @case ('text') {
          <svg:rect class="dc-sk__hit dc-sk__hit--box" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" />
          <svg:foreignObject [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h">
            @if (s.id === editingId()) {
<textarea #editor class="dc-sk__edit" [style]="textCss(s, true)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Text" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
            } @else {
              <div class="dc-sk__text" [style]="textCss(s, true)">{{ s.text || 'Text' }}</div>
            }
          </svg:foreignObject>
        }
        @case ('note') {
          <svg:rect class="dc-sk__note" [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h" rx="4" [attr.stroke]="c" />
          <svg:foreignObject [attr.x]="s.x" [attr.y]="s.y" [attr.width]="s.w" [attr.height]="s.h">
            @if (s.id === editingId()) {
<textarea #editor class="dc-sk__edit dc-sk__edit--note" [style]="textCss(s)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Note" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
            } @else {
              <div class="dc-sk__text dc-sk__text--note" [style]="textCss(s)">{{ s.text || 'Double-click to write' }}</div>
            }
          </svg:foreignObject>
        }
      }
    </ng-template>

    <!-- A wire (line or arrow): its path, arrowheads and label. -->
    <ng-template #wire let-s>
      @let c = hex(s);
      @let g = geo(s);
      @let h = heads(s);
      <svg:path class="dc-sk__hit dc-sk__hit--path" [attr.d]="g.d" [style.stroke-width]="width(s) + 14" />
      <svg:path class="dc-sk__line dc-sk__wire" [attr.d]="g.d" fill="none" [attr.stroke]="c" [style.stroke-width]="width(s)" [class.is-dashed]="s.dashed" />
      @if (h.end) { <svg:path class="dc-sk__head" [attr.d]="head(g.beforeEnd, g.p1, width(s))" [attr.fill]="c" [attr.stroke]="c" /> }
      @if (h.start) { <svg:path class="dc-sk__head" [attr.d]="head(g.afterStart, g.p0, width(s))" [attr.fill]="c" [attr.stroke]="c" /> }
      @if (s.text || s.id === editingId()) {
        <!-- While the wire is selected, the label moves up so the bend handle under it stays visible. -->
        <svg:foreignObject [attr.x]="g.mid.x - 110" [attr.y]="g.mid.y - 40 - (s.id === selectedId() && interactive() && s.id !== editingId() ? 22 : 0)" width="220" height="80">
          @if (s.id === editingId()) {
            <div class="dc-sk__wlabel">
              <textarea #editor class="dc-sk__edit dc-sk__edit--wire" rows="1" [style]="textCss(s, true)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Wire label" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
            </div>
          } @else {
            <div class="dc-sk__wlabel"><span [style]="textCss(s, true)" [style.border-color]="c">{{ s.text }}</span></div>
          }
        </svg:foreignObject>
      }
    </ng-template>

    <!-- The label inside a rectangle or circle: wraps, centred vertically, formatted like text. -->
    <ng-template #boxLabel let-s>
      @if (s.text || s.id === editingId()) {
        <svg:foreignObject [attr.x]="s.x + 6" [attr.y]="s.y + 4" [attr.width]="Math.max(10, s.w - 12)" [attr.height]="Math.max(10, s.h - 8)">
          @if (s.id === editingId()) {
            <textarea #editor class="dc-sk__edit dc-sk__edit--label" [style]="textCss(s, true)" [value]="s.text ?? ''" maxlength="300"
                        aria-label="Label" (blur)="textDone.emit({ id: s.id, text: $any($event.target).value })"
                        (keydown)="editKey($event, s.id)" (pointerdown)="$event.stopPropagation()" (mousedown)="stop($event)"></textarea>
          } @else {
            <div class="dc-sk__boxlabel" [style]="textCss(s, true)"><span>{{ s.text }}</span></div>
          }
        </svg:foreignObject>
      }
    </ng-template>
  `,
})
export class SketchLayerComponent {
  readonly items = input.required<SketchItem[]>();
  readonly draft = input<SketchItem | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly editingId = input<string | null>(null);
  /** Shapes to highlight: where a line being drawn or dragged will attach. */
  readonly targets = input<string[]>([]);
  /** Shapes whose four side anchors show, and the anchor a wire end will snap to. */
  readonly anchorIds = input<string[]>([]);
  readonly activeAnchor = input<{ id: string; side: SketchSide } | null>(null);
  /** The design's blocks as boxes, so wires can attach to them too. */
  readonly boxes = input<SketchItem[]>([]);
  /** The selected shape or block that shows quick-connect dots. */
  readonly connectFrom = input<SketchItem | null>(null);
  readonly quickWire = output<{ event: PointerEvent; id: string; side: SketchSide }>();
  private readonly all = computed(() => [...this.items(), ...this.boxes()]);
  /** False when read-only or while a drawing tool is active (the draw surface takes the pointer). */
  readonly interactive = input(true);
  readonly pointer = output<SketchPointer>();
  readonly editText = output<string>();
  readonly textDone = output<{ id: string; text: string }>();
  /** Double-click on a bend point removes it. */
  readonly removeVia = output<{ id: string; index: number }>();
  /** Ctrl/⌘+B, I, U and Ctrl/⌘+Shift+> / < while typing. */
  readonly format = output<{ id: string; key: TextFormatKey }>();

  readonly Math = Math;
  readonly corners: SketchHandle[] = ['nw', 'ne', 'sw', 'se'];
  readonly sides = SKETCH_SIDES;
  readonly anchor = anchorPoint;
  readonly heads = headsOf;
  readonly width = wireWidth;
  readonly bounds = sketchBounds;
  private editor = viewChild<ElementRef<HTMLTextAreaElement>>('editor');

  constructor() {
    // Focus the text box as soon as editing starts.
    effect(() => { const el = this.editor()?.nativeElement; if (el) queueMicrotask(() => { el.focus(); el.select(); }); });
    // Official icons need the manifest for their names.
    effect(() => { if (this.items().some(s => isBrandIconId(s.icon))) void loadBrandIcons(); });
  }

  boxById(id: string): SketchItem | null { return this.all().find(s => s.id === id && hasBox(s.kind)) ?? null; }
  selected(): SketchItem | null { const id = this.selectedId(); return id ? this.items().find(s => s.id === id) ?? null : null; }
  box(s: SketchItem): boolean { return hasBox(s.kind); }
  hex(s: SketchItem): string { return colorHex(s.color); }
  px(s: SketchItem): number { return fontPx(s); }
  /** CSS for an item's text. `colored`: use the item's colour (notes and captions keep their own ink). */
  textCss(s: SketchItem, colored = false): Record<string, string> {
    return {
      'font-size': fontPx(s) + 'px', 'font-family': fontFamily(s), 'font-weight': s.bold ? '700' : '500',
      'font-style': s.italic ? 'italic' : 'normal', 'text-decoration': s.underline ? 'underline' : 'none', 'text-align': textAlign(s),
      ...(colored ? { color: colorHex(s.color) } : {}),
    };
  }
  icon(s: SketchItem) { return sketchIcon(s.icon); }
  /** Caption width: a bit wider than the icon, so long names wrap onto 2–3 lines. */
  capW(s: SketchItem): number { return Math.max(110, (s.w ?? 48) + 56); }
  isBrand(s: SketchItem): boolean { return isBrandIconId(s.icon); }
  brandUrl(s: SketchItem): string { return brandIconUrl(s.icon!); }
  brandLabel(s: SketchItem): string { return brandIcon(s.icon)?.label ?? brandFallbackLabel(s.icon!); }
  /** Generic icons use their group's colour unless the learner picked one. */
  iconColor(s: SketchItem): string { return s.color ? colorHex(s.color) : groupColor(this.icon(s)?.group); }
  pen(s: SketchItem): string {
    const p = s.points ?? [];
    return strokePath(p.map((v, i) => v + (i % 2 ? s.y : s.x)));
  }
  geo(s: SketchItem): ConnectorGeo { return connectorGeometry(s, this.all()); }
  /** A quick-connect dot: a little further out than the side anchor. */
  quickDot(s: SketchItem, side: SketchSide): Pt {
    const a = anchorPoint(s, side), o = 14;
    return side === 'l' ? { x: a.x - o, y: a.y } : side === 'r' ? { x: a.x + o, y: a.y } : side === 't' ? { x: a.x, y: a.y - o } : { x: a.x, y: a.y + o };
  }
  quick(event: PointerEvent, id: string, side: SketchSide): void {
    if (!this.interactive() || event.button > 0) return;
    event.stopPropagation(); event.preventDefault();
    this.quickWire.emit({ event, id, side });
  }
  dropVia(event: MouseEvent, id: string, index: number): void {
    if (!this.interactive()) return;
    event.stopPropagation(); event.preventDefault();
    this.removeVia.emit({ id, index });
  }
  /** An arrowhead at `to`, pointing in the direction from `from`; bigger on thicker wires. */
  head(from: Pt, to: Pt, width = 2): string {
    const a = Math.atan2(to.y - from.y, to.x - from.x), len = 9 + width * 1.6, spread = 0.45;
    const l = { x: to.x - len * Math.cos(a - spread), y: to.y - len * Math.sin(a - spread) };
    const r = { x: to.x - len * Math.cos(a + spread), y: to.y - len * Math.sin(a + spread) };
    return `M${to.x} ${to.y} L${l.x} ${l.y} L${r.x} ${r.y} Z`;
  }

  down(event: PointerEvent, id: string, handle: SketchHandle): void {
    if (!this.interactive() || event.button > 0) return;
    event.stopPropagation();
    this.pointer.emit({ event, id, handle });
  }
  /** Double-click edits the text; it must not also zoom the canvas (the library zooms on double-click). */
  dbl(event: MouseEvent, id: string): void {
    if (!this.interactive()) return;
    event.stopPropagation();
    event.preventDefault();
    this.editText.emit(id);
  }
  /** Keep the canvas library from starting a pan (it listens to mousedown / touchstart). */
  stop(event: Event): void { if (this.interactive()) event.stopPropagation(); }
  editKey(event: KeyboardEvent, id: string): void {
    event.stopPropagation();
    const mod = event.metaKey || event.ctrlKey, k = event.key.toLowerCase();
    if (mod && (k === 'b' || k === 'i' || k === 'u')) { event.preventDefault(); this.format.emit({ id, key: k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline' }); return; }
    if (mod && event.shiftKey && (event.key === '>' || event.key === '.' || event.key === '<' || event.key === ',')) {
      event.preventDefault(); this.format.emit({ id, key: event.key === '>' || event.key === '.' ? 'bigger' : 'smaller' }); return;
    }
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
      this.textDone.emit({ id, text: (event.target as HTMLTextAreaElement).value });
    }
  }
}
