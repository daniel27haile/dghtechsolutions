import {
  Component, DestroyRef, ElementRef, HostListener, OnDestroy, OnInit, computed, effect, inject, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, NgOptimizedImage } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SettingsService } from '../../../core/services/settings.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { CartService } from '../../../core/services/cart.service';
import { CourseService } from '../../../core/services/course.service';
import { Course, CourseCategory, UpcomingCohort } from '../../../core/models';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { returnUrlFrom } from '../../../core/utils/return-url';
import { whenIdle } from '../../../core/utils/when-idle';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NgOptimizedImage, DatePipe, NotificationBellComponent],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss'],
})
export class NavbarComponent implements OnInit, OnDestroy {
  scrolled   = signal(false);
  menuOpen   = signal(false);   // mobile drawer
  megaOpen   = signal(false);   // desktop courses menu
  userOpen   = signal(false);   // account dropdown
  mobileCoursesOpen = signal(false);
  logoText   = signal('DGH Tech');
  phone      = signal('');
  email      = signal('');

  categories = signal<CourseCategory[]>([]);
  featured   = signal<Course[]>([]);
  nextCohort = signal<UpcomingCohort | null>(null);
  counts     = signal({ live: 0, self: 0 });

  private destroyRef = inject(DestroyRef);
  private router = inject(Router);

  /** Current URL, for highlighting links that routerLinkActive can't express. */
  private url = signal(this.router.url);
  /** Study materials: the learning hub's materials tab, or a study material's own page. */
  readonly inMaterials = computed(() => /^\/resources(\/[^?#]+|\?(.*&)?tab=materials(&|#|$))/.test(this.url()));
  /** My learning: anywhere in the workspace or the course player. */
  readonly inLearning = computed(() => /^\/(workspace|learn)(\/|\?|#|$)/.test(this.url()));

  /** "Sign in" brings people back to the page they were on (see returnUrlFrom). */
  signInParams(): Record<string, string> {
    const back = returnUrlFrom(this.router.url);
    return back ? { returnUrl: back } : {};
  }
  private host = inject(ElementRef<HTMLElement>);
  private courseSvc = inject(CourseService);
  private megaTimer?: ReturnType<typeof setTimeout>;

  cartSvc = inject(CartService);

  constructor(
    private settingsService: SettingsService,
    public  userAuth:        UserAuthService,
  ) {
    whenIdle(() => this.loadCourseMenu());
    effect(() => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = this.menuOpen() ? 'hidden' : '';
      }
    });
  }

  ngOnInit(): void {
    this.settingsService.get().subscribe();
    this.settingsService.latest$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(s => {
        this.logoText.set(s.logoText || 'DGH Tech');
        this.phone.set(s.phone || '');
        this.email.set(s.email || '');
      });

    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { this.url.set(this.router.url); this.closeAll(); });
  }

  private menuLoaded = false;

  /**
   * Loads what the Courses menu and the top bar's next-class line show, once: when the page is
   * idle (nothing on the first screen needs it), or as soon as a menu is opened.
   */
  private loadCourseMenu(): void {
    if (this.menuLoaded) return;
    this.menuLoaded = true;
    this.courseSvc.categories().subscribe({ next: r => this.categories.set(r.data ?? []), error: () => {} });
    this.courseSvc.list().subscribe({
      next: r => {
        const all = r.data ?? [];
        this.counts.set({ live: all.filter(c => c.live.enabled).length, self: all.filter(c => c.selfPaced.enabled).length });
        const feat = all.filter(c => c.isFeatured);
        this.featured.set((feat.length ? feat : all).slice(0, 3));
      },
      error: () => {},
    });
    // Same request (limit 4) as the home page so the cached response is shared.
    this.courseSvc.upcomingCohorts(4).subscribe({ next: r => this.nextCohort.set(r.data?.[0] ?? null), error: () => {} });
  }

  @HostListener('window:keydown.escape')
  onEscape(): void { this.closeAll(); }

  @HostListener('window:scroll')
  onScroll(): void { this.scrolled.set(window.scrollY > 8); }

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent): void {
    if (!this.host.nativeElement.contains(ev.target as Node)) { this.megaOpen.set(false); this.userOpen.set(false); }
  }

  // Desktop mega menu: open on hover (with intent delay) and on click
  megaEnter(): void { this.loadCourseMenu(); clearTimeout(this.megaTimer); this.megaTimer = setTimeout(() => this.megaOpen.set(true), 120); }
  megaLeave(): void { clearTimeout(this.megaTimer); this.megaTimer = setTimeout(() => this.megaOpen.set(false), 180); }
  toggleMega(): void { this.loadCourseMenu(); clearTimeout(this.megaTimer); this.megaOpen.update(v => !v); this.userOpen.set(false); }

  toggleMenu(): void { this.loadCourseMenu(); this.menuOpen.update(v => !v); }
  closeMenu(): void { this.menuOpen.set(false); }
  closeAll(): void { this.menuOpen.set(false); this.megaOpen.set(false); this.userOpen.set(false); }

  search(q: string): void {
    const term = q.trim();
    this.router.navigate(['/resources'], { queryParams: term ? { q: term } : {} });
    this.closeAll();
  }

  initial(): string { return (this.userAuth.currentUser()?.name || '?').charAt(0).toUpperCase(); }

  logout(): void { this.userAuth.logout(); this.closeAll(); }

  ngOnDestroy(): void {
    clearTimeout(this.megaTimer);
    if (typeof document !== 'undefined') document.body.style.overflow = '';
  }
}
