import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timer } from 'rxjs';
import { AnnouncementService } from '../../../core/services/announcement.service';
import { Announcement, AnnouncementsOverview } from '../../../core/models';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

const SUBJECT_MAX = 150;
const BODY_MAX = 20000;

/** Paragraphs for the preview, the same way the email is built: blank lines split paragraphs. */
export function previewParagraphs(body: string): string[][] {
  return body.trim() ? body.trim().split(/\n\s*\n/).map(p => p.trim().split('\n')) : [];
}

@Component({
  selector: 'app-admin-announcements',
  standalone: true,
  imports: [DatePipe, DecimalPipe, PluralPipe],
  template: `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <h1>Announcements</h1>
          <p class="page-sub">Email learners who chose to hear about new courses and live classes.</p>
        </div>
      </div>

      @if (loadError()) {
        <div class="notice notice--error" role="alert">{{ loadError() }} <button type="button" class="link" (click)="load()">Retry</button></div>
      }

      @if (data(); as d) {
        @if (!d.mail.enabled) {
          <div class="notice" role="status">
            <strong>Sending is off.</strong> {{ d.mail.reason }}
            You can write and preview an announcement; see "Announcement emails" in DEPLOYMENT.md to turn sending on.
          </div>
        } @else if (d.mail.mode !== 'ses') {
          <div class="notice" role="status">
            <strong>Local test mode ({{ d.mail.mode }}).</strong> Emails are {{ d.mail.mode === 'console' ? 'printed in the API log' : 'written to a file' }}, not delivered.
          </div>
        }

        <div class="audience">
          <span class="audience__n">{{ d.subscribers | number }}</span>
          <span>of {{ d.learners | plural: 'learner' }} get announcements</span>
        </div>

        <div class="compose">
          <section class="card" aria-labelledby="write-title">
            <h2 id="write-title">Write</h2>
            <label class="field">
              <span class="field__label">Subject</span>
              <input type="text" [attr.maxlength]="subjectMax" [value]="subject()" (input)="subject.set($any($event.target).value)"
                     placeholder="New course: System Design Fundamentals" />
              <span class="field__count">{{ subject().length }}/{{ subjectMax }}</span>
            </label>
            <label class="field">
              <span class="field__label">Message</span>
              <textarea rows="12" [attr.maxlength]="bodyMax" [value]="body()" (input)="body.set($any($event.target).value)"
                        placeholder="What's new, when it starts, and a link to it."></textarea>
              <span class="field__hint">Plain text. Leave a blank line between paragraphs; links become clickable.
                Each email starts with "Hi" and the learner's first name, and ends with an unsubscribe link.</span>
            </label>

            @if (feedback(); as f) {
              <p class="feedback" [class.feedback--error]="f.error" role="status">{{ f.text }}</p>
            }

            <div class="actions">
              <button type="button" class="btn btn--secondary" [disabled]="!canSubmit() || !d.mail.enabled || busy()" (click)="sendTest()">
                {{ busy() === 'test' ? 'Sending test…' : 'Send test to me' }}
              </button>
              <button type="button" class="btn btn--primary"
                      [disabled]="!canSubmit() || !d.mail.enabled || busy() || d.subscribers === 0 || sending()"
                      (click)="send(d.subscribers)">
                {{ busy() === 'send' ? 'Starting…' : 'Send to ' + (d.subscribers | number) + ' ' + (d.subscribers === 1 ? 'learner' : 'learners') }}
              </button>
            </div>
            @if (sending()) { <p class="field__hint">Another announcement is still sending. You can send again when it's done.</p> }
          </section>

          <section class="card card--preview" aria-labelledby="preview-title">
            <h2 id="preview-title">Preview</h2>
            <div class="email">
              <p class="email__subject">{{ subject() || 'Subject' }}</p>
              <p class="email__brand">DGH Tech Solutions</p>
              <p>Hi <span class="email__name">[first name]</span>,</p>
              @for (p of paragraphs(); track $index) {
                <p>@for (line of p; track $index; let last = $last) {<span>{{ line }}</span>@if (!last) {<br>}}</p>
              } @empty {
                <p class="email__placeholder">Your message appears here.</p>
              }
              <p class="email__footer">You're getting this because you chose to receive announcements from DGH Tech Solutions.
                <span class="email__unsub">Unsubscribe</span></p>
            </div>
          </section>
        </div>

        <section class="card" aria-labelledby="history-title">
          <h2 id="history-title">Sent</h2>
          @if (d.items.length === 0) {
            <p class="empty">Nothing sent yet.</p>
          } @else {
            <ul class="history">
              @for (a of d.items; track a._id) {
                <li class="history__item">
                  <div class="history__main">
                    <span class="history__subject">{{ a.subject }}</span>
                    <span class="history__meta">{{ a.startedAt | date: 'MMM d, y, h:mm a' }}@if (a.createdByName) { · {{ a.createdByName }} }</span>
                  </div>
                  <div class="history__status">
                    @switch (a.status) {
                      @case ('sending') {
                        <span class="status">Sending {{ a.sentCount | number }} of {{ a.recipientCount | number }}</span>
                        <span class="progress" role="progressbar" [attr.aria-valuenow]="a.sentCount" aria-valuemin="0" [attr.aria-valuemax]="a.recipientCount"
                              [attr.aria-label]="'Sent ' + a.sentCount + ' of ' + a.recipientCount">
                          <span class="progress__bar" [style.width.%]="progress(a)"></span>
                        </span>
                      }
                      @case ('sent') {
                        <span class="status status--done">Sent to {{ a.sentCount | number }}</span>
                        @if (a.failedCount) { <span class="status status--warn">{{ a.failedCount | number }} failed</span> }
                      }
                      @case ('failed') {
                        <span class="status status--warn">Stopped after {{ a.sentCount | number }} of {{ a.recipientCount | number }}</span>
                        <button type="button" class="btn btn--small" [disabled]="busy() || sending() || !d.mail.enabled" (click)="resume(a)">Resume</button>
                      }
                    }
                  </div>
                  @if (a.status === 'failed' && a.lastError) { <p class="history__error">{{ a.lastError }}</p> }
                </li>
              }
            </ul>
          }
        </section>
      } @else if (!loadError()) {
        <p class="empty">Loading…</p>
      }
    </div>
  `,
  styles: [`
    .admin-page { max-width: 1100px; }
    .page-header { margin-bottom: 1.25rem; }
    h1 { font-size: var(--fs-2xl); font-weight: 700; color: var(--clr-dark); margin: 0; }
    .page-sub { margin: .25rem 0 0; color: var(--muted); font-size: var(--fs-md); }
    h2 { font-size: var(--fs-base); font-weight: 700; color: var(--ink); margin: 0 0 1rem; }

    .notice { background: #fffbeb; border: 1px solid #fde68a; color: #78350f; border-radius: 10px; padding: .8rem 1rem; margin-bottom: 1rem; font-size: var(--fs-md); line-height: 1.5; }
    .notice--error { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .link { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: inherit; text-decoration: underline; cursor: pointer; }

    .audience { display: flex; align-items: baseline; gap: .5rem; margin-bottom: 1rem; color: var(--muted); font-size: var(--fs-md); }
    .audience__n { font-size: var(--fs-2xl); font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }

    .compose { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.25rem; margin-bottom: 1.25rem; }
    .card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 1.25rem 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,.05); }
    .compose + .card { margin-top: 0; }

    .field { display: flex; flex-direction: column; gap: .35rem; margin-bottom: 1rem; position: relative; }
    .field__label { font-size: var(--fs-sm); font-weight: 600; color: var(--ink); }
    .field__count { position: absolute; right: 0; top: 0; font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; }
    .field__hint { font-size: var(--fs-xs); color: var(--muted); line-height: 1.5; margin: 0; }
    input, textarea { font: inherit; font-size: var(--fs-md); color: var(--ink); border: 1px solid var(--line-2); border-radius: 8px; padding: .6rem .75rem; background: #fff; }
    textarea { resize: vertical; min-height: 200px; line-height: 1.55; }
    input:focus, textarea:focus { outline: none; border-color: var(--brand); box-shadow: 0 0 0 3px var(--brand-50); }

    .actions { display: flex; justify-content: flex-end; gap: .6rem; flex-wrap: wrap; margin-bottom: .5rem; }
    .btn { font: inherit; font-size: var(--fs-sm); font-weight: 600; border-radius: 8px; padding: .55rem 1rem; cursor: pointer; border: 1px solid transparent; }
    .btn:disabled { opacity: .55; cursor: not-allowed; }
    .btn--primary { background: var(--brand); color: #fff; border-color: var(--brand); }
    .btn--primary:hover:not(:disabled) { background: var(--brand-hover); }
    .btn--secondary, .btn--small { background: #fff; color: var(--ink); border-color: var(--line-2); }
    .btn--secondary:hover:not(:disabled), .btn--small:hover:not(:disabled) { background: var(--surface); }
    .btn--small { padding: .3rem .7rem; font-size: var(--fs-xs); }

    .feedback { margin: 0 0 .75rem; font-size: var(--fs-sm); color: #166534; }
    .feedback--error { color: #b91c1c; }

    .card--preview { background: var(--surface); }
    .email { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: 1.25rem 1.4rem; font-size: var(--fs-md); line-height: 1.6; color: var(--ink); overflow-wrap: anywhere; }
    .email p { margin: 0 0 .9rem; }
    .email__subject { font-weight: 700; padding-bottom: .75rem; border-bottom: 1px solid var(--line); }
    .email__brand { font-weight: 700; }
    .email__placeholder, .email__name { color: var(--muted); }
    .email__footer { margin-top: 1.25rem !important; padding-top: .75rem; border-top: 1px solid var(--line); font-size: var(--fs-xs); color: var(--muted); }
    .email__unsub { text-decoration: underline; }

    .empty { color: var(--muted); font-size: var(--fs-md); margin: 0; }
    .history { list-style: none; margin: 0; padding: 0; }
    .history__item { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .25rem 1rem; padding: .8rem 0; border-top: 1px solid var(--line); }
    .history__item:first-child { border-top: 0; padding-top: 0; }
    .history__main { display: flex; flex-direction: column; gap: .1rem; min-width: 0; }
    .history__subject { font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .history__meta { font-size: var(--fs-xs); color: var(--muted); }
    .history__status { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; justify-content: flex-end; }
    .history__error { grid-column: 1 / -1; margin: 0; font-size: var(--fs-xs); color: #b91c1c; }
    .status { font-size: var(--fs-sm); color: var(--ink); font-variant-numeric: tabular-nums; }
    .status--done { color: #166534; }
    .status--warn { color: #b45309; }
    .progress { width: 120px; height: 6px; border-radius: 999px; background: var(--brand-100); overflow: hidden; }
    .progress__bar { display: block; height: 100%; background: var(--brand); transition: width .3s ease; }

    @media (max-width: 900px) { .compose { grid-template-columns: 1fr; } }
    @media (max-width: 600px) {
      .card { padding: 1rem; }
      .history__item { grid-template-columns: 1fr; }
      .history__status { justify-content: flex-start; }
    }
  `],
})
export class AdminAnnouncementsComponent implements OnInit {
  private api = inject(AnnouncementService);
  private destroyRef = inject(DestroyRef);
  private poll?: Subscription;

  readonly subjectMax = SUBJECT_MAX;
  readonly bodyMax = BODY_MAX;

  data      = signal<AnnouncementsOverview | null>(null);
  loadError = signal('');
  subject   = signal('');
  body      = signal('');
  busy      = signal<'' | 'test' | 'send' | 'resume'>('');
  feedback  = signal<{ text: string; error: boolean } | null>(null);

  paragraphs = computed(() => previewParagraphs(this.body()));
  canSubmit  = computed(() => !!this.subject().trim() && !!this.body().trim());
  sending    = computed(() => !!this.data()?.items.some(a => a.status === 'sending'));

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.overview().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.loadError.set('');
        this.data.set(res.data ?? null);
        this.schedulePoll();
      },
      error: () => this.loadError.set('Couldn\'t load announcements.'),
    });
  }

  sendTest(): void {
    this.busy.set('test');
    this.feedback.set(null);
    this.api.sendTest(this.subject(), this.body()).subscribe({
      next: (res) => { this.busy.set(''); this.feedback.set({ text: res.message || 'Test sent.', error: false }); },
      error: (e) => { this.busy.set(''); this.feedback.set({ text: e?.error?.message || 'The test couldn\'t be sent.', error: true }); },
    });
  }

  send(subscribers: number): void {
    const who = subscribers === 1 ? '1 learner' : `${subscribers.toLocaleString('en-US')} learners`;
    if (!confirm(`Send "${this.subject().trim()}" to ${who}?\n\nThis can't be undone. Send yourself a test first if you haven't.`)) return;
    this.busy.set('send');
    this.feedback.set(null);
    this.api.send(this.subject(), this.body(), subscribers).subscribe({
      next: () => {
        this.busy.set('');
        this.subject.set('');
        this.body.set('');
        this.feedback.set({ text: `Sending to ${who}. You can leave this page; it keeps going.`, error: false });
        this.load();
      },
      error: (e) => {
        this.busy.set('');
        this.feedback.set({ text: e?.error?.message || 'Sending couldn\'t start.', error: true });
        this.load();   // e.g. the subscriber count changed: show the new number
      },
    });
  }

  resume(a: Announcement): void {
    this.busy.set('resume');
    this.api.resume(a._id).subscribe({
      next: () => { this.busy.set(''); this.load(); },
      error: (e) => { this.busy.set(''); this.feedback.set({ text: e?.error?.message || 'Couldn\'t resume.', error: true }); this.load(); },
    });
  }

  progress(a: Announcement): number {
    return a.recipientCount ? Math.min(100, (a.sentCount + a.failedCount) / a.recipientCount * 100) : 0;
  }

  /** While something is sending, refresh every 3 seconds to show progress. */
  private schedulePoll(): void {
    this.poll?.unsubscribe();
    if (!this.sending()) return;
    this.poll = timer(3000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }
}
