import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconNode } from './sketch-icons';

/** Draws a Lucide icon (24 × 24 units) inside an SVG: use on a <g>, e.g. <svg:g appSkIcon [node]="…" />. */
@Component({
  selector: 'g[appSkIcon]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (el of node(); track $index) {
      @switch (el[0]) {
        @case ('path') { <svg:path [attr.d]="el[1]['d']" /> }
        @case ('circle') { <svg:circle [attr.cx]="el[1]['cx']" [attr.cy]="el[1]['cy']" [attr.r]="el[1]['r']" /> }
        @case ('ellipse') { <svg:ellipse [attr.cx]="el[1]['cx']" [attr.cy]="el[1]['cy']" [attr.rx]="el[1]['rx']" [attr.ry]="el[1]['ry']" /> }
        @case ('rect') { <svg:rect [attr.x]="el[1]['x']" [attr.y]="el[1]['y']" [attr.width]="el[1]['width']" [attr.height]="el[1]['height']" [attr.rx]="el[1]['rx']" [attr.ry]="el[1]['ry']" /> }
        @case ('line') { <svg:line [attr.x1]="el[1]['x1']" [attr.y1]="el[1]['y1']" [attr.x2]="el[1]['x2']" [attr.y2]="el[1]['y2']" /> }
        @case ('polyline') { <svg:polyline [attr.points]="el[1]['points']" /> }
        @case ('polygon') { <svg:polygon [attr.points]="el[1]['points']" /> }
      }
    }
  `,
})
export class SkIconComponent {
  readonly node = input.required<IconNode>();
}
