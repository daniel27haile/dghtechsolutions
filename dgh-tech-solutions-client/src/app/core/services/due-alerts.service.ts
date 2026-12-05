import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, filter, forkJoin, map, of } from 'rxjs';
import { WorkspaceService } from './workspace.service';
import { StudyTrackService } from './study-track.service';
import { UserAuthService } from './user-auth.service';
import { DueAlert, buildDueAlerts } from '../utils/due-alerts';

/** Data older than this is reloaded on navigation / when the tab becomes visible again. */
const STALE_MS = 60_000;
const SEEN_PREFIX = 'dgh_due_seen_';

/**
 * Reminders for the header bell: due tasks, study tasks, interviews and follow-ups.
 * Read-only over existing workspace endpoints — no server state. "Seen" is kept per user
 * in this browser only.
 */
@Injectable({ providedIn: 'root' })
export class DueAlertsService {
  private workspace = inject(WorkspaceService);
  private study     = inject(StudyTrackService);
  private userAuth  = inject(UserAuthService);
  private router    = inject(Router);

  readonly alerts  = signal<DueAlert[]>([]);
  readonly loading = signal(false);
  readonly loaded  = signal(false);
  /** True when every source failed — the panel shows a retry instead of "all caught up". */
  readonly failed  = signal(false);

  private seen = signal<ReadonlySet<string>>(new Set());
  private lastLoad = 0;
  private inFlight = false;
  private pending = false;
  private refreshTimer?: ReturnType<typeof setTimeout>;

  /**
   * Panel sections: every unseen reminder goes in "New" at the top (most urgent first, whatever
   * its date); once seen it moves down into its date group.
   */
  readonly fresh   = computed(() => { const seen = this.seen(); return this.alerts().filter(a => !seen.has(a.key)); });
  private  seenOnly = computed(() => { const seen = this.seen(); return this.alerts().filter(a => seen.has(a.key)); });
  readonly overdue = computed(() => this.seenOnly().filter(a => a.bucket === 'overdue'));
  readonly today   = computed(() => this.seenOnly().filter(a => a.bucket === 'today'));
  readonly soon    = computed(() => this.seenOnly().filter(a => a.bucket === 'soon'));

  /** Every reminder not yet seen (any group) — shown with a "New" label in the panel. */
  readonly newCount  = computed(() => this.fresh().length);
  readonly seenCount = computed(() => this.alerts().length - this.newCount());

  /** Badge on the bell: every reminder not yet seen (same number as "N new" in the panel). */
  readonly unseenCount = this.newCount;

  constructor() {
    // Load on sign-in, clear on sign-out (also covers switching accounts).
    effect(() => {
      const user = this.userAuth.currentUser();
      clearTimeout(this.refreshTimer);
      this.alerts.set([]); this.loaded.set(false); this.failed.set(false); this.lastLoad = 0;
      this.seen.set(user ? this.readSeen(user._id) : new Set());
      if (user) this.refresh();
    }, { allowSignalWrites: true });

    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.refreshIfStale());

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
      inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', this.onVisibility));
    }
  }

  private readonly onVisibility = () => { if (document.visibilityState === 'visible') this.refreshIfStale(); };

  refreshIfStale(): void {
    if (Date.now() - this.lastLoad > STALE_MS) this.refresh();
  }

  /** Called after workspace data changes (see dueAlertsInterceptor). Coalesces bursts of saves. */
  scheduleRefresh(delayMs = 400): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => this.refresh(), delayMs);
  }

  refresh(): void {
    const user = this.userAuth.currentUser();
    if (!user) return;
    if (this.inFlight) { this.pending = true; return; }
    this.inFlight = true;
    this.loading.set(true);
    this.lastLoad = Date.now();

    // Each source fails independently: a broken study-track request still shows due tasks.
    const safe = <T>(obs: Observable<{ data?: T }>) =>
      obs.pipe(map(r => ({ ok: true, data: r.data })), catchError(() => of({ ok: false, data: undefined as T | undefined })));

    forkJoin({
      tasks: safe(this.workspace.getTasks()),
      applications: safe(this.workspace.getApplications()),
      tracks: safe(this.study.list()),
    }).subscribe(res => {
      this.inFlight = false;
      this.loading.set(false);
      // Signed out (or switched user) while loading — drop the result.
      if (this.userAuth.currentUser()?._id !== user._id) return;

      const anyOk = res.tasks.ok || res.applications.ok || res.tracks.ok;
      this.failed.set(!anyOk);
      if (anyOk) {
        this.alerts.set(buildDueAlerts({
          tasks: res.tasks.data, applications: res.applications.data, tracks: res.tracks.data,
        }, new Date()));
        this.pruneSeen(user._id);
      }
      this.loaded.set(true);
      if (this.pending) { this.pending = false; this.refresh(); }
    });
  }

  isSeen(a: DueAlert): boolean { return this.seen().has(a.key); }

  /** Marks one reminder as seen (e.g. when the learner opens it). */
  markSeen(a: DueAlert): void { this.addSeen([a]); }

  /** Marks every current reminder as seen; only items that are new or re-dated show as "New" again. */
  markAllSeen(): void { this.addSeen(this.alerts()); }

  private addSeen(items: DueAlert[]): void {
    const user = this.userAuth.currentUser();
    if (!user || items.every(a => this.seen().has(a.key))) return;
    const next = new Set(this.seen());
    for (const a of items) next.add(a.key);
    this.seen.set(next);
    this.writeSeen(user._id, next);
  }

  // ── "Seen" storage (per user, this browser only) ─────────────────────────────

  /** Forget keys for items that are no longer reminders, so storage doesn't grow forever. */
  private pruneSeen(userId: string): void {
    const live = new Set(this.alerts().map(a => a.key));
    const kept = new Set([...this.seen()].filter(k => live.has(k)));
    if (kept.size !== this.seen().size) { this.seen.set(kept); this.writeSeen(userId, kept); }
  }

  private readSeen(userId: string): Set<string> {
    try {
      const raw = localStorage.getItem(SEEN_PREFIX + userId);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((k): k is string => typeof k === 'string') : []);
    } catch { return new Set(); }
  }

  private writeSeen(userId: string, keys: ReadonlySet<string>): void {
    try { localStorage.setItem(SEEN_PREFIX + userId, JSON.stringify([...keys])); } catch { /* storage full/blocked */ }
  }
}

