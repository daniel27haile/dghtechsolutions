import { Component, OnInit, computed, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { PaymentService } from '../../../../core/services/payment.service';
import { ProgressService } from '../../../../core/services/progress.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseProgress, LibraryItem } from '../../../../core/models';

type Status = 'not_started' | 'in_progress' | 'completed' | 'none';
type Filter = 'all' | 'in_progress' | 'not_started' | 'completed';

/** One library entry with what the learner has done in it. */
interface Entry {
  item: LibraryItem;
  id: string;
  status: Status;
  pct: number;
  lastOpened: string | null;
  completedAt: string | null;
}

const TYPE_LABEL: Record<string, string> = {
  PDF: 'PDF guide', MULTIPLE_CHOICE: 'Practice quiz', SHORT_ANSWER: 'Flashcards', BUNDLE: 'Bundle',
};

@Component({
  selector: 'app-workspace-library',
  standalone: true,
  imports: [RouterLink, DatePipe, NgTemplateOutlet],
  template: `
    <div class="lib">
      <header class="lib__head">
        <div>
          <h1 class="lib__title">My Library</h1>
          @if (!loading() && entries().length) {
            <p class="lib__sub">
              {{ entries().length }} {{ entries().length === 1 ? 'item' : 'items' }}
              @if (counts().in_progress) { · {{ counts().in_progress }} in progress }
              @if (counts().completed) { · {{ counts().completed }} completed }
            </p>
          }
        </div>
        <a routerLink="/resources" [queryParams]="{ tab: 'materials' }" class="btn btn--secondary btn--sm">Find more materials</a>
      </header>

      @if (loading()) {
        <div class="lib__grid" aria-busy="true" aria-label="Loading your library">
          @for (n of [1, 2, 3]; track n) { <div class="lc lc--skeleton"></div> }
        </div>
      } @else if (errorMsg()) {
        <div class="lib__state">
          <p>{{ errorMsg() }}</p>
          <button class="btn btn--secondary btn--sm" type="button" (click)="load()">Try again</button>
        </div>
      } @else if (!entries().length) {
        <div class="lib__state">
          <p class="lib__state-title">Your library is empty</p>
          <p>Free materials you save and anything you buy will appear here, with your progress.</p>
          <a routerLink="/resources" [queryParams]="{ tab: 'materials' }" class="btn btn--primary btn--sm">Browse study materials</a>
        </div>
      } @else {

        <!-- Pick up where you left off -->
        @if (resume(); as e) {
          <section class="resume" aria-labelledby="resume-title">
            <span class="resume__icon" [attr.data-type]="e.item.resource.type" aria-hidden="true">
              <ng-container [ngTemplateOutlet]="typeIcon" [ngTemplateOutletContext]="{ $implicit: e.item.resource.type }" />
            </span>
            <div class="resume__body">
              <p class="resume__eyebrow" id="resume-title">Pick up where you left off</p>
              <p class="resume__name">{{ e.item.resource.title }}</p>
              <div class="resume__progress">
                <div class="bar"><div class="bar__fill" [style.width.%]="e.pct"></div></div>
                <span>{{ e.pct }}%</span>
              </div>
            </div>
            <button class="btn btn--primary" type="button" (click)="open(e)">Continue</button>
          </section>
        }

        <div class="filters" role="group" aria-label="Show">
          @for (f of filters; track f.value) {
            <button type="button" class="filters__btn" [class.is-active]="filter() === f.value"
                    [attr.aria-pressed]="filter() === f.value" (click)="filter.set(f.value)">
              {{ f.label }} <span>{{ f.value === 'all' ? entries().length : counts()[f.value] }}</span>
            </button>
          }
        </div>

        @if (!visible().length) {
          <div class="lib__state lib__state--small">
            <p>
              @switch (filter()) {
                @case ('in_progress') { Nothing in progress right now. }
                @case ('completed') { You haven't finished anything yet. Keep going! }
                @default { You've started everything in your library. }
              }
            </p>
          </div>
        } @else {
          <ul class="lib__grid">
            @for (e of visible(); track e.id) {
              <li class="lc">
                <div class="lc__top">
                  <span class="lc__icon" [attr.data-type]="e.item.resource.type" aria-hidden="true">
                    <ng-container [ngTemplateOutlet]="typeIcon" [ngTemplateOutletContext]="{ $implicit: e.item.resource.type }" />
                  </span>
                  <div class="lc__meta">
                    <span>{{ summary(e) }}</span>
                    <span class="lc__source">{{ source(e) }}</span>
                  </div>
                </div>

                <h2 class="lc__title"><a [routerLink]="['/resources', e.id]">{{ e.item.resource.title }}</a></h2>

                @if (e.status !== 'none') {
                  <div class="lc__progress" [attr.data-status]="e.status">
                    <p class="lc__status">
                      @switch (e.status) {
                        @case ('completed') {
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                          Completed@if (e.completedAt) { <span> · {{ e.completedAt | date:'MMM d' }}</span> }
                        }
                        @case ('in_progress') { {{ e.pct }}% complete@if (e.lastOpened) { <span> · opened {{ e.lastOpened | date:'MMM d' }}</span> } }
                        @default { Not started }
                      }
                    </p>
                    <div class="bar" role="progressbar" [attr.aria-valuenow]="e.pct" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="e.item.resource.title + ' progress'">
                      <div class="bar__fill" [style.width.%]="e.pct"></div>
                    </div>
                  </div>
                }

                <div class="lc__foot">
                  <button class="btn btn--sm" type="button" (click)="open(e)"
                          [class.btn--primary]="e.status !== 'completed'" [class.btn--secondary]="e.status === 'completed'">
                    {{ actionLabel(e) }}
                  </button>
                  @if (e.item.accessType === 'SAVED_FREE') {
                    <button class="lc__remove" type="button" (click)="pendingRemove.set(e)">Remove</button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      }
    </div>

    <ng-template #typeIcon let-type>
      @switch (type) {
        @case ('PDF') { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg> }
        @case ('SHORT_ANSWER') { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="16" height="14" rx="2"/><path d="M6 2h14a2 2 0 0 1 2 2v12"/></svg> }
        @case ('BUNDLE') { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8l9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg> }
        @default { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg> }
      }
    </ng-template>

    @if (pendingRemove(); as e) {
      <div class="dialog-backdrop" (click)="pendingRemove.set(null)">
        <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="rm-title" (click)="$event.stopPropagation()">
          <h2 class="dialog__title" id="rm-title">Remove from your library?</h2>
          <p class="dialog__text">"{{ e.item.resource.title }}" will be removed. Your progress is kept, so saving it again picks up where you left off.</p>
          <div class="dialog__actions">
            <button class="btn btn--secondary" type="button" (click)="pendingRemove.set(null)" [disabled]="removing()">Cancel</button>
            <button class="btn btn--danger-solid" type="button" (click)="confirmRemove()" [disabled]="removing()">{{ removing() ? 'Removing…' : 'Remove' }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .lib { padding: 1.25rem 1.75rem 3rem; }
    .lib__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
    .lib__title { margin: 0; font-family: var(--font-display); font-size: var(--fs-3xl); font-weight: var(--fw-bold); color: var(--ink); }
    .lib__sub { margin: .25rem 0 0; color: var(--muted); font-size: var(--fs-md); }

    .lib__state {
      display: flex; flex-direction: column; align-items: center; gap: .6rem; text-align: center;
      padding: 3rem 1.5rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      p { margin: 0; color: var(--muted); max-width: 420px; line-height: var(--lh-body); }
      .btn { margin-top: .5rem; }
    }
    .lib__state--small { padding: 2rem 1rem; }
    .lib__state-title { color: var(--ink) !important; font-weight: var(--fw-semibold); font-size: var(--fs-lg); }

    .bar { height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
    .bar__fill { height: 100%; border-radius: 3px; background: var(--brand); transition: width .3s ease; }

    /* Pick up where you left off */
    .resume {
      display: flex; align-items: center; gap: 1rem; margin-bottom: 1.25rem; padding: 1rem 1.25rem;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md); box-shadow: var(--shadow-xs);
    }
    .resume__body { flex: 1; min-width: 0; }
    .resume__eyebrow { margin: 0; font-size: var(--fs-sm); font-weight: var(--fw-semibold); color: var(--brand); }
    .resume__name { margin: .15rem 0 .5rem; font-weight: var(--fw-semibold); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .resume__progress { display: flex; align-items: center; gap: .6rem; max-width: 360px; font-size: var(--fs-sm); color: var(--muted); .bar { flex: 1; } }

    /* Filters */
    .filters { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: 1rem; }
    .filters__btn {
      display: inline-flex; align-items: center; gap: .4rem; height: 34px; padding: 0 .8rem; border-radius: 999px;
      border: 1px solid var(--line); background: #fff; cursor: pointer;
      font-size: var(--fs-md); font-weight: var(--fw-medium); color: var(--body);
      span { font-size: var(--fs-xs); color: var(--muted); }
      &:hover { border-color: var(--line-2); }
      &.is-active { background: var(--navy-900); border-color: var(--navy-900); color: #fff; span { color: rgba(255,255,255,.75); } }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    }

    /* Cards */
    .lib__grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 1rem; }
    .lc {
      display: flex; flex-direction: column; gap: .75rem; padding: 1.1rem 1.15rem;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      transition: border-color var(--transition), box-shadow var(--transition);
      &:hover { border-color: var(--line-2); box-shadow: var(--shadow-sm); }
    }
    .lc--skeleton { height: 210px; background: linear-gradient(90deg, var(--surface) 25%, var(--surface-2) 50%, var(--surface) 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
    @keyframes shimmer { to { background-position: -200% 0; } }

    .lc__top { display: flex; align-items: center; gap: .7rem; }
    .lc__icon, .resume__icon {
      flex-shrink: 0; width: 38px; height: 38px; border-radius: var(--radius);
      display: flex; align-items: center; justify-content: center;
      background: var(--brand-50); color: var(--brand);
      &[data-type='SHORT_ANSWER'] { background: var(--self-bg); color: var(--self); }
      &[data-type='PDF'] { background: var(--surface-2); color: var(--ink-2); }
      &[data-type='BUNDLE'] { background: #fdf3e2; color: var(--warning); }
    }
    .resume__icon { width: 44px; height: 44px; }
    .lc__meta { display: flex; flex-direction: column; min-width: 0; font-size: var(--fs-sm); color: var(--body); }
    .lc__source { color: var(--muted); font-size: var(--fs-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .lc__title {
      margin: 0; font-size: var(--fs-base); line-height: var(--lh-snug); font-weight: var(--fw-semibold);
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      a { color: var(--ink); text-decoration: none; &:hover { color: var(--brand); } }
    }

    .lc__progress { margin-top: auto; }
    .lc__status {
      display: flex; align-items: center; gap: .3rem; margin: 0 0 .4rem; font-size: var(--fs-sm); font-weight: var(--fw-medium); color: var(--body);
      span { color: var(--muted); font-weight: var(--fw-regular); }
    }
    .lc__progress[data-status='completed'] { .lc__status { color: var(--success); } .bar__fill { background: var(--success); } }
    .lc__progress[data-status='not_started'] .lc__status { color: var(--muted); }

    .lc__foot { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding-top: .25rem; }
    .lc:not(:has(.lc__progress)) .lc__foot { margin-top: auto; }
    .lc__remove {
      border: 0; background: none; padding: .35rem .5rem; border-radius: var(--radius-sm); cursor: pointer;
      font-size: var(--fs-sm); color: var(--muted);
      &:hover { color: var(--danger); background: #fdecec; }
    }

    /* Dialog */
    .dialog-backdrop { position: fixed; inset: 0; z-index: 400; background: rgba(15,23,42,.45); display: flex; align-items: center; justify-content: center; padding: 1rem; }
    .dialog { width: 100%; max-width: 420px; background: #fff; border-radius: var(--radius-md); padding: 1.5rem; box-shadow: var(--shadow-lg); }
    .dialog__title { margin: 0; font-size: var(--fs-lg); color: var(--ink); }
    .dialog__text { margin: .5rem 0 0; color: var(--body); line-height: var(--lh-body); }
    .dialog__actions { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1.25rem; }
    .btn--danger-solid { background: var(--danger); color: #fff; &:hover { background: #b91c1c; } }

    @media (max-width: 640px) {
      .lib { padding: 1rem 1rem 2.5rem; }
      .resume { flex-wrap: wrap; .btn { width: 100%; } }
      .lib__head .btn { display: none; }
    }
    @media (prefers-reduced-motion: reduce) { .bar__fill { transition: none; } .lc--skeleton { animation: none; } }
  `],
})
export class WorkspaceLibraryComponent implements OnInit {
  private items       = signal<LibraryItem[]>([]);
  private progressMap = signal<Record<string, CourseProgress | null>>({});
  loading       = signal(true);
  errorMsg      = signal('');
  filter        = signal<Filter>('all');
  pendingRemove = signal<Entry | null>(null);
  removing      = signal(false);

  readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'in_progress', label: 'In progress' },
    { value: 'not_started', label: 'Not started' },
    { value: 'completed', label: 'Completed' },
  ];

  /** Purchased and saved items together, each with its progress; one entry per resource. */
  entries = computed<Entry[]>(() => {
    const progress = this.progressMap();
    const seen = new Set<string>();
    const out: Entry[] = [];
    for (const item of this.items()) {
      const id = item.resource._id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const p = progress[id];
      const status: Status = item.resource.type === 'BUNDLE' ? 'none'
        : p?.status === 'completed' ? 'completed'
        : p?.status === 'in_progress' && (p.progressPercentage ?? 0) > 0 ? 'in_progress'
        : 'not_started';
      out.push({
        item, id, status,
        pct: status === 'completed' ? 100 : Math.round(p?.progressPercentage ?? 0),
        lastOpened: p?.lastAccessedAt ?? null,
        completedAt: p?.completedAt ?? null,
      });
    }
    // In progress first (most recently opened on top), then not started, then completed.
    const rank: Record<Status, number> = { in_progress: 0, not_started: 1, none: 2, completed: 3 };
    return out.sort((a, b) => rank[a.status] - rank[b.status]
      || (b.lastOpened ?? '').localeCompare(a.lastOpened ?? '')
      || a.item.resource.title.localeCompare(b.item.resource.title));
  });

  counts = computed(() => {
    const c = { in_progress: 0, not_started: 0, completed: 0 };
    for (const e of this.entries()) if (e.status !== 'none') c[e.status]++;
    return c;
  });

  visible = computed(() => {
    const f = this.filter();
    return f === 'all' ? this.entries() : this.entries().filter(e => e.status === f);
  });

  /** The in-progress item opened most recently. */
  resume = computed(() => this.entries().find(e => e.status === 'in_progress') ?? null);

  constructor(
    private paymentSvc:  PaymentService,
    private progressSvc: ProgressService,
    private toastSvc:    ToastService,
    private router:      Router,
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.paymentSvc.getMyLibrary().subscribe({
      next: (r) => {
        const data = r.data ?? { purchased: [], savedFree: [] };
        this.items.set([...data.purchased, ...data.savedFree]);
        this.loading.set(false);
        this.loadProgress(this.items());
      },
      error: () => { this.errorMsg.set('Your library could not be loaded.'); this.loading.set(false); },
    });
  }

  private loadProgress(items: LibraryItem[]): void {
    for (const item of items) {
      const rid = item.resource._id;
      if (!rid || item.resource.type === 'BUNDLE') continue;
      this.progressSvc.getProgress(rid).subscribe({
        next:  (res) => this.progressMap.update((m) => ({ ...m, [rid]: res.data ?? null })),
        error: ()    => this.progressMap.update((m) => ({ ...m, [rid]: null })),
      });
    }
  }

  summary(e: Entry): string {
    const r = e.item.resource;
    const noun = r.type === 'MULTIPLE_CHOICE' ? 'questions' : r.type === 'SHORT_ANSWER' ? 'cards' : '';
    const count = r.type === 'BUNDLE'
      ? (r.includedResourceIds?.length ? `${r.includedResourceIds.length} items` : '')
      : (r.lessonCount && noun ? `${r.lessonCount} ${noun}` : '');
    return [TYPE_LABEL[r.type] ?? r.type, count].filter(Boolean).join(' · ');
  }

  source(e: Entry): string {
    if (e.item.sourcePurchaseType === 'BUNDLE' && e.item.bundleName) return `Included in ${e.item.bundleName}`;
    return e.item.accessType === 'SAVED_FREE' ? 'Free · saved' : 'Purchased';
  }

  actionLabel(e: Entry): string {
    const t = e.item.resource.type;
    if (t === 'BUNDLE') return 'View items';
    if (e.status === 'completed') return t === 'MULTIPLE_CHOICE' ? 'Review answers' : t === 'PDF' ? 'Read again' : 'Study again';
    if (e.status === 'in_progress') return t === 'PDF' ? 'Continue reading' : 'Continue';
    return t === 'MULTIPLE_CHOICE' ? 'Start quiz' : t === 'PDF' ? 'Open PDF' : 'Start';
  }

  /** Opens the material straight into learning (it starts, resumes or reviews as appropriate). */
  open(e: Entry): void {
    if (e.item.resource.type === 'BUNDLE') { this.router.navigate(['/resources', e.id]); return; }
    this.router.navigate(['/resources', e.id], { queryParams: { learn: '1' } });
  }

  confirmRemove(): void {
    const e = this.pendingRemove();
    if (!e) return;
    this.removing.set(true);
    this.paymentSvc.unsaveResource(e.id).subscribe({
      next: () => {
        this.items.update(list => list.filter(i => i.resource._id !== e.id));
        this.pendingRemove.set(null);
        this.removing.set(false);
        this.toastSvc.show(`"${e.item.resource.title}" removed from your library.`, 'info');
      },
      error: (err: { error?: { message?: string } }) => {
        this.removing.set(false);
        this.toastSvc.show(err?.error?.message || 'Could not remove it. Please try again.', 'error');
      },
    });
  }
}
