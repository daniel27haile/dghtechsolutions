import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Course, PricingType } from '../../../core/models';
import { CourseService, matchesOffering, offerings, startingPrice } from '../../../core/services/course.service';
import { MyLearningService } from '../../../core/services/my-learning.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { CourseCardComponent } from '../../../shared/components/course-card/course-card.component';

type FormatFilter = '' | 'live' | 'self-paced';
type PricingFilter = '' | PricingType;
type SortKey = 'popular' | 'newest' | 'price-asc' | 'price-desc' | 'start';

const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'All Levels'];

/**
 * Course catalog embedded in the learning hub (/resources). Format and pricing are
 * independent filters evaluated per offering; all filters are kept in the URL.
 * The search term is owned by the hub and passed in.
 */
@Component({
  selector: 'app-course-catalog',
  standalone: true,
  imports: [RouterLink, FormsModule, CourseCardComponent],
  templateUrl: './courses.component.html',
  styleUrls: ['./courses.component.scss'],
})
export class CourseCatalogComponent implements OnInit {
  private svc = inject(CourseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  learning = inject(MyLearningService);
  auth = inject(UserAuthService);

  @Input() set query(v: string | null | undefined) { this.q.set(v ?? ''); }
  @Output() countChange = new EventEmitter<number>();
  @Output() clearSearch = new EventEmitter<void>();

  all = signal<Course[]>([]);
  loading = signal(true);
  error = signal('');
  filtersOpen = signal(false);

  format = signal<FormatFilter>('');
  pricing = signal<PricingFilter>('');
  category = signal('');
  level = signal('');
  q = signal('');
  sort = signal<SortKey>('popular');
  onlyMine = signal(false);

  readonly levels = LEVELS;

  private matches(c: Course, skip: 'format' | 'pricing' | 'category' | 'level' | null = null): boolean {
    const f = skip === 'format' ? '' : this.format();
    const p = skip === 'pricing' ? '' : this.pricing();
    if (!matchesOffering(c, f, p)) return false;
    if (skip !== 'category' && this.category() && c.category !== this.category()) return false;
    if (skip !== 'level' && this.level() && c.level !== this.level()) return false;
    if (this.onlyMine() && !this.learning.forCourse(c._id).length) return false;
    const q = this.q().trim().toLowerCase();
    if (q) {
      const hay = `${c.title} ${c.subtitle} ${c.category} ${c.instructor?.name ?? ''} ${(c.tags ?? []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  results = computed(() => {
    const list = this.all().filter(c => this.matches(c));
    const priceOf = (c: Course) => {
      const f = this.format();
      const o = offerings(c).filter(x => !f || x.format === (f === 'live' ? 'LIVE' : 'SELF_PACED'));
      return o.length ? Math.min(...o.map(x => x.price)) : startingPrice(c) ?? Number.MAX_SAFE_INTEGER;
    };
    const nextStart = (c: Course) => {
      const n = c.live.enabled ? c.live.cohorts.find(x => !x.hasStarted) : null;
      return n ? new Date(n.startDate).getTime() : Number.MAX_SAFE_INTEGER;
    };
    const sorted = [...list];
    switch (this.sort()) {
      case 'newest':     sorted.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')); break;
      case 'price-asc':  sorted.sort((a, b) => priceOf(a) - priceOf(b)); break;
      case 'price-desc': sorted.sort((a, b) => priceOf(b) - priceOf(a)); break;
      case 'start':      sorted.sort((a, b) => nextStart(a) - nextStart(b)); break;
    }
    return sorted;
  });

  private countBy(skip: 'format' | 'pricing', test: (c: Course) => boolean): number {
    return this.all().filter(c => this.matches(c, skip) && test(c)).length;
  }
  formatCounts = computed(() => ({
    all:  this.countBy('format', () => true),
    live: this.countBy('format', c => matchesOffering(c, 'live', this.pricing())),
    self: this.countBy('format', c => matchesOffering(c, 'self-paced', this.pricing())),
  }));
  pricingCounts = computed(() => ({
    all:  this.countBy('pricing', () => true),
    free: this.countBy('pricing', c => matchesOffering(c, this.format(), 'free')),
    paid: this.countBy('pricing', c => matchesOffering(c, this.format(), 'paid')),
  }));

  categoryFacets = computed(() => {
    const base = this.all().filter(c => this.matches(c, 'category'));
    return [...new Set(this.all().map(c => c.category))].sort()
      .map(name => ({ name, count: base.filter(c => c.category === name).length }));
  });
  levelFacets = computed(() => {
    const base = this.all().filter(c => this.matches(c, 'level'));
    return LEVELS.map(name => ({ name, count: base.filter(c => c.level === name).length }))
      .filter(l => this.all().some(c => c.level === l.name));
  });

  myCount = computed(() => this.all().filter(c => this.learning.forCourse(c._id).length).length);
  activeFilterCount = computed(() => [this.category(), this.level(), this.pricing(), this.onlyMine() ? 'x' : ''].filter(Boolean).length);

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(p => {
      const f = p.get('format');
      this.format.set(f === 'live' || f === 'self-paced' ? f : '');
      const pr = p.get('pricing');
      this.pricing.set(pr === 'free' || pr === 'paid' ? pr : '');
      this.category.set(p.get('category') ?? '');
      this.level.set(p.get('level') ?? '');
      this.onlyMine.set(p.get('mine') === '1');
      const s = p.get('sort') as SortKey | null;
      this.sort.set(s && ['popular', 'newest', 'price-asc', 'price-desc', 'start'].includes(s) ? s : 'popular');
    });

    this.svc.list().subscribe({
      next: r => { this.all.set(r.data ?? []); this.loading.set(false); this.countChange.emit(this.all().length); },
      error: () => { this.error.set('Courses could not be loaded. Please refresh the page.'); this.loading.set(false); },
    });
  }

  private sync(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParamsHandling: 'merge',
      queryParams: {
        format: this.format() || null,
        pricing: this.pricing() || null,
        category: this.category() || null,
        level: this.level() || null,
        mine: this.onlyMine() ? '1' : null,
        sort: this.sort() !== 'popular' ? this.sort() : null,
      },
    });
  }

  setFormat(f: FormatFilter): void { this.format.set(f); this.sync(); }
  setPricing(p: PricingFilter): void { this.pricing.set(p); this.sync(); }
  setCategory(c: string): void { this.category.set(this.category() === c ? '' : c); this.sync(); }
  setLevel(l: string): void { this.level.set(this.level() === l ? '' : l); this.sync(); }
  setSort(s: SortKey): void { this.sort.set(s); this.sync(); }
  toggleMine(): void { this.onlyMine.set(!this.onlyMine()); this.sync(); }
  clearAll(): void {
    this.category.set(''); this.level.set(''); this.format.set(''); this.pricing.set(''); this.onlyMine.set(false);
    this.sync();
    if (this.q()) this.clearSearch.emit();
  }
}
