import { Component, OnInit, signal, inject, DestroyRef } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ContactService, MessageCounts } from '../../../core/services/contact.service';
import { SettingsService } from '../../../core/services/settings.service';
import { ContactMessage, SiteSettings } from '../../../core/models';
import { INQUIRY_LABELS } from '../../../core/data/contact-options';

import { IconComponent } from '../../../shared/components/icon/icon.component';
@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [IconComponent, DatePipe],
  template: `
    <div class="admin-page">
      <div class="page-header">
        <h1>Messages</h1>
        @if (counts().new > 0) {
          <span class="unread-badge">{{ counts().new }} new</span>
        }
        <button class="refresh-btn" (click)="load()" [disabled]="loading()"><app-icon name="refresh" [size]="15" /> Refresh</button>
      </div>

      <div class="tabs" role="tablist" aria-label="Filter messages by status">
        @for (t of tabs; track t.value) {
          <button type="button" role="tab" class="tab" [class.is-active]="status() === t.value"
                  [attr.aria-selected]="status() === t.value" (click)="setStatus(t.value)">
            {{ t.label }} <span class="tab__count">{{ counts()[t.value || 'all'] }}</span>
          </button>
        }
      </div>

      @if (loadError()) {
        <div class="alert-error">{{ loadError() }} <button class="retry-link" (click)="load()">Retry</button></div>
      }

      @if (loading()) {
        <div class="loading-state">
          <div class="spinner"></div>
          <span>Loading messages…</span>
        </div>
      } @else if (messages().length === 0) {
        <div class="empty-state">
          <app-icon class="empty-icon" name="inbox" [size]="32" [stroke]="1.5" />
          <p>{{ status() ? 'No ' + status() + ' messages.' : 'No messages yet.' }}</p>
          <span>{{ status() ? 'Try another filter.' : 'Contact form submissions will appear here.' }}</span>
        </div>
      } @else {
        <div class="messages-list">
          @for (m of messages(); track m._id) {
            <div class="message-card" [class.is-new]="m.status === 'new'" [class.is-expanded]="expandedId() === m._id">
              <div class="msg-header" role="button" tabindex="0" [attr.aria-expanded]="expandedId() === m._id"
                   [attr.aria-label]="'Message from ' + m.name + ', ' + m.status"
                   (click)="expand(m._id)" (keydown.enter)="expand(m._id)" (keydown.space)="$event.preventDefault(); expand(m._id)">
                <div class="sender">
                  <strong>{{ m.name }}</strong>
                  <span class="email">{{ m.email }}</span>
                  @if (m.company) { <span class="company">&#x1F3E2; {{ m.company }}</span> }
                </div>
                <div class="meta">
                  @if (m.inquiryType && m.inquiryType !== 'general') { <span class="type-tag">{{ inquiryLabel(m.inquiryType) }}</span> }
                  @if (m.serviceInterest && !(m.inquiryType && m.serviceInterest === inquiryLabel(m.inquiryType))) { <span class="service-tag">{{ m.serviceInterest }}</span> }
                  <span class="date">{{ m.createdAt | date:'MMM d, y' }}</span>
                  <span class="status-badge status-{{ m.status }}">{{ m.status }}</span>
                  <app-icon class="expand-icon" [name]="expandedId() === m._id ? 'chevron-up' : 'chevron-down'" [size]="16" />
                </div>
              </div>

              @if (expandedId() === m._id) {
                <div class="msg-body">
                  @if (m.subject) { <p class="msg-subject"><strong>Subject:</strong> {{ m.subject }}</p> }
                  <p class="msg-text">{{ m.message }}</p>
                  @if (m.phone) { <p class="msg-detail"><app-icon name="phone" [size]="14" /> {{ m.phone }}</p> }
                  @if (detailRows(m).length) {
                    <dl class="msg-details">
                      @for (row of detailRows(m); track row[0]) { <div><dt>{{ row[0] }}</dt><dd>{{ row[1] }}</dd></div> }
                    </dl>
                  }

                  @if (actionError()[m._id]) {
                    <div class="action-error">{{ actionError()[m._id] }}</div>
                  }

                  <div class="msg-actions">
                    <!-- Reply via Gmail -->
                    <button class="btn-action btn-reply"
                            [disabled]="actionLoading()[m._id]"
                            (click)="openReply(m, $event)">
                      <app-icon name="mail" [size]="15" /> Reply via Gmail
                    </button>

                    <!-- Mark as Read -->
                    @if (m.status === 'new') {
                      <button class="btn-action btn-read"
                              [disabled]="actionLoading()[m._id]"
                              (click)="doStatus(m._id, 'read', $event)">
                        <app-icon name="eye" [size]="15" /> {{ actionLoading()[m._id] ? '…' : 'Mark read' }}
                      </button>
                    }

                    <!-- Mark as Replied -->
                    @if (m.status === 'new' || m.status === 'read') {
                      <button class="btn-action btn-replied"
                              [disabled]="actionLoading()[m._id]"
                              (click)="doStatus(m._id, 'replied', $event)">
                        <app-icon name="reply" [size]="15" /> {{ actionLoading()[m._id] ? '…' : 'Mark replied' }}
                      </button>
                    }

                    <!-- Unarchive / Archive -->
                    @if (m.status === 'archived') {
                      <button class="btn-action btn-read"
                              [disabled]="actionLoading()[m._id]"
                              (click)="doStatus(m._id, 'new', $event)">
                        <app-icon name="rotate-ccw" [size]="15" /> Restore
                      </button>
                    } @else {
                      <button class="btn-action btn-archive"
                              [disabled]="actionLoading()[m._id]"
                              (click)="doStatus(m._id, 'archived', $event)">
                        <app-icon name="archive" [size]="15" /> Archive
                      </button>
                    }

                    <!-- Delete -->
                    <button class="btn-action btn-delete"
                            [disabled]="actionLoading()[m._id]"
                            (click)="remove(m._id, $event)">
                      <app-icon name="trash" [size]="15" /> Delete
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
        @if (pages() > 1) {
          <nav class="pager" aria-label="Messages pages">
            <button type="button" class="refresh-btn" (click)="goPage(page() - 1)" [disabled]="page() <= 1 || loading()"><app-icon name="chevron-left" [size]="15" /> Newer</button>
            <span>Page {{ page() }} of {{ pages() }} · {{ total() }} messages</span>
            <button type="button" class="refresh-btn" (click)="goPage(page() + 1)" [disabled]="page() >= pages() || loading()">Older <app-icon name="chevron-right" [size]="15" /></button>
          </nav>
        }
      }
    </div>
  `,
  styles: [`
    .admin-page { max-width: 900px; }

    /* Header */
    .page-header { display:flex; align-items:center; gap:.75rem; margin-bottom:1.5rem; flex-wrap:wrap; }
    h1 { font-size:var(--fs-2xl); font-weight:700; color:var(--clr-dark); margin:0; flex:1; }
    .unread-badge { background:var(--clr-primary); color:#fff; font-size:var(--fs-sm); font-weight:700; padding:.25rem .8rem; border-radius:999px; }
    .refresh-btn { font-size:var(--fs-sm); padding:.35rem .9rem; border:1px solid var(--clr-border); border-radius:6px; background:#fff; cursor:pointer; color:var(--clr-dark); font-weight:600; transition:all .2s; margin-left:auto; }
    .refresh-btn:hover:not(:disabled) { border-color:var(--clr-primary); color:var(--clr-primary); }
    .refresh-btn:disabled { opacity:.5; cursor:not-allowed; }

    /* Status tabs + pager */
    .tabs { display:flex; gap:.25rem; flex-wrap:wrap; border-bottom:1px solid var(--clr-border); margin-bottom:1rem; }
    .tab { padding:.55rem .85rem; font-size:var(--fs-md); font-weight:600; color:var(--clr-text-sub); border-bottom:2px solid transparent; margin-bottom:-1px; }
    .tab:hover { color:var(--clr-dark); }
    .tab.is-active { color:var(--clr-primary); border-bottom-color:var(--clr-primary); }
    .tab__count { font-size:var(--fs-xs); font-weight:600; color:var(--clr-text-muted); margin-left:.25rem; }
    .pager { display:flex; align-items:center; justify-content:space-between; gap:.75rem; margin-top:1rem; font-size:var(--fs-md); color:var(--clr-text-sub); }
    .pager .refresh-btn { margin-left:0; }
    .msg-header:focus-visible { outline:2px solid var(--clr-primary); outline-offset:-2px; }

    /* Alerts */
    .alert-error { background:#fef2f2; border:1px solid #fecaca; color:#dc2626; padding:.75rem 1rem; border-radius:8px; font-size:var(--fs-md); margin-bottom:1rem; display:flex; align-items:center; gap:.75rem; }
    .retry-link { background:none; border:none; color:#dc2626; font-weight:700; cursor:pointer; text-decoration:underline; padding:0; }
    .action-error { background:#fef2f2; border:1px solid #fecaca; color:#dc2626; padding:.5rem .75rem; border-radius:6px; font-size:var(--fs-sm); margin-bottom:.75rem; }

    /* Loading */
    .loading-state { display:flex; align-items:center; gap:.75rem; padding:3rem 1.5rem; color:var(--clr-text-sub); font-size:var(--fs-base); }
    .spinner { width:20px; height:20px; border:2px solid var(--clr-border); border-top-color:var(--clr-primary); border-radius:50%; animation:spin .7s linear infinite; }
    @keyframes spin { to { transform:rotate(360deg); } }

    /* Empty state */
    .empty-state { background:#fff; border:1px solid var(--clr-border); border-radius:12px; padding:4rem 2rem; text-align:center; color:var(--clr-text-sub); }
    .empty-icon { font-size:2.5rem; margin-bottom:.75rem; }
    .empty-state p { font-size:var(--fs-base); font-weight:600; color:var(--clr-dark); margin:0 0 .25rem; }
    .empty-state span { font-size:var(--fs-md); }

    /* Card */
    .messages-list { display:flex; flex-direction:column; gap:.75rem; }
    .message-card { background:#fff; border-radius:12px; box-shadow:0 2px 16px rgba(0,0,0,.06); overflow:hidden; transition:box-shadow .2s; }
    .message-card:hover { box-shadow:0 4px 20px rgba(0,0,0,.1); }
    .message-card.is-new { background:#fafbff; }
    .message-card.is-expanded { box-shadow:0 6px 24px rgba(0,0,0,.12); }

    /* Card header */
    .msg-header { cursor:pointer; display:flex; align-items:center; justify-content:space-between; padding:1.1rem 1.25rem; gap:1rem; flex-wrap:wrap; }
    .sender { display:flex; flex-direction:column; gap:.2rem; }
    .sender strong { font-size:var(--fs-base); font-weight:700; color:var(--clr-dark); }
    .email   { font-size:var(--fs-sm); color:var(--clr-text-sub); }
    .company { font-size:var(--fs-sm); color:var(--clr-text-muted); }
    .meta    { display:flex; align-items:center; gap:.6rem; flex-wrap:wrap; }
    .service-tag { font-size:var(--fs-xs); font-weight:700; padding:.2rem .65rem; border-radius:6px; background:rgba(var(--clr-primary-rgb),.1); color:var(--clr-primary); white-space:nowrap; }
    .date    { font-size:var(--fs-sm); color:var(--clr-text-muted); }
    .expand-icon { font-size:var(--fs-xs); color:var(--clr-text-muted); }

    /* Status badges */
    .status-badge { font-size:var(--fs-xs); font-weight:700; padding:.2rem .65rem; border-radius:999px; text-transform:capitalize; white-space:nowrap; }
    .status-new      { background:rgba(var(--clr-primary-rgb),.12); color:var(--clr-primary); }
    .status-read     { background:rgba(16,185,129,.12); color:#065f46; }
    .status-replied  { background:rgba(245,158,11,.12); color:#92400e; }
    .status-archived { background:var(--clr-gray-100); color:var(--clr-text-muted); }

    /* Card body */
    .msg-body { padding:1.25rem 1.5rem; border-top:1px solid rgba(0,0,0,.06); cursor:default; }
    .type-tag { font-size:var(--fs-xs); font-weight:600; padding:.15rem .5rem; border-radius:4px; background:var(--brand-50); color:var(--brand); }
    .msg-details { display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:.5rem 1.5rem; margin:.75rem 0; padding:.75rem 1rem; background:var(--surface); border-radius:8px; }
    .msg-details dt { font-size:var(--fs-xs); font-weight:600; color:var(--muted); }
    .msg-details dd { margin:0; font-size:var(--fs-md); color:var(--ink); }
    .msg-subject { font-size:var(--fs-sm); color:var(--clr-text-muted); margin:0 0 .75rem; }
    .msg-text    { color:var(--clr-dark); line-height:1.75; margin:0 0 .75rem; font-size:var(--fs-md); white-space:pre-wrap; }
    .msg-detail  { font-size:var(--fs-sm); color:var(--clr-text-muted); margin:0 0 1rem; }

    /* Action buttons */
    .msg-actions { display:flex; gap:.6rem; flex-wrap:wrap; margin-top:1rem; padding-top:.75rem; border-top:1px solid rgba(0,0,0,.06); }
    .btn-action { font-size:var(--fs-sm); padding:.4rem .9rem; border-radius:7px; border:1px solid; cursor:pointer; font-weight:600; transition:all .18s; white-space:nowrap; }
    .btn-action:disabled { opacity:.5; cursor:not-allowed; }
    .btn-reply   { border-color:#1b5bd9; color:#1b5bd9; background:rgba(37,99,235,.06); }
    .btn-reply:hover:not(:disabled)   { background:#1b5bd9; color:#fff; }
    .btn-read    { border-color:#16a34a; color:#16a34a; background:rgba(22,163,74,.06); }
    .btn-read:hover:not(:disabled)    { background:#16a34a; color:#fff; }
    .btn-replied { border-color:#d97706; color:#d97706; background:rgba(217,119,6,.06); }
    .btn-replied:hover:not(:disabled) { background:#d97706; color:#fff; }
    .btn-archive { border-color:var(--clr-gray-400); color:var(--clr-text-muted); background:transparent; }
    .btn-archive:hover:not(:disabled) { background:var(--clr-gray-100); color:var(--clr-dark); }
    .btn-delete  { border-color:#dc2626; color:#dc2626; background:rgba(220,38,38,.06); margin-left:auto; }
    .btn-delete:hover:not(:disabled)  { background:#dc2626; color:#fff; }

    @media (max-width: 600px) {
      .msg-header { flex-direction:column; align-items:flex-start; }
      .meta { justify-content:flex-start; }
      .btn-delete { margin-left:0; }
    }
  `],
})
export class MessagesComponent implements OnInit {
  messages      = signal<ContactMessage[]>([]);
  loading       = signal(true);
  loadError     = signal('');
  expandedId    = signal<string | null>(null);
  actionLoading = signal<Record<string, boolean>>({});
  actionError   = signal<Record<string, string>>({});

  private settings: SiteSettings | null = null;
  private destroyRef = inject(DestroyRef);

  // Server-side pagination and filtering; counts are inbox-wide totals from the API.
  readonly pageSize = 20;
  readonly tabs: { value: ContactMessage['status'] | ''; label: string }[] = [
    { value: '', label: 'All' }, { value: 'new', label: 'New' }, { value: 'read', label: 'Read' },
    { value: 'replied', label: 'Replied' }, { value: 'archived', label: 'Archived' },
  ];
  status = signal<ContactMessage['status'] | ''>('');
  page   = signal(1);
  pages  = signal(1);
  total  = signal(0);
  counts = signal<MessageCounts>({ all: 0, new: 0, read: 0, replied: 0, archived: 0 });

  constructor(
    private contactSvc: ContactService,
    private settingsSvc: SettingsService,
  ) {}

  inquiryLabel(t: NonNullable<ContactMessage['inquiryType']>): string { return INQUIRY_LABELS[t] ?? t; }

  /** Inquiry-specific answers as label/value pairs (only those that were provided). */
  detailRows(m: ContactMessage): [string, string][] {
    const d = m.details ?? {};
    const rows: [string, string | undefined][] = [
      ['Course', d.courseTitle], ['Preferred format', d.courseFormat], ['Service', d.service],
      ['Budget', d.budget], ['Timeline', d.timeline], ['Team size', d.teamSize], ['Support topic', d.supportTopic],
      ['Account', m.userId ? 'Sent while signed in' : undefined],
    ];
    return rows.filter((r): r is [string, string] => !!r[1]);
  }

  ngOnInit(): void {
    this.settingsSvc.get().subscribe();
    this.settingsSvc.latest$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(s => this.settings = s);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.contactSvc.getMessages(this.page(), this.pageSize, this.status()).subscribe({
      next: r => {
        // A deletion can empty the last page — step back instead of showing an empty page.
        if (!(r.data ?? []).length && this.page() > 1) { this.page.update(p => p - 1); this.load(); return; }
        this.messages.set(r.data ?? []);
        if (r.counts) this.counts.set(r.counts);
        this.total.set(r.pagination?.total ?? (r.data ?? []).length);
        this.pages.set(Math.max(1, r.pagination?.pages ?? 1));
        this.loading.set(false);
      },
      error: () => { this.loadError.set('Failed to load messages. Check your connection.'); this.loading.set(false); },
    });
  }

  setStatus(s: ContactMessage['status'] | ''): void {
    if (s === this.status()) return;
    this.status.set(s);
    this.page.set(1);
    this.expandedId.set(null);
    this.load();
  }

  goPage(p: number): void {
    if (p < 1 || p > this.pages()) return;
    this.page.set(p);
    this.expandedId.set(null);
    this.load();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  expand(id: string): void {
    this.expandedId.update(v => v === id ? null : id);
  }

  doStatus(id: string, status: ContactMessage['status'], e: Event): void {
    e.stopPropagation();
    this.setLoading(id, true);
    this.setError(id, '');
    this.contactSvc.updateStatus(id, status).subscribe({
      next: () => {
        const prev = this.messages().find(m => m._id === id)?.status;
        this.messages.update(list => list.map(m => m._id === id ? { ...m, status } : m));
        if (prev && prev !== status) {
          this.counts.update(c => ({ ...c, [prev]: Math.max(0, c[prev] - 1), [status]: c[status] + 1 }));
        }
        this.setLoading(id, false);
      },
      error: () => {
        this.setError(id, 'Failed to update status. Please try again.');
        this.setLoading(id, false);
      },
    });
  }

  openReply(m: ContactMessage, e: Event): void {
    e.stopPropagation();
    const to      = encodeURIComponent(m.email);
    const subject = encodeURIComponent(`Re: ${m.subject || m.serviceInterest || 'Your Inquiry'}`);

    const biz      = this.settings?.businessName || 'DGH TECH SOLUTIONS';
    const bizEmail = this.settings?.email        || 'contact@dghtechsolutions.com';

    const bodyLines = [
      `Hello ${m.name},`,
      '',
      `Thank you for contacting ${biz}.`,
      '',
      '[Write your response here]',
      '',
      `Best regards,`,
      biz,
      `Email: ${bizEmail}`,
    ];

    const body = encodeURIComponent(bodyLines.join('\n'));
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}&body=${body}`,
      '_blank',
      'noopener,noreferrer'
    );

    // Auto-mark as replied if it was new or read
    if (m.status === 'new' || m.status === 'read') {
      this.doStatus(m._id, 'replied', new Event('click'));
    }
  }

  remove(id: string, e: Event): void {
    e.stopPropagation();
    if (!confirm('Permanently delete this message?')) return;
    this.setLoading(id, true);
    this.contactSvc.delete(id).subscribe({
      next: () => { this.setLoading(id, false); this.load(); },
      error: () => { this.setError(id, 'Failed to delete message.'); this.setLoading(id, false); },
    });
  }

  private setLoading(id: string, val: boolean): void {
    this.actionLoading.update(m => ({ ...m, [id]: val }));
  }

  private setError(id: string, msg: string): void {
    this.actionError.update(m => ({ ...m, [id]: msg }));
  }
}
