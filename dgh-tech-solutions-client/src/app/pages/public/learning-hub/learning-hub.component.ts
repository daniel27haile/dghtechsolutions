import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { MyLearningService } from '../../../core/services/my-learning.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { CourseCatalogComponent } from '../courses/courses.component';
import { ResourcesComponent } from '../resources/resources.component';

type Tab = 'courses' | 'materials';

/**
 * /resources — one place to discover everything DGH teaches:
 *  - Courses (self-paced or live, free or paid) from the unified Course system
 *  - Study materials (PDF guides, quizzes, flashcards, bundles) from the Resource system
 * Search is shared; each tab owns its own filters.
 */
@Component({
  selector: 'app-learning-hub',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseCatalogComponent, ResourcesComponent],
  template: `
    <header class="hub-head">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb"><a routerLink="/">Home</a><span aria-hidden="true">/</span><span>Learning</span></nav>
        <div class="hub-head__row">
          <div class="hub-head__text">
            <h1>Courses &amp; learning resources</h1>
            <p>Self-paced courses, live online classes and study materials — free and paid — in one place.</p>
          </div>
          <form class="hub-search" role="search" (submit)="$event.preventDefault()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <label for="hub-q" class="sr-only">Search courses and resources</label>
            <input id="hub-q" type="search" [value]="q()" (input)="onSearch($any($event.target).value)" placeholder="Search by title, topic, category or instructor" autocomplete="off" />
          </form>
        </div>

        <div class="hub-tabs" role="tablist" aria-label="What to browse">
          <button role="tab" type="button" id="tab-courses" aria-controls="panel" [attr.aria-selected]="tab() === 'courses'" [class.is-active]="tab() === 'courses'" (click)="setTab('courses')">
            Courses
          </button>
          <button role="tab" type="button" id="tab-materials" aria-controls="panel" [attr.aria-selected]="tab() === 'materials'" [class.is-active]="tab() === 'materials'" (click)="setTab('materials')">
            Study materials
          </button>
        </div>
      </div>
    </header>

    @if (auth.isLoggedIn() && inProgress().length && tab() === 'courses') {
      <section class="resume" aria-label="Continue learning">
        <div class="container resume__inner">
          <p class="resume__label">Continue learning</p>
          <div class="resume__list">
            @for (e of inProgress(); track e._id) {
              <a class="resume__item" [routerLink]="['/learn', e.courseSlug]">
                <span class="resume__title">{{ e.courseTitle }}</span>
                @if (e.format === 'LIVE' && !e.progressPercent) {
                  <span class="resume__meta resume__meta--live">Live · starts {{ e.cohortStartDate | date:'MMM d' }}</span>
                } @else {
                  <span class="resume__meta">
                    <span class="resume__bar" aria-hidden="true"><span [style.width.%]="e.progressPercent || 0"></span></span>
                    {{ e.progressPercent || 0 }}%
                  </span>
                }
              </a>
            }
            <a routerLink="/workspace/courses" class="link-arrow resume__all">My Courses
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
          </div>
        </div>
      </section>
    }

    <section class="hub-body" id="panel" role="tabpanel" [attr.aria-labelledby]="tab() === 'courses' ? 'tab-courses' : 'tab-materials'">
      <div class="container">
        <h2 class="sr-only">{{ tab() === 'courses' ? 'Courses' : 'Study materials' }}</h2>
        @if (tab() === 'courses') {
          <app-course-catalog [query]="q()" (countChange)="courseCount.set($event)" (clearSearch)="onSearch('', true)" />
        } @else {
          <app-resources [query]="q()" (countChange)="materialCount.set($event)" (clearSearch)="onSearch('', true)" />
        }
      </div>
    </section>
  `,
  styles: [`
    .hub-head { background: var(--surface); border-bottom: 1px solid var(--line); padding-top: 1.75rem; }
    .hub-head .crumbs { margin-bottom: 1rem; }
    .hub-head__row {
      display: flex; align-items: flex-end; justify-content: space-between; gap: 2rem; margin-bottom: 1.5rem;
      @media (max-width: 860px) { flex-direction: column; align-items: stretch; gap: 1.25rem; }
    }
    .hub-head__text h1 { font-size: clamp(1.85rem, 3.2vw, 2.5rem); margin: 0 0 .5rem; }
    .hub-head__text p { margin: 0; color: var(--muted); font-size: 1.0625rem; max-width: 56ch; }
    .hub-search {
      position: relative; width: min(440px, 100%); flex-shrink: 0;
      @media (max-width: 860px) { width: 100%; }
      svg { position: absolute; left: .9rem; top: 50%; transform: translateY(-50%); color: var(--subtle); pointer-events: none; }
      input {
        width: 100%; height: 48px; padding: 0 1rem 0 2.6rem;
        border: 1px solid var(--line-2); border-radius: var(--radius); background: #fff;
        font-size: .95rem; color: var(--ink); outline: none; transition: border-color .15s, box-shadow .15s;
        &:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(var(--brand-rgb), .15); }
        &::placeholder { color: var(--subtle); }
      }
    }
    .hub-tabs {
      display: flex; gap: .25rem;
      button {
        display: inline-flex; align-items: center; gap: .5rem; padding: .9rem 1.1rem;
        font-size: .95rem; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent;
        &:hover { color: var(--ink); }
        &.is-active { color: var(--ink); border-bottom-color: var(--brand); }
      }
    }
    .hub-tabs__n {
      min-width: 22px; height: 20px; padding: 0 .4rem; border-radius: 10px;
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--surface-2); color: var(--muted); font-size: .72rem; font-weight: 600;
    }
    .hub-tabs button.is-active .hub-tabs__n { background: var(--brand-50); color: var(--brand); }

    .resume { border-bottom: 1px solid var(--line); background: #fff; }
    .resume__inner { display: flex; align-items: center; gap: 1.25rem; padding-top: .9rem; padding-bottom: .9rem; @media (max-width: 760px) { flex-direction: column; align-items: stretch; gap: .6rem; } }
    .resume__label { margin: 0; font-size: .75rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
    .resume__list { display: flex; gap: .6rem; align-items: center; overflow-x: auto; scrollbar-width: none; flex: 1; &::-webkit-scrollbar { display: none; } }
    .resume__item {
      display: flex; flex-direction: column; gap: .3rem; min-width: 210px; max-width: 260px;
      padding: .6rem .85rem; border: 1px solid var(--line); border-radius: var(--radius);
      &:hover { border-color: var(--line-2); .resume__title { color: var(--brand); } }
    }
    .resume__title { font-size: .875rem; font-weight: 600; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .resume__meta { display: flex; align-items: center; gap: .5rem; font-size: .78rem; color: var(--muted); }
    .resume__meta--live { color: var(--live); font-weight: 600; }
    .resume__bar { flex: 1; height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; span { display: block; height: 100%; background: var(--self); } }
    .resume__all { white-space: nowrap; font-size: .875rem; margin-left: .25rem; }

    .hub-body { padding: 2rem 0 5rem; }
  `],
})
export class LearningHubComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  auth = inject(UserAuthService);
  learning = inject(MyLearningService);

  tab = signal<Tab>('courses');
  q = signal('');
  courseCount = signal<number | null>(null);
  materialCount = signal<number | null>(null);

  inProgress = computed(() =>
    this.learning.enrollments()
      .filter(e => (e.progressPercent ?? 0) < 100)
      .sort((a, b) => (b.lastAccessedAt ?? b.activatedAt ?? '').localeCompare(a.lastAccessedAt ?? a.activatedAt ?? ''))
      .slice(0, 4));

  private search$ = new Subject<string>();
  private sub = this.search$.pipe(debounceTime(250)).subscribe(v => this.writeQuery(v));

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(p => {
      this.tab.set(p.get('tab') === 'materials' ? 'materials' : 'courses');
      const q = p.get('q') ?? '';
      if (q !== this.q()) this.q.set(q);
    });
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); }

  onSearch(v: string, immediate = false): void {
    this.q.set(v);
    immediate ? this.writeQuery(v) : this.search$.next(v);
  }

  private writeQuery(v: string): void {
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParamsHandling: 'merge', queryParams: { q: v.trim() || null } });
  }

  setTab(t: Tab): void {
    if (t === this.tab()) return;
    // Course filters don't apply to study materials; keep only the search term.
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab: t === 'materials' ? 'materials' : null, q: this.q().trim() || null } });
  }
}
