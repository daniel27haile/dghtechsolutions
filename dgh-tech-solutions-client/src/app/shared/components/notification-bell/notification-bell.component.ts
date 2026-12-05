import { Component, DestroyRef, ElementRef, HostListener, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs/operators';
import { DueAlertsService } from '../../../core/services/due-alerts.service';
import { DueAlert, DueAlertKind, relativeDueLabel } from '../../../core/utils/due-alerts';
import { formatCalendarDate } from '../../../core/utils/dates';

const KIND_LABEL: Record<DueAlertKind, string> = {
  task: 'Task', study: 'Study task', interview: 'Interview', followup: 'Follow-up',
};
/** Upcoming items can be many; the panel keeps them short and links to the full list. */
const SOON_LIMIT = 8;

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './notification-bell.component.html',
  styleUrls: ['./notification-bell.component.scss'],
})
export class NotificationBellComponent {
  readonly svc = inject(DueAlertsService);
  private host: ElementRef<HTMLElement> = inject(ElementRef);

  /** Lets the navbar close its other menus when the bell opens. */
  readonly opened = output<void>();

  open = signal(false);
  /** Phones: the panel is pinned under the header, full width. */
  panelTop = signal<number | null>(null);
  readonly soonLimit = SOON_LIMIT;

  constructor() {
    inject(Router).events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.close());
  }

  toggle(): void {
    if (this.open()) { this.close(); return; }
    this.svc.refreshIfStale();
    this.positionPanel();
    this.open.set(true);
    this.opened.emit();
  }

  close(): void { this.open.set(false); }

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(ev.target as Node)) this.close();
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (!this.open()) return;
    this.close();
    this.host.nativeElement.querySelector<HTMLButtonElement>('.bell__btn')?.focus();
  }

  @HostListener('window:resize')
  onResize(): void { if (this.open()) this.positionPanel(); }

  private positionPanel(): void {
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 640px)').matches) {
      this.panelTop.set(null);
      return;
    }
    const header = this.host.nativeElement.closest('header');
    this.panelTop.set(Math.round((header?.getBoundingClientRect().bottom ?? 64) + 8));
  }

  badgeLabel(): string {
    const n = this.svc.unseenCount();
    return n ? `Reminders, ${n} new` : 'Reminders';
  }

  kindLabel(a: DueAlert): string { return KIND_LABEL[a.kind]; }
  when(a: DueAlert): string { return relativeDueLabel(a); }
  date(a: DueAlert): string {
    return formatCalendarDate(a.day, { weekday: 'short', month: 'short', day: 'numeric' });
  }
  isNew(a: DueAlert): boolean { return !this.svc.isSeen(a); }
}
