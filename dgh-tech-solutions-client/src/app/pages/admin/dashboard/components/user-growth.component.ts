import { Component, Input, OnChanges, OnInit, SimpleChanges, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { AnalyticsService } from '../../../../core/services/analytics.service';
import { UserGrowth } from '../../../../core/models';
import { GrowthBar, defaultMonth, monthBars, monthName, niceScale, weekBars } from '../../../../core/utils/user-growth';
import { PluralPipe } from '../../../../shared/pipes/plural.pipe';

interface ChartView { bars: GrowthBar[]; top: number; ticks: number[]; }

/**
 * Learner sign-ups: headline figures, then a year of monthly columns. Selecting a month shows its
 * weeks (day ranges 1–7 … 29–end) beside it. Counts use the admin's own time zone.
 */
@Component({
  selector: 'app-user-growth',
  standalone: true,
  imports: [DecimalPipe, PluralPipe],
  template: `
    <section class="panel" aria-labelledby="growth-title">
      <div class="panel-header">
        <div>
          <h3 id="growth-title">Learner sign-ups</h3>
          <span class="sub">Learner accounts by the day they joined · {{ zoneLabel() }}</span>
        </div>
        <div class="controls">
          @if (years().length > 1) {
            <label class="year-pick">
              <span>Year</span>
              <select [value]="data()?.year" (change)="pickYear($any($event.target).value)">
                @for (y of years(); track y) { <option [value]="y" [selected]="y === data()?.year">{{ y }}</option> }
              </select>
            </label>
          }
          <button type="button" class="link-btn" (click)="showTable.set(!showTable())" [attr.aria-pressed]="showTable()">
            {{ showTable() ? 'Show charts' : 'Show table' }}
          </button>
        </div>
      </div>

      @if (error()) {
        <p class="empty">Couldn't load sign-ups. They'll retry with the next refresh.</p>
      } @else if (!data()) {
        <p class="empty">Loading sign-ups…</p>
      } @else {
        @let g = data()!;
        <dl class="figures">
          <div class="figure">
            <dt>Total learners</dt><dd>{{ g.total | number }}</dd>
            <span class="figure-sub">since {{ g.firstYear }} · {{ g.subscribers | number }} get announcements</span>
          </div>
          <div class="figure">
            <dt>This week</dt><dd>{{ g.thisWeek | number }}</dd>
            <span class="figure-sub">last week {{ g.lastWeek | number }}</span>
          </div>
          <div class="figure">
            <dt>This month</dt><dd>{{ g.thisMonth | number }}</dd>
            <span class="figure-sub">last month {{ g.lastMonth | number }}</span>
          </div>
          <div class="figure">
            <dt>This year</dt><dd>{{ g.thisYear | number }}</dd>
            <span class="figure-sub">last year {{ g.lastYear | number }}</span>
          </div>
        </dl>

        @if (!showTable()) {
          <div class="charts">
            <!-- Months -->
            <figure class="chart">
              <figcaption>
                <span class="chart-title">Sign-ups by month, {{ g.year }}</span>
                <span class="chart-sub">{{ yearJoined() | number }} joined{{ isCurrentYear() ? ' so far' : '' }}
                  · {{ yearEndTotal() | plural: 'learner' }} {{ isCurrentYear() ? 'today' : 'at year end' }}</span>
              </figcaption>
              <div class="plot" (pointerleave)="hover.set(null)">
                <div class="grid" aria-hidden="true">
                  @for (t of months().ticks; track t) {
                    <div class="gridline" [style.bottom.%]="t / months().top * 100"><span>{{ t | number }}</span></div>
                  }
                </div>
                <div class="cols">
                  @for (b of months().bars; track b.key; let i = $index) {
                    <button type="button" class="col"
                      [class.col--selected]="i + 1 === month()"
                      [class.col--future]="b.future"
                      [disabled]="b.future"
                      [attr.aria-pressed]="i + 1 === month()"
                      [attr.aria-label]="b.longLabel + ': ' + b.count + ' sign-ups' + (b.partial ? ' so far' : '') + (b.cumulative !== undefined ? ', ' + b.cumulative + ' learners in total' : '')"
                      (click)="month.set(i + 1)"
                      (pointerenter)="hover.set({ chart: 'm', bar: b })" (focus)="hover.set({ chart: 'm', bar: b })" (blur)="hover.set(null)">
                      <span class="col-track">
                        @if (i + 1 === month() && !b.future) { <span class="col-value">{{ b.count | number }}</span> }
                        @if (b.count > 0) { <span class="bar" [style.height.%]="b.count / months().top * 100"></span> }
                      </span>
                      <span class="col-label">{{ b.label }}</span>
                    </button>
                  }
                </div>
                @if (hover(); as h) {
                  @if (h.chart === 'm') {
                    <div class="tip" role="status">
                      <strong>{{ h.bar.count | number }}</strong> sign-ups{{ h.bar.partial ? ' so far' : '' }}
                      <span>{{ h.bar.longLabel }}</span>
                      @if (h.bar.cumulative !== undefined) { <span>{{ h.bar.cumulative | plural: 'learner' }} in total</span> }
                    </div>
                  }
                }
              </div>
              <p class="hint">Select a month to see its weeks.</p>
            </figure>

            <!-- Weeks of the selected month -->
            <figure class="chart">
              <figcaption>
                <span class="chart-title">Sign-ups by week, {{ selectedMonthName() }} {{ g.year }}</span>
                <span class="chart-sub">{{ monthJoined() | number }} joined in {{ selectedMonthName() }}{{ monthIsPartial() ? ' so far' : '' }}</span>
              </figcaption>
              <div class="plot" (pointerleave)="hover.set(null)">
                <div class="grid" aria-hidden="true">
                  @for (t of weeks().ticks; track t) {
                    <div class="gridline" [style.bottom.%]="t / weeks().top * 100"><span>{{ t | number }}</span></div>
                  }
                </div>
                <div class="cols cols--weeks">
                  @for (b of weeks().bars; track b.key) {
                    <div class="col col--static" [class.col--future]="b.future" tabindex="0"
                      [attr.aria-label]="b.longLabel + ': ' + (b.future ? 'not yet' : b.count + ' sign-ups' + (b.partial ? ' so far' : ''))"
                      (pointerenter)="hover.set({ chart: 'w', bar: b })" (focus)="hover.set({ chart: 'w', bar: b })" (blur)="hover.set(null)">
                      <span class="col-track">
                        @if (!b.future) { <span class="col-value">{{ b.count | number }}</span> }
                        @if (b.count > 0) { <span class="bar" [style.height.%]="b.count / weeks().top * 100"></span> }
                      </span>
                      <span class="col-label">{{ b.label }}</span>
                    </div>
                  }
                </div>
                @if (hover(); as h) {
                  @if (h.chart === 'w') {
                    <div class="tip" role="status">
                      @if (h.bar.future) { <strong>Not yet</strong> } @else { <strong>{{ h.bar.count | number }}</strong> sign-ups{{ h.bar.partial ? ' so far' : '' }} }
                      <span>{{ h.bar.longLabel }}, {{ g.year }}</span>
                    </div>
                  }
                }
              </div>
              <p class="hint">Weeks are day ranges, so they always add up to the month.</p>
            </figure>
          </div>
        } @else {
          <div class="tables">
            <table>
              <caption>Sign-ups by month, {{ g.year }}</caption>
              <thead><tr><th scope="col">Month</th><th scope="col">Joined</th><th scope="col">Learners at month end</th></tr></thead>
              <tbody>
                @for (b of months().bars; track b.key) {
                  <tr [class.row--future]="b.future">
                    <th scope="row">{{ b.longLabel }}</th>
                    <td>{{ b.future ? '—' : (b.count | number) }}{{ b.partial ? ' so far' : '' }}</td>
                    <td>{{ b.cumulative === undefined ? '—' : (b.cumulative | number) }}</td>
                  </tr>
                }
              </tbody>
            </table>
            <table>
              <caption>
                Weeks of
                <select class="inline-select" [value]="month()" (change)="month.set(+$any($event.target).value)" aria-label="Month">
                  @for (b of months().bars; track b.key; let i = $index) {
                    <option [value]="i + 1" [selected]="i + 1 === month()" [disabled]="b.future">{{ b.longLabel }}</option>
                  }
                </select>
              </caption>
              <thead><tr><th scope="col">Days</th><th scope="col">Joined</th></tr></thead>
              <tbody>
                @for (b of weeks().bars; track b.key) {
                  <tr [class.row--future]="b.future">
                    <th scope="row">{{ b.longLabel }}</th>
                    <td>{{ b.future ? '—' : (b.count | number) }}{{ b.partial ? ' so far' : '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .panel { background:#fff; border-radius:12px; border:1px solid var(--line); box-shadow:0 1px 3px rgba(0,0,0,.05); }
    .panel-header { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; flex-wrap:wrap;
      padding:1.1rem 1.5rem; border-bottom:1px solid rgba(0,0,0,.06); }
    .panel-header h3 { font-size:var(--fs-base); font-weight:700; color:var(--clr-dark); margin:0 0 .15rem; }
    .sub { font-size:var(--fs-sm); color:var(--muted); }
    .controls { display:flex; align-items:center; gap:.75rem; }
    .year-pick { display:inline-flex; align-items:center; gap:.4rem; font-size:var(--fs-sm); color:var(--muted); }
    select { font:inherit; font-size:var(--fs-sm); color:var(--ink); background:#fff; border:1px solid var(--line-2);
      border-radius:var(--radius-sm); padding:.3rem .5rem; cursor:pointer; }
    .link-btn { font:inherit; font-size:var(--fs-sm); font-weight:600; color:var(--brand); background:none; border:0; padding:.3rem 0; cursor:pointer; }
    .link-btn:hover { text-decoration:underline; }
    .empty { padding:2rem 1.5rem; color:var(--muted); font-size:var(--fs-md); margin:0; }

    .figures { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); margin:0; border-bottom:1px solid rgba(0,0,0,.06); }
    .figure { padding:1rem 1.5rem; border-right:1px solid rgba(0,0,0,.06); }
    .figure:last-child { border-right:0; }
    .figure dt { font-size:var(--fs-sm); font-weight:var(--fw-medium); color:var(--muted); }
    .figure dd { margin:.2rem 0 0; font-size:var(--fs-2xl); font-weight:var(--fw-bold); color:var(--ink); line-height:1.15; font-variant-numeric:tabular-nums; }
    .figure-sub { display:block; margin-top:.15rem; font-size:var(--fs-xs); color:var(--muted); }

    .charts { display:grid; grid-template-columns:minmax(0,3fr) minmax(0,2fr); }
    .chart { margin:0; padding:1.1rem 1.5rem 1rem; min-width:0; }
    .chart + .chart { border-left:1px solid rgba(0,0,0,.06); }
    figcaption { display:flex; flex-direction:column; gap:.1rem; margin-bottom:.9rem; }
    .chart-title { font-size:var(--fs-md); font-weight:600; color:var(--ink); }
    .chart-sub { font-size:var(--fs-sm); color:var(--muted); font-variant-numeric:tabular-nums; }

    /* Plot: hairline grid behind, columns in front; 1.6rem at the bottom for labels. */
    .plot { position:relative; height:190px; padding-left:2.25rem; }
    .grid { position:absolute; inset:0 0 1.6rem 2.25rem; }
    .gridline { position:absolute; left:0; right:0; height:0; border-top:1px solid var(--line); }
    .gridline span { position:absolute; right:calc(100% + .4rem); top:-.5em; font-size:var(--fs-xs); line-height:1;
      color:var(--muted); font-variant-numeric:tabular-nums; white-space:nowrap; }
    .cols { position:relative; display:flex; height:100%; gap:2px; }
    .col { flex:1 1 0; min-width:0; display:flex; flex-direction:column; align-items:center; padding:0; margin:0;
      background:none; border:0; font:inherit; color:inherit; cursor:pointer; border-radius:var(--radius-sm); }
    .col--static { cursor:default; }
    .col:focus-visible { outline:2px solid var(--brand); outline-offset:2px; }
    .col:hover:not(:disabled) .bar, .col:focus-visible .bar { filter:brightness(1.12); }
    .col-track { position:relative; flex:1; width:100%; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; }
    /* Bars: one brand hue, max 24px wide, 4px rounded data end, square at the baseline. */
    .bar { width:min(24px, 70%); background:var(--brand-100); border-radius:4px 4px 0 0; min-height:2px; transition:height .3s ease; }
    .col--selected .bar, .cols--weeks .bar { background:var(--brand); }
    .col-value { font-size:var(--fs-xs); font-weight:600; color:var(--ink); margin-bottom:.2rem; font-variant-numeric:tabular-nums; }
    .col-label { height:1.6rem; display:flex; align-items:center; font-size:var(--fs-xs); color:var(--muted); white-space:nowrap; }
    .col--selected .col-label { color:var(--ink); font-weight:600; }
    .col--future { cursor:default; }
    .col--future .col-label { color:var(--line-2); }

    .tip { position:absolute; top:-.25rem; right:0; z-index:2; display:flex; flex-direction:column; gap:.05rem;
      background:var(--ink); color:#fff; font-size:var(--fs-xs); padding:.45rem .65rem; border-radius:var(--radius-sm);
      box-shadow:var(--shadow-md); pointer-events:none; }
    .tip strong { font-size:var(--fs-md); }
    .tip span { color:#cbd5e1; }
    .hint { margin:.6rem 0 0; font-size:var(--fs-xs); color:var(--muted); }

    .tables { display:grid; grid-template-columns:minmax(0,3fr) minmax(0,2fr); gap:1.5rem; padding:1.1rem 1.5rem 1.25rem; }
    table { width:100%; border-collapse:collapse; font-size:var(--fs-sm); font-variant-numeric:tabular-nums; align-self:start; }
    caption { text-align:left; font-weight:600; color:var(--ink); padding-bottom:.5rem; }
    .inline-select { margin-left:.25rem; }
    th, td { padding:.4rem .5rem; border-bottom:1px solid var(--line); text-align:right; }
    th[scope=row], thead th:first-child { text-align:left; font-weight:500; color:var(--ink); }
    thead th { font-weight:600; color:var(--muted); font-size:var(--fs-xs); }
    .row--future th, .row--future td { color:var(--line-2); }

    @media (max-width: 900px) {
      .charts, .tables { grid-template-columns:1fr; }
      .chart + .chart { border-left:0; border-top:1px solid rgba(0,0,0,.06); }
    }
    @media (max-width: 600px) {
      .figures { grid-template-columns:repeat(2, minmax(0,1fr)); }
      .figure:nth-child(2) { border-right:0; }
      .figure:nth-child(-n+2) { border-bottom:1px solid rgba(0,0,0,.06); }
      .figure, .chart, .panel-header { padding-left:1rem; padding-right:1rem; }
      .col-label { font-size:.625rem; }
    }
  `],
})
export class UserGrowthComponent implements OnInit, OnChanges {
  /** Bumped by the dashboard on every refresh; the panel then reloads its current year. */
  @Input() refreshTick = 0;

  private api = inject(AnalyticsService);

  data      = signal<UserGrowth | null>(null);
  error     = signal(false);
  month     = signal(1);
  showTable = signal(false);
  hover     = signal<{ chart: 'm' | 'w'; bar: GrowthBar } | null>(null);

  months = computed<ChartView>(() => this.view(this.data() ? monthBars(this.data()!) : []));
  weeks  = computed<ChartView>(() => this.view(this.data() ? weekBars(this.data()!, this.month()) : []));
  years  = computed(() => {
    const g = this.data();
    if (!g) return [];
    const thisYear = Number(g.today.slice(0, 4));
    return Array.from({ length: thisYear - g.firstYear + 1 }, (_, i) => thisYear - i);
  });
  isCurrentYear     = computed(() => !!this.data() && this.data()!.year === Number(this.data()!.today.slice(0, 4)));
  yearJoined        = computed(() => this.months().bars.reduce((s, b) => s + b.count, 0));
  yearEndTotal      = computed(() => (this.data()?.totalBeforeYear ?? 0) + this.yearJoined());
  monthJoined       = computed(() => this.months().bars[this.month() - 1]?.count ?? 0);
  monthIsPartial    = computed(() => !!this.months().bars[this.month() - 1]?.partial);
  selectedMonthName = computed(() => monthName(this.month()));
  zoneLabel         = computed(() => {
    const tz = this.data()?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longGeneric' })
        .formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value;
      return name ?? tz;
    } catch { return tz; }
  });

  ngOnInit(): void { this.load(undefined, true); }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['refreshTick'] && !changes['refreshTick'].firstChange) this.load(this.data()?.year, false);
  }

  pickYear(value: string): void { this.load(Number(value), true); }

  private load(year: number | undefined, resetMonth: boolean): void {
    this.api.getUserGrowth(year).subscribe({
      next: (res) => {
        if (!res.data) { this.error.set(true); return; }
        this.error.set(false);
        this.data.set(res.data);
        if (resetMonth) this.month.set(defaultMonth(res.data));
      },
      error: () => { if (!this.data()) this.error.set(true); },
    });
  }

  private view(bars: GrowthBar[]): ChartView {
    const { top, ticks } = niceScale(Math.max(0, ...bars.map(b => b.count)));
    return { bars, top, ticks };
  }
}
