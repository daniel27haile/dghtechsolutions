import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceService } from '../../../../core/services/workspace.service';
import { InsightPeriod, JobApplication } from '../../../../core/models';
import { InsightBucket, buildJobInsights, offsetOf } from '../../../../core/utils/job-insights';
import { localDay } from '../../../../core/utils/due-alerts';

interface PeriodOption { value: InsightPeriod; label: string; }
interface Bar { x: number; y: number; w: number; h: number; path: string; cx: number; bucket: InsightBucket; }

// Chart geometry (SVG units; the SVG scales to its container).
const W = 600, H = 220, PAD_L = 30, PAD_R = 8, PAD_T = 14, PAD_B = 28;
const INNER_W = W - PAD_L - PAD_R, INNER_H = H - PAD_T - PAD_B;
const OPEN_STAGES = new Set(['Preparing', 'Applied', 'Interview scheduled', 'Interviewed']);

/** Small "nice" integer ticks for counts: 0..max in 1, 2, 5, 10… steps. */
function ticks(max: number): number[] {
  const top = Math.max(1, max);
  const step = [1, 2, 5, 10, 20, 50, 100].find(s => top / s <= 4) ?? Math.ceil(top / 4);
  const out: number[] = [];
  for (let v = 0; v <= top + step - 1 && out.length < 6; v += step) out.push(v);
  return out;
}

@Component({
  selector: 'app-workspace-insights',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="ins">
      <header class="ins__head">
        <div>
          <h1>Job Search Insights</h1>
          <p>How your search is going, based on the dates on your applications.</p>
        </div>
        <div class="seg" role="tablist" aria-label="Period">
          @for (p of periods; track p.value) {
            <button type="button" role="tab" class="seg__btn" [class.is-on]="period() === p.value"
                    [attr.aria-selected]="period() === p.value" (click)="setPeriod(p.value)">{{ p.label }}</button>
          }
        </div>
      </header>

      @if (loading()) {
        <div class="ins__state"><span class="spinner"></span></div>
      } @else if (errorMsg()) {
        <div class="ins__state">
          <p>{{ errorMsg() }}</p>
          <button type="button" class="btn btn--secondary btn--sm" (click)="loadData()">Try again</button>
        </div>
      } @else if (!applications().length) {
        <div class="ins__empty">
          <h2>Nothing to show yet</h2>
          <p>Add the jobs you apply for and log interviews and follow-ups. Your insights build from there.</p>
          <a routerLink="/workspace/applications" class="btn btn--primary btn--sm">Go to Job Applications</a>
        </div>
      } @else {
        @let d = data();
        <!-- Which period: step back through earlier weeks / months / years -->
        <div class="nav">
          @if (period() !== 'all') {
            <button type="button" class="nav__btn" (click)="step(-1)" [disabled]="offset() <= d.minOffset" [attr.aria-label]="'Previous ' + period()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
          }
          @if (period() === 'all') {
            <span class="nav__label" aria-live="polite">{{ d.range }}</span>
          } @else {
            <!-- Jump straight to any week / month / year -->
            <div class="pick">
              <button type="button" class="nav__label nav__label--btn" aria-live="polite" aria-haspopup="dialog"
                      [attr.aria-expanded]="pickerOpen()" (click)="togglePicker()">
                {{ d.range }}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              @if (pickerOpen()) {
                <div class="pick__pop" role="dialog" [attr.aria-label]="'Choose a ' + period()">
                  @if (period() === 'month') {
                    <div class="pick__head">
                      <button type="button" class="nav__btn" (click)="pickYear.set(pickYear() - 1)" [disabled]="pickYear() <= firstYear()" aria-label="Previous year">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
                      </button>
                      <strong>{{ pickYear() }}</strong>
                      <button type="button" class="nav__btn" (click)="pickYear.set(pickYear() + 1)" [disabled]="pickYear() >= thisYear" aria-label="Next year">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                      </button>
                    </div>
                    <div class="pick__grid">
                      @for (mo of monthNames; track mo; let i = $index) {
                        <button type="button" class="pick__cell" [class.is-on]="isShownMonth(i)" [class.is-now]="pickYear() === thisYear && i === thisMonth"
                                [disabled]="!monthAllowed(i)" (click)="jumpTo(pickYear() + '-' + pad(i + 1) + '-01')">{{ mo }}</button>
                      }
                    </div>
                  } @else if (period() === 'year') {
                    <div class="pick__grid">
                      @for (y of years(); track y) {
                        <button type="button" class="pick__cell" [class.is-on]="y === shownYear()" [class.is-now]="y === thisYear"
                                (click)="jumpTo(y + '-01-01')">{{ y }}</button>
                      }
                    </div>
                  } @else {
                    <label class="pick__date">
                      <span>Show the week of</span>
                      <input type="date" class="form-input" [min]="d.firstDay" [max]="todayIso" [value]="shownWeekStart()"
                             (change)="$any($event.target).value && jumpTo($any($event.target).value)" />
                    </label>
                  }
                  <div class="pick__quick">
                    @for (q of quickPicks(); track q.label) {
                      <button type="button" (click)="jumpTo(q.day)" [disabled]="q.off < d.minOffset">{{ q.label }}</button>
                    }
                  </div>
                </div>
              }
            </div>
          }
          @if (period() !== 'all') {
            <button type="button" class="nav__btn" (click)="step(1)" [disabled]="offset() >= 0" [attr.aria-label]="'Next ' + period()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
            @if (offset() < 0) { <button type="button" class="nav__today" (click)="offset.set(0)">Today</button> }
          }
        </div>

        <!-- Key figures -->
        <dl class="figs">
          <div class="fig">
            <dt>Applications sent</dt>
            <dd class="fig__value">{{ d.totals.apps }}</dd>
            <dd class="fig__note">
              @if (offset() < 0 || period() === 'all') {
                @if (busiest(); as b) { Busiest: {{ b.fullLabel }} ({{ b.apps }}) }
                @else if (d.totals.apps) { Spread evenly across the period } @else { None in this period }
              }
              @else if (d.daysSinceLastApplication === null) { None sent yet }
              @else if (d.daysSinceLastApplication === 0) { Latest sent today }
              @else { Latest {{ d.daysSinceLastApplication }} day{{ d.daysSinceLastApplication === 1 ? '' : 's' }} ago }
            </dd>
          </div>
          <div class="fig">
            <dt>Interview rate</dt>
            <dd class="fig__value">{{ d.interviewRate.percent === null ? '–' : d.interviewRate.percent + '%' }}</dd>
            <dd class="fig__note">
              @if (d.interviewRate.of) { {{ d.interviewRate.reached }} of {{ d.interviewRate.of }} reached an interview }
              @else { No applications in this period }
            </dd>
          </div>
          <div class="fig">
            <dt>Interviews held</dt>
            <dd class="fig__value">{{ d.totals.interviews }}</dd>
            <dd class="fig__note">{{ d.totals.offers }} offer{{ d.totals.offers === 1 ? '' : 's' }} from this period</dd>
          </div>
          <div class="fig">
            <dt>Follow-ups sent</dt>
            <dd class="fig__value">{{ d.totals.followUps }}</dd>
            <dd class="fig__note">
              @if (d.totals.apps) { {{ perApp() }} per application } @else { Logged on each application }
            </dd>
          </div>
        </dl>

        <div class="ins__grid">
          <!-- Applications over time: one series, details on hover -->
          <section class="card" aria-labelledby="ins-chart-title">
            <div class="card__head">
              <h2 id="ins-chart-title">Applications sent</h2>
              <span class="card__sub">{{ chartUnit() }}</span>
            </div>

            @if (!hasActivity()) {
              <p class="card__empty">No applications, interviews or follow-ups in this period.</p>
            } @else {
              <div class="chart" (mouseleave)="hover.set(null)">
                <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" class="chart__svg" aria-hidden="true">
                  @for (t of chart().ticks; track t.v) {
                    <line [attr.x1]="padL" [attr.x2]="w - padR" [attr.y1]="t.y" [attr.y2]="t.y" class="chart__grid" [class.chart__base]="t.v === 0" />
                    <text [attr.x]="padL - 8" [attr.y]="t.y + 4" class="chart__y">{{ t.v }}</text>
                  }
                  @for (b of chart().bars; track b.bucket.start; let i = $index) {
                    @if (b.h > 0) { <path [attr.d]="b.path" class="chart__bar" [class.is-hover]="hover() === i" /> }
                    @if (showXLabel(i)) { <text [attr.x]="b.cx" [attr.y]="h - 8" class="chart__x">{{ b.bucket.label }}</text> }
                    <!-- hit area: the whole column, bigger than the bar -->
                    <rect [attr.x]="b.cx - groupW() / 2" [attr.y]="padT" [attr.width]="groupW()" [attr.height]="innerH"
                          class="chart__hit" (mouseenter)="hover.set(i)" (click)="hover.set(i)" />
                  }
                </svg>
                @if (hover() !== null) {
                  @let b = chart().bars[hover()!];
                  <div class="tip" role="status"
                       [style.left.%]="(b.cx / w) * 100" [class.tip--left]="b.cx > w * 0.7" [class.tip--right]="b.cx < w * 0.3">
                    <strong>{{ b.bucket.fullLabel }}</strong>
                    <span><b>{{ b.bucket.apps }}</b> application{{ b.bucket.apps === 1 ? '' : 's' }}</span>
                    <span><b>{{ b.bucket.interviews }}</b> interview{{ b.bucket.interviews === 1 ? '' : 's' }}</span>
                    <span><b>{{ b.bucket.followUps }}</b> follow-up{{ b.bucket.followUps === 1 ? '' : 's' }}</span>
                  </div>
                }
              </div>
              <!-- Same numbers as a table for screen readers -->
              <table class="sr-only">
                <caption>Activity {{ chartUnit() }}</caption>
                <tr><th scope="col">Period</th><th scope="col">Applications</th><th scope="col">Interviews</th><th scope="col">Follow-ups</th></tr>
                @for (b of d.buckets; track b.start) {
                  <tr><th scope="row">{{ b.fullLabel }}</th><td>{{ b.apps }}</td><td>{{ b.interviews }}</td><td>{{ b.followUps }}</td></tr>
                }
              </table>
            }
          </section>

          <!-- Current pipeline (not tied to the period) -->
          <section class="card" aria-labelledby="ins-pipe-title">
            <div class="card__head">
              <h2 id="ins-pipe-title">Where your applications stand</h2>
              <span class="card__sub">All {{ applications().length }}, by current stage</span>
            </div>
            <ul class="pipe">
              @for (r of d.pipeline; track r.stage) {
                <li>
                  <a class="pipe__row" routerLink="/workspace/applications" [queryParams]="{ status: r.stage }">
                    <span class="pipe__name">{{ r.stage }}</span>
                    <span class="pipe__count">{{ r.count }}</span>
                    <span class="pipe__track"><span class="pipe__bar" [class]="'pipe__bar pipe__bar--' + stageKind(r.stage)" [style.width.%]="(r.count / pipeMax()) * 100"></span></span>
                  </a>
                </li>
              }
            </ul>
          </section>
        </div>
      }
    </div>
  `,
  styles: [`
    .ins { padding: 1.25rem 1.75rem 3rem; }   /* full width, like the other workspace pages */
    @media (max-width: 640px) { .ins { padding: 1.25rem 1rem 2rem; } }

    .ins__head {
      display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap;
      h1 { font-size: var(--fs-3xl); font-weight: var(--fw-bold); color: var(--ink); margin: 0 0 .25rem; }
      p { margin: 0; color: var(--muted); font-size: var(--fs-base); }
    }
    .nav { display: flex; align-items: center; gap: .35rem; margin: 1.1rem 0 .75rem; flex-wrap: wrap; }
    .nav__label { font-size: var(--fs-base); font-weight: 600; color: var(--ink); min-width: 9.5rem; text-align: center; font-variant-numeric: tabular-nums; }
    .nav__btn {
      display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid var(--line-2); border-radius: 8px;
      background: #fff; color: var(--body); cursor: pointer;
      &:hover:not(:disabled) { background: var(--surface); color: var(--ink); }
      &:disabled { opacity: .4; cursor: default; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    .nav__label--btn {
      display: inline-flex; align-items: center; justify-content: center; gap: .35rem; padding: .3rem .6rem; border: 0; border-radius: 8px;
      background: transparent; font-family: inherit; cursor: pointer;
      svg { color: var(--muted); }
      &:hover, &[aria-expanded='true'] { background: #fff; box-shadow: inset 0 0 0 1px var(--line-2); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    }
    .pick { position: relative; }
    .pick__pop {
      position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%); z-index: 20; width: 272px;
      padding: .75rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
      box-shadow: 0 12px 32px rgba(15, 23, 42, .14);
    }
    @media (max-width: 560px) { .pick__pop { left: 0; transform: none; } }
    .pick__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: .5rem; strong { font-size: var(--fs-base); color: var(--ink); } }
    .pick__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: .3rem; }
    .pick__cell {
      padding: .5rem 0; border: 0; border-radius: 6px; background: transparent; font: inherit; font-size: var(--fs-md);
      color: var(--body); cursor: pointer; font-variant-numeric: tabular-nums;
      &:hover:not(:disabled) { background: var(--surface); color: var(--ink); }
      &:disabled { color: var(--line-2); cursor: default; }
      &.is-now { font-weight: 700; }
      &.is-on { background: var(--ink); color: #fff; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 0; }
    }
    .pick__date { display: grid; gap: .35rem; font-size: var(--fs-md); color: var(--body); input { width: 100%; } }
    .pick__quick {
      display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .65rem; padding-top: .65rem; border-top: 1px solid var(--line);
      button {
        padding: .25rem .55rem; border: 1px solid var(--line-2); border-radius: 999px; background: #fff; font: inherit;
        font-size: var(--fs-sm); color: var(--body); cursor: pointer;
        &:hover:not(:disabled) { border-color: var(--brand); color: var(--brand); }
        &:disabled { opacity: .4; cursor: default; }
      }
    }
    .nav__today {
      margin-left: .4rem; padding: .3rem .6rem; border: 0; background: transparent; font: inherit; font-size: var(--fs-md);
      font-weight: 600; color: var(--brand); cursor: pointer; border-radius: 6px;
      &:hover { background: var(--brand-50); }
    }

    /* Period: one quiet segmented control */
    .seg { display: inline-flex; border: 1px solid var(--line-2); border-radius: var(--radius-sm, 8px); overflow: hidden; background: #fff; }
    .seg__btn {
      padding: .45rem .9rem; border: 0; background: transparent; font: inherit; font-size: var(--fs-md); font-weight: 500;
      color: var(--body); cursor: pointer; white-space: nowrap;
      & + & { border-left: 1px solid var(--line-2); }
      &:hover { background: var(--surface); }
      &.is-on { background: var(--ink); color: #fff; }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    }
    @media (max-width: 560px) { .seg { display: grid; grid-template-columns: repeat(4, 1fr); width: 100%; } .seg__btn { padding: .5rem .25rem; } }

    .ins__state { padding: 4rem 1rem; text-align: center; color: var(--muted); display: grid; justify-items: center; gap: .75rem; p { margin: 0; } }
    .ins__empty {
      margin-top: 1.5rem; padding: 2.5rem 1.5rem; text-align: center; background: #fff;
      border: 1px dashed var(--line-2); border-radius: var(--radius-md);
      h2 { font-size: var(--fs-lg); margin: 0 0 .4rem; }
      p { margin: 0 auto 1.1rem; color: var(--muted); max-width: 46ch; }
    }

    /* Key figures: one strip, divided, no icons */
    .figs {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0 0 1rem;
      background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md);
    }
    .fig { padding: 1rem 1.25rem; min-width: 0; & + & { border-left: 1px solid var(--line); } }
    .fig dt { font-size: var(--fs-md); font-weight: 500; color: var(--body); }
    .fig dd { margin: 0; }
    .fig__value { font-size: var(--fs-3xl); font-weight: var(--fw-bold); color: var(--ink); line-height: 1.15; margin-top: .3rem !important; font-variant-numeric: tabular-nums; }
    .fig__note { font-size: var(--fs-sm); color: var(--muted); margin-top: .2rem !important; }
    @media (max-width: 860px) {
      .figs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .figs .fig:nth-child(3) { border-left: 0; }
      .fig:nth-child(n + 3) { border-top: 1px solid var(--line); }
    }

    .ins__grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 1rem; align-items: stretch; }
    @media (max-width: 960px) { .ins__grid { grid-template-columns: minmax(0, 1fr); } }

    .card { background: #fff; border: 1px solid var(--line); border-radius: var(--radius-md); padding: 1.1rem 1.25rem 1.25rem; min-width: 0; }
    .card__head {
      display: flex; justify-content: space-between; align-items: baseline; gap: .75rem; flex-wrap: wrap; margin-bottom: .9rem;
      h2 { font-size: var(--fs-lg); font-weight: 600; color: var(--ink); margin: 0; }
    }
    .card__sub { font-size: var(--fs-sm); color: var(--muted); }
    .card__empty { margin: 0; padding: 2.5rem 0; text-align: center; color: var(--muted); }

    /* Chart */
    .chart { position: relative; }
    .chart__svg { display: block; width: 100%; height: auto; overflow: visible; }
    .chart__grid { stroke: var(--line); stroke-width: 1; stroke-dasharray: 2 3; }
    .chart__base { stroke: var(--line-2); stroke-dasharray: none; }
    .chart__y, .chart__x { font-family: var(--font-sans); font-size: 11px; fill: var(--muted); }
    .chart__y { text-anchor: end; font-variant-numeric: tabular-nums; }
    .chart__x { text-anchor: middle; }
    .chart__bar { fill: var(--brand); transition: fill .12s; &.is-hover { fill: var(--brand-hover); } }
    .chart__hit { fill: transparent; cursor: default; }

    .tip {
      position: absolute; top: 0; transform: translateX(-50%); pointer-events: none; z-index: 2;
      display: grid; gap: .1rem; min-width: 150px; padding: .55rem .7rem;
      background: var(--ink); color: #e2e8f0; border-radius: 8px; font-size: var(--fs-sm); line-height: 1.45;
      box-shadow: 0 6px 18px rgba(15, 23, 42, .18);
      strong { color: #fff; font-weight: 600; margin-bottom: .1rem; }
      b { color: #fff; font-weight: 600; font-variant-numeric: tabular-nums; }
      &.tip--left { transform: translateX(-100%); }
      &.tip--right { transform: none; }
    }

    /* Pipeline */
    .pipe { list-style: none; margin: 0; padding: 0; display: grid; gap: .15rem; }
    .pipe__row {
      display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .3rem .75rem; padding: .5rem .5rem; margin: 0 -.5rem;
      border-radius: 6px; color: inherit; text-decoration: none;
      &:hover { background: var(--surface); }
      &:focus-visible { outline: 2px solid var(--brand); outline-offset: 0; }
    }
    .pipe__name { font-size: var(--fs-md); color: var(--body); }
    .pipe__count { font-size: var(--fs-md); font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
    .pipe__track { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
    .pipe__bar { display: block; height: 100%; border-radius: 3px; min-width: 6px; }
    .pipe__bar--open   { background: var(--brand); }
    .pipe__bar--offer  { background: var(--success); }
    .pipe__bar--closed { background: #94a3b8; }
  `],
})
export class WorkspaceInsightsComponent implements OnInit {
  private workspaceSvc = inject(WorkspaceService);

  periods: PeriodOption[] = [
    { value: 'week',  label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'year',  label: 'Year' },
    { value: 'all',   label: 'All time' },
  ];

  period       = signal<InsightPeriod>('month');
  applications = signal<JobApplication[]>([]);
  loading      = signal(true);
  errorMsg     = signal('');
  hover        = signal<number | null>(null);
  /** 0 = the current week/month/year, -1 the one before, … (clamped by buildJobInsights). */
  offset       = signal(0);

  readonly w = W;
  readonly h = H;
  readonly padL = PAD_L;
  readonly padR = PAD_R;
  readonly padT = PAD_T;
  readonly innerH = INNER_H;

  data = computed(() => buildJobInsights(this.applications(), this.period(), new Date(), this.offset()));

  /** The busiest bucket by applications sent (past periods, all time) — only when one stands out. */
  busiest = computed(() => {
    const buckets = this.data().buckets;
    const max = Math.max(0, ...buckets.map(b => b.apps));
    const top = buckets.filter(b => b.apps === max);
    return max > 0 && top.length === 1 ? top[0] : null;
  });

  hasActivity = computed(() => this.data().buckets.some(b => b.apps + b.interviews + b.followUps > 0));
  pipeMax = computed(() => Math.max(1, ...this.data().pipeline.map(r => r.count)));
  perApp = computed(() => {
    const t = this.data().totals;
    return t.apps ? (Math.round((t.followUps / t.apps) * 10) / 10).toString() : '0';
  });
  chartUnit = computed(() => {
    const p = this.period();
    if (p === 'all') return /^\d{4}$/.test(this.data().buckets[0]?.label ?? '') ? 'By year' : 'By month';
    return ({ week: 'By day', month: 'By week', year: 'By month' } as const)[p];
  });

  groupW = computed(() => INNER_W / Math.max(1, this.data().buckets.length));

  chart = computed(() => {
    const buckets = this.data().buckets;
    const t = ticks(Math.max(0, ...buckets.map(b => b.apps)));
    const top = t[t.length - 1] || 1;
    const gw = this.groupW();
    const bw = Math.min(40, gw * 0.56);
    const r = Math.min(4, bw / 2);
    const bars: Bar[] = buckets.map((bucket, i) => {
      const cx = PAD_L + gw * i + gw / 2;
      const hgt = bucket.apps ? Math.max(3, (bucket.apps / top) * INNER_H) : 0;
      const x = cx - bw / 2, y = PAD_T + INNER_H - hgt, base = PAD_T + INNER_H;
      // Rounded top, square base anchored to the axis.
      const path = `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${base} Z`;
      return { x, y, w: bw, h: hgt, path, cx, bucket };
    });
    return { bars, ticks: t.map(v => ({ v, y: PAD_T + INNER_H - (v / top) * INNER_H })) };
  });

  ngOnInit(): void { this.loadData(); }

  // ── Period picker ─────────────────────────────────────────────────────────
  readonly monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  readonly thisYear = new Date().getFullYear();
  readonly thisMonth = new Date().getMonth();
  readonly todayIso = localDay(new Date());
  pickerOpen = signal(false);
  pickYear = signal(this.thisYear);
  pad = (n: number) => String(n).padStart(2, '0');

  /** First period start shown (YYYY-MM-DD) for the current selection. */
  private shownStart = computed(() => this.data().buckets[0]?.start ?? this.todayIso);
  shownYear = computed(() => +this.shownStart().slice(0, 4));
  shownWeekStart = computed(() => this.shownStart());
  firstYear = computed(() => +(this.data().firstDay || this.todayIso).slice(0, 4));
  years = computed(() => Array.from({ length: this.thisYear - this.firstYear() + 1 }, (_, i) => this.thisYear - i));

  isShownMonth(i: number): boolean { return this.shownStart().slice(0, 7) === `${this.pickYear()}-${this.pad(i + 1)}`; }
  monthAllowed(i: number): boolean {
    const ym = `${this.pickYear()}-${this.pad(i + 1)}`;
    const first = (this.data().firstDay || this.todayIso).slice(0, 7);
    return ym >= first && ym <= this.todayIso.slice(0, 7);
  }

  /** "3 months ago"-style shortcuts for the current unit. */
  quickPicks = computed(() => {
    const t = new Date();
    const day = (d: Date) => localDay(d);
    const p = this.period();
    const picks =
      p === 'week'  ? [['4 weeks ago', day(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 28))],
                       ['3 months ago', day(new Date(t.getFullYear(), t.getMonth() - 3, t.getDate()))],
                       ['6 months ago', day(new Date(t.getFullYear(), t.getMonth() - 6, t.getDate()))]] :
      p === 'month' ? [3, 6, 12].map(n => [n === 12 ? '1 year ago' : `${n} months ago`, day(new Date(t.getFullYear(), t.getMonth() - n, 1))]) : [];
    return picks.map(([label, d]) => ({ label, day: d, off: offsetOf(p, d, t) }));
  });

  togglePicker(): void {
    if (!this.pickerOpen()) this.pickYear.set(this.shownYear());
    this.pickerOpen.set(!this.pickerOpen());
  }

  /** Show the week / month / year containing `day`. */
  jumpTo(day: string): void {
    const p = this.period();
    this.offset.set(Math.max(this.data().minOffset, offsetOf(p, day, new Date())));
    this.pickerOpen.set(false);
    this.hover.set(null);
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    if (this.pickerOpen() && !(e.target as HTMLElement).closest?.('.pick')) this.pickerOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.pickerOpen.set(false); }

  setPeriod(p: InsightPeriod): void {
    this.pickerOpen.set(false);
    this.period.set(p);
    this.offset.set(0);   // switching unit starts from the current one
    this.hover.set(null);
  }

  step(dir: 1 | -1): void {
    this.pickerOpen.set(false);
    const next = Math.max(this.data().minOffset, Math.min(0, this.offset() + dir));
    this.offset.set(next);
    this.hover.set(null);
  }

  loadData(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.workspaceSvc.getApplications().subscribe({
      next: (r) => { this.applications.set(r.data ?? []); this.loading.set(false); },
      error: () => { this.errorMsg.set('Your insights couldn’t load.'); this.loading.set(false); },
    });
  }

  /** Up to ~12 labels fit on desktop and ~6 on phones; longer ranges show every k-th label. */
  showXLabel(i: number): boolean {
    const n = this.data().buckets.length;
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 520;
    const k = Math.max(1, Math.ceil(n / (narrow ? 6 : 12)));
    return i % k === 0;
  }

  stageKind(stage: string): 'open' | 'offer' | 'closed' {
    return stage === 'Offer' ? 'offer' : OPEN_STAGES.has(stage) ? 'open' : 'closed';
  }
}
