import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ArrowLeft, ArrowRight, BadgePercent, BarChart3, BookOpen, Briefcase, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronUp, CircleCheck, CircleX, Code, Copy, Download, ExternalLink, Eye, EyeOff, FileText, FolderKanban, Gauge,
  GraduationCap, Handshake, Inbox, LayoutDashboard, LayoutTemplate, Link, Lock, LogOut, Mail, Megaphone, Menu, Pencil,
  Phone, Plus, QrCode, RefreshCw, Search, Settings, ShoppingCart, SlidersHorizontal, Star, Trash2, TrendingUp, Upload,
  Users, Wallet, Wrench, X, Archive, ArrowDown, ArrowUp, Clock, Play, Reply, RotateCcw, Share2, TriangleAlert, Info,
} from 'lucide';

/** Lucide's format: a list of [svg tag, attributes] drawn in a 24 × 24 box. */
type IconNode = [string, Record<string, string | number>][];

/**
 * The UI icon set (Lucide, ISC licence). Only icons listed here are bundled. Use these instead of
 * emoji or text symbols (✓ ✕ ✎ ★ ◉), which render differently on every device.
 */
const ICONS = {
  'archive': Archive, 'arrow-down': ArrowDown, 'arrow-up': ArrowUp, 'clock': Clock, 'play': Play, 'reply': Reply,
  'rotate-ccw': RotateCcw, 'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'badge-percent': BadgePercent,
  'bar-chart': BarChart3, 'book-open': BookOpen, 'briefcase': Briefcase, 'check': Check, 'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, 'chevron-up': ChevronUp, 'circle-check': CircleCheck,
  'circle-x': CircleX, 'code': Code, 'copy': Copy, 'download': Download, 'external-link': ExternalLink, 'eye': Eye,
  'eye-off': EyeOff, 'file-text': FileText, 'folder-kanban': FolderKanban, 'gauge': Gauge, 'graduation-cap': GraduationCap,
  'handshake': Handshake, 'inbox': Inbox, 'layout-dashboard': LayoutDashboard, 'layout-template': LayoutTemplate,
  'link': Link, 'lock': Lock, 'log-out': LogOut, 'mail': Mail, 'megaphone': Megaphone, 'menu': Menu, 'pencil': Pencil,
  'phone': Phone, 'plus': Plus, 'qr-code': QrCode, 'refresh': RefreshCw, 'search': Search, 'settings': Settings, 'share': Share2,
  'shopping-cart': ShoppingCart, 'sliders': SlidersHorizontal, 'star': Star, 'trash': Trash2, 'trending-up': TrendingUp,
  'upload': Upload, 'users': Users, 'wallet': Wallet, 'wrench': Wrench, 'x': X, 'triangle-alert': TriangleAlert, 'info': Info,
} as const;

export type IconName = keyof typeof ICONS;

/**
 *   <app-icon name="pencil" />            16px, inherits the text colour, hidden from screen readers
 *   <app-icon name="star" [size]="14" [filled]="true" />
 *   <app-icon name="x" label="Close" />   labelled icon (only when it isn't next to visible text)
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'app-icon' },
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" [attr.fill]="filled() ? 'currentColor' : 'none'"
         stroke="currentColor" [attr.stroke-width]="stroke()" stroke-linecap="round" stroke-linejoin="round"
         [attr.aria-hidden]="label() ? null : 'true'" [attr.role]="label() ? 'img' : null" [attr.aria-label]="label() || null"
         focusable="false">
      @for (el of node(); track $index) {
        @switch (el[0]) {
          @case ('path') { <svg:path [attr.d]="el[1]['d']" /> }
          @case ('circle') { <svg:circle [attr.cx]="el[1]['cx']" [attr.cy]="el[1]['cy']" [attr.r]="el[1]['r']" /> }
          @case ('rect') { <svg:rect [attr.x]="el[1]['x']" [attr.y]="el[1]['y']" [attr.width]="el[1]['width']" [attr.height]="el[1]['height']" [attr.rx]="el[1]['rx']" [attr.ry]="el[1]['ry']" /> }
          @case ('line') { <svg:line [attr.x1]="el[1]['x1']" [attr.y1]="el[1]['y1']" [attr.x2]="el[1]['x2']" [attr.y2]="el[1]['y2']" /> }
          @case ('polyline') { <svg:polyline [attr.points]="el[1]['points']" /> }
          @case ('polygon') { <svg:polygon [attr.points]="el[1]['points']" /> }
        }
      }
    </svg>
  `,
  styles: [`:host { display: inline-flex; flex-shrink: 0; line-height: 0; vertical-align: middle; } svg { display: block; }`],
})
export class IconComponent {
  readonly name   = input.required<IconName>();
  readonly size   = input(16);
  readonly stroke = input(2);
  readonly filled = input(false);
  readonly label  = input('');

  readonly node = computed(() => ICONS[this.name()] as unknown as IconNode);
}
