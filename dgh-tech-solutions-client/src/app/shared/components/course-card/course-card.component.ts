import { Component, Input, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Course } from '../../../core/models';
import { formatUsd, offerings } from '../../../core/services/course.service';
import { MyLearningService } from '../../../core/services/my-learning.service';
import { CourseCoverComponent } from '../course-cover/course-cover.component';

/**
 * Single course card used everywhere courses are listed (Home, learning hub, menus).
 * Reflects the learner's enrollment status from MyLearningService.
 */
@Component({
  selector: 'app-course-card',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseCoverComponent],
  template: `
    @let c = course();
    <article class="cc">
      <div class="cc__media">
        <app-course-cover [src]="c.thumbnailUrl" [alt]="c.title" [title]="c.title" [category]="c.category" />
        <div class="cc__formats">
          @if (c.live.enabled && formatFilter() !== 'self-paced') { <span class="fmt fmt--live">Live online</span> }
          @if (c.selfPaced.enabled && formatFilter() !== 'live') { <span class="fmt fmt--self">Self-paced</span> }
        </div>
      </div>

      <div class="cc__body">
        <p class="cc__meta">{{ c.category }} <span aria-hidden="true">·</span> {{ c.level }}</p>
        <h3 class="cc__title">
          <a [routerLink]="enrollment() ? ['/learn', c.slug] : ['/courses', c.slug]" [queryParams]="enrollment() ? {} : linkParams()" class="cc__link">{{ c.title }}</a>
        </h3>
        @if (showSubtitle && c.subtitle) { <p class="cc__sub">{{ c.subtitle }}</p> }

        <ul class="cc__facts">
          @if (c.selfPaced.enabled && c.selfPaced.durationHours && formatFilter() !== 'live') {
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              {{ c.selfPaced.durationHours }} hrs on demand
            </li>
          }
          @if (c.live.enabled && c.live.durationWeeks && formatFilter() !== 'self-paced') {
            <li>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
              {{ c.live.durationWeeks }}-week live program
            </li>
          }
          @if (nextCohort(); as nc) {
            <li class="cc__next">Next class starts {{ nc.startDate | date:'MMM d' }}</li>
          }
        </ul>
      </div>

      <div class="cc__foot">
        @if (enrollment(); as e) {
          @if (e.format === 'SELF_PACED' || e.progressPercent) {
            <div class="cc__progress">
              <span class="cc__status">{{ e.progressPercent === 100 ? 'Completed' : e.progressPercent ? 'In progress · ' + e.progressPercent + '%' : 'Enrolled' }}</span>
              <span class="cc__bar" aria-hidden="true"><span [style.width.%]="e.progressPercent || 0"></span></span>
            </div>
          } @else {
            <span class="cc__status cc__status--live">Registered · {{ e.cohortLabel }}</span>
          }
          <span class="cc__cta">{{ e.progressPercent ? 'Continue' : 'Open' }}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </span>
        } @else {
          @if (price() === null) {
            <span class="cc__price-label">Coming soon</span>
          } @else if (price() === 0) {
            <span class="price"><span class="price__free">Free</span></span>
          } @else {
            <div class="cc__price">
              @if (multiPrice()) { <span class="cc__price-label">From</span> }
              <span class="price">
                <span class="price__now">{{ usd(price()!) }}</span>
                @if (wasPrice(); as w) { <span class="price__was">{{ usd(w) }}</span> }
              </span>
            </div>
          }
          <span class="cc__cta" aria-hidden="true">
            View course
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </span>
        }
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; height: 100%; }
    .cc {
      position: relative; height: 100%;
      display: flex; flex-direction: column;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      overflow: hidden;
      transition: box-shadow .2s ease, border-color .2s ease, transform .2s ease;
    }
    .cc:hover { box-shadow: var(--shadow-md); border-color: var(--line-2); transform: translateY(-2px); }
    .cc:focus-within { box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .25); }
    .cc__media { position: relative; }
    .cc__formats { position: absolute; top: .75rem; left: .75rem; display: flex; gap: .35rem; flex-wrap: wrap; }
    .cc__formats .fmt { background: #fff; box-shadow: var(--shadow-xs); }
    .cc__body { padding: 1.1rem 1.25rem .5rem; display: flex; flex-direction: column; gap: .45rem; flex: 1; }
    .cc__meta { font-size: .78rem; font-weight: 500; color: var(--muted); margin: 0; }
    .cc__title { font-size: 1.075rem; line-height: 1.35; margin: 0; letter-spacing: -.01em; }
    .cc__link { color: var(--ink); }
    .cc__link::after { content: ''; position: absolute; inset: 0; z-index: 1; }
    .cc__link:focus-visible { outline: none; }
    .cc:hover .cc__link { color: var(--brand); }
    .cc__sub { margin: 0; font-size: .875rem; color: var(--muted); line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .cc__facts { display: flex; flex-direction: column; gap: .3rem; margin-top: .35rem; }
    .cc__facts li { display: flex; align-items: center; gap: .45rem; font-size: .84rem; color: var(--body); }
    .cc__facts svg { color: var(--subtle); flex-shrink: 0; }
    .cc__next { color: var(--live) !important; font-weight: 600; }
    .cc__foot {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem;
      padding: .9rem 1.25rem 1.1rem; margin-top: .5rem; border-top: 1px solid var(--line);
    }
    .cc__price { display: flex; align-items: baseline; gap: .35rem; }
    .cc__price-label { font-size: .8rem; color: var(--muted); }
    .cc__cta { display: inline-flex; align-items: center; gap: .3rem; font-size: .85rem; font-weight: 600; color: var(--brand); white-space: nowrap; }
    .cc__progress { display: flex; flex-direction: column; gap: .35rem; flex: 1; min-width: 0; }
    .cc__status { font-size: .8rem; font-weight: 600; color: var(--self); }
    .cc__status--live { color: var(--live); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cc__bar { height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; max-width: 160px; }
    .cc__bar span { display: block; height: 100%; background: var(--self); border-radius: 2px; }
  `],
})
export class CourseCardComponent {
  private learning = inject(MyLearningService);
  private _course = signal<Course>(null as unknown as Course);
  private _format = signal<'' | 'live' | 'self-paced'>('');

  @Input({ required: true }) set data(v: Course) { this._course.set(v); }
  /** When the list is filtered by format, show only that offering's price/details. */
  @Input() set format(v: '' | 'live' | 'self-paced' | null | undefined) { this._format.set(v ?? ''); }
  @Input() showSubtitle = true;

  course = this._course.asReadonly();
  formatFilter = this._format.asReadonly();

  private visibleOfferings = computed(() => {
    const f = this._format();
    return offerings(this.course()).filter(o => !f || (f === 'live' ? o.format === 'LIVE' : o.format === 'SELF_PACED'));
  });

  price = computed(() => { const o = this.visibleOfferings(); return o.length ? Math.min(...o.map(x => x.price)) : null; });
  multiPrice = computed(() => new Set(this.visibleOfferings().map(o => o.price)).size > 1);
  wasPrice = computed<number | null>(() => {
    const o = this.visibleOfferings().find(x => x.price === this.price() && x.listPrice > x.price);
    return o ? o.listPrice : null;
  });
  nextCohort = computed(() =>
    this.course().live.enabled && this._format() !== 'self-paced' ? (this.course().live.cohorts.find(c => !c.hasStarted) ?? null) : null);

  /** Prefer the self-paced enrollment (has progress) when a learner holds both. */
  enrollment = computed(() => {
    const list = this.learning.forCourse(this.course()._id);
    return list.find(e => e.format === 'SELF_PACED') ?? list[0] ?? null;
  });

  linkParams = computed(() => (this._format() ? { format: this._format() } : {}));

  usd = formatUsd;
}
