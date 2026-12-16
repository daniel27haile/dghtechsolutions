import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Course, CourseCohort, CourseModule, Resource } from '../../../../core/models';
import { CourseService } from '../../../../core/services/course.service';
import { ResourceService } from '../../../../core/services/resource.service';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
interface CohortDraft extends Omit<CourseCohort, 'startDate' | 'endDate' | '_id'> {
  _id?: string;
  startDate: string;   // yyyy-mm-dd
  endDate: string;
}

const LINES = (v: string) => v.split('\n').map(s => s.trim()).filter(Boolean);
const toDateInput = (iso?: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');

@Component({
  selector: 'app-admin-course-form',
  standalone: true,
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './course-form.component.html',
  styleUrls: ['./course-form.component.scss'],
})
export class AdminCourseFormComponent implements OnInit, HasUnsavedChanges {
  private svc = inject(CourseService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private resourceSvc = inject(ResourceService);

  /** Study resources that can be attached to lessons (quizzes, flashcards, PDFs, bundles). */
  resources = signal<Resource[]>([]);
  openLesson = signal<string | null>(null);

  id: string | null = null;
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  saved = signal(false);
  section = signal<'basics' | 'content' | 'curriculum' | 'formats' | 'instructor' | 'publish'>('basics');

  readonly levels = ['Beginner', 'Intermediate', 'Advanced', 'All Levels'];
  readonly categories = ['Web Development', 'Cloud & DevOps', 'AI Integration', 'Interview Preparation', 'Data & Analytics'];

  // ── Form model ────────────────────────────────────────────────────────────
  m = {
    title: '', slug: '', subtitle: '', description: '', category: 'Web Development', level: 'All Levels', language: 'English',
    thumbnailUrl: '', tags: '',
    outcomes: '', requirements: '', audience: '', tools: '',
    instructor: { name: '', title: '', bio: '', avatarUrl: '', linkedinUrl: '' },
    certificate: true, isFeatured: false, isPublished: false, sortOrder: 0,
    selfPaced: { enabled: true, price: 0, salePrice: null as number | null, durationHours: 0, lessonCount: 0, accessDays: 0, includes: '' },
    live: { enabled: false, price: 0, salePrice: null as number | null, durationWeeks: 0, sessionsPerWeek: 0, sessionLength: '', includes: '' },
  };
  curriculum: CourseModule[] = [];
  cohorts: CohortDraft[] = [];
  faqs: { question: string; answer: string }[] = [];

  /** Snapshot of the last loaded/saved payload; differences mean unsaved edits. */
  private savedSnapshot = '';

  hasUnsavedChanges(): boolean {
    return !this.loading() && !this.saving() && JSON.stringify(this.payload()) !== this.savedSnapshot;
  }

  @HostListener('window:beforeunload', ['$event'])
  warnOnUnload(e: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) e.preventDefault();
  }

  ngOnInit(): void {
    this.savedSnapshot = JSON.stringify(this.payload());
    this.resourceSvc.getAll().subscribe({ next: r => this.resources.set(r.data ?? []), error: () => {} });
    this.id = this.route.snapshot.paramMap.get('id');
    if (!this.id) return;
    this.loading.set(true);
    this.svc.adminGet(this.id).subscribe({
      next: r => { this.fill(r.data!); this.loading.set(false); },
      error: () => { this.error.set('Could not load this course.'); this.loading.set(false); },
    });
  }

  private fill(c: Course): void {
    this.m = {
      title: c.title, slug: c.slug, subtitle: c.subtitle, description: c.description, category: c.category,
      level: c.level, language: c.language, thumbnailUrl: c.thumbnailUrl, tags: (c.tags ?? []).join(', '),
      outcomes: c.outcomes.join('\n'), requirements: c.requirements.join('\n'), audience: c.audience.join('\n'), tools: c.tools.join('\n'),
      instructor: { ...c.instructor },
      certificate: c.certificate, isFeatured: c.isFeatured, isPublished: c.isPublished, sortOrder: c.sortOrder,
      selfPaced: { ...c.selfPaced, includes: c.selfPaced.includes.join('\n') },
      live: {
        enabled: c.live.enabled, price: c.live.price, salePrice: c.live.salePrice, durationWeeks: c.live.durationWeeks,
        sessionsPerWeek: c.live.sessionsPerWeek, sessionLength: c.live.sessionLength, includes: c.live.includes.join('\n'),
      },
    };
    this.curriculum = (c.curriculum ?? []).map(mod => ({
      ...mod,
      lessons: mod.lessons.map(l => ({ ...l, videoUrl: l.videoUrl ?? '', content: l.content ?? '', resourceId: l.resourceId ? String(l.resourceId) : '' })),
    }));
    this.cohorts = (c.live.cohorts ?? []).map(ch => ({
      _id: ch._id, label: ch.label, startDate: toDateInput(ch.startDate), endDate: toDateInput(ch.endDate),
      schedule: ch.schedule, timezone: ch.timezone, seatsTotal: ch.seatsTotal, seatsTaken: ch.seatsTaken ?? 0, status: ch.status ?? 'OPEN',
      meetingUrl: ch.meetingUrl ?? '',
    }));
    this.faqs = (c.faqs ?? []).map(f => ({ ...f }));
    if (!this.categories.includes(c.category)) this.categories.push(c.category);
    this.savedSnapshot = JSON.stringify(this.payload());
  }

  // ── Builders ──────────────────────────────────────────────────────────────
  private blankLesson() { return { title: '', duration: '', isPreview: false, videoUrl: '', content: '', resourceId: '' }; }
  addModule(): void { this.curriculum.push({ title: '', summary: '', lessons: [this.blankLesson()] }); }
  lessonKey(mi: number, li: number): string { return `${mi}-${li}`; }
  toggleLesson(key: string): void { this.openLesson.set(this.openLesson() === key ? null : key); }

  /** Free/Paid toggle per format. Free = price 0 (single source of truth for pricing type). */
  isFree(fmt: 'selfPaced' | 'live'): boolean { return !Number(this.m[fmt].price); }
  setFree(fmt: 'selfPaced' | 'live', free: boolean): void {
    if (free) { this.m[fmt].price = 0; this.m[fmt].salePrice = null; }
    else if (!Number(this.m[fmt].price)) { this.m[fmt].price = fmt === 'live' ? 299 : 49; }
  }
  removeModule(i: number): void {
    const n = this.curriculum[i]?.lessons.filter(l => l.title.trim()).length ?? 0;
    if (n && !confirm(`Remove this module and its ${n} lesson(s)? Learners' progress on those lessons will no longer count.`)) return;
    this.curriculum.splice(i, 1);
  }
  moveModule(i: number, d: -1 | 1): void {
    const j = i + d; if (j < 0 || j >= this.curriculum.length) return;
    [this.curriculum[i], this.curriculum[j]] = [this.curriculum[j], this.curriculum[i]];
  }
  addLesson(mi: number): void { this.curriculum[mi].lessons.push(this.blankLesson()); this.openLesson.set(this.lessonKey(mi, this.curriculum[mi].lessons.length - 1)); }
  removeLesson(mi: number, li: number): void { this.curriculum[mi].lessons.splice(li, 1); }

  addCohort(): void {
    this.cohorts.push({ label: '', startDate: '', endDate: '', schedule: '', timezone: 'PT', seatsTotal: 25, seatsTaken: 0, status: 'OPEN', meetingUrl: '' });
  }
  removeCohort(i: number): void {
    const ch = this.cohorts[i];
    if ((ch.seatsTaken ?? 0) > 0) {
      alert(`${ch.seatsTaken} learner(s) are enrolled in this class, so it can't be removed. Untick "Open for enrollment" to close it instead.`);
      return;
    }
    this.cohorts.splice(i, 1);
  }

  addFaq(): void { this.faqs.push({ question: '', answer: '' }); }
  removeFaq(i: number): void { this.faqs.splice(i, 1); }

  // ── Save ──────────────────────────────────────────────────────────────────
  private validate(): string | null {
    if (!this.m.title.trim()) return 'Title is required.';
    if (!this.m.selfPaced.enabled && !this.m.live.enabled) return 'Enable at least one learning format (self-paced or live).';
    if (this.m.live.enabled) {
      for (const [i, ch] of this.cohorts.entries()) {
        if (!ch.label.trim() || !ch.startDate) return `Live class ${i + 1}: a name and start date are required.`;
        if (ch.endDate && ch.endDate < ch.startDate) return `Live class ${i + 1}: end date is before the start date.`;
      }
    }
    for (const [i, mod] of this.curriculum.entries()) if (!mod.title.trim()) return `Module ${i + 1} needs a title.`;
    return null;
  }

  private payload(): Partial<Course> {
    const num = (v: unknown) => Math.max(0, Number(v) || 0);
    const sale = (v: number | null) => (v === null || (v as unknown) === '' || isNaN(Number(v)) ? null : num(v));
    return {
      title: this.m.title.trim(),
      ...(this.m.slug.trim() ? { slug: this.m.slug.trim().toLowerCase() } : {}),
      subtitle: this.m.subtitle.trim(),
      description: this.m.description.trim(),
      category: this.m.category.trim() || 'General',
      level: this.m.level as Course['level'],
      language: this.m.language.trim() || 'English',
      thumbnailUrl: this.m.thumbnailUrl.trim(),
      tags: this.m.tags.split(',').map(t => t.trim()).filter(Boolean),
      outcomes: LINES(this.m.outcomes),
      requirements: LINES(this.m.requirements),
      audience: LINES(this.m.audience),
      tools: LINES(this.m.tools),
      instructor: { ...this.m.instructor },
      certificate: this.m.certificate,
      isFeatured: this.m.isFeatured,
      isPublished: this.m.isPublished,
      sortOrder: Number(this.m.sortOrder) || 0,
      curriculum: this.curriculum
        .filter(mod => mod.title.trim())
        .map(mod => ({
          ...(mod._id ? { _id: mod._id } : {}),
          title: mod.title.trim(), summary: mod.summary.trim(),
          lessons: mod.lessons.filter(l => l.title.trim()).map(l => ({
            ...(l._id ? { _id: l._id } : {}),
            title: l.title.trim(), duration: (l.duration ?? '').trim(), isPreview: !!l.isPreview,
            videoUrl: (l.videoUrl ?? '').trim(), content: l.content ?? '', resourceId: l.resourceId || null,
          })),
        })),
      faqs: this.faqs.filter(f => f.question.trim() && f.answer.trim()),
      selfPaced: {
        enabled: this.m.selfPaced.enabled, price: num(this.m.selfPaced.price), salePrice: sale(this.m.selfPaced.salePrice),
        durationHours: num(this.m.selfPaced.durationHours), lessonCount: num(this.m.selfPaced.lessonCount),
        accessDays: num(this.m.selfPaced.accessDays), includes: LINES(this.m.selfPaced.includes),
      },
      live: {
        enabled: this.m.live.enabled, price: num(this.m.live.price), salePrice: sale(this.m.live.salePrice),
        durationWeeks: num(this.m.live.durationWeeks), sessionsPerWeek: num(this.m.live.sessionsPerWeek),
        sessionLength: this.m.live.sessionLength.trim(), includes: LINES(this.m.live.includes),
        cohorts: this.cohorts.map(ch => ({
          ...(ch._id ? { _id: ch._id } : {}),
          label: ch.label.trim(), startDate: ch.startDate, endDate: ch.endDate || null,
          schedule: ch.schedule.trim(), timezone: ch.timezone.trim() || 'PT',
          seatsTotal: num(ch.seatsTotal), seatsTaken: num(ch.seatsTaken), status: ch.status ?? 'OPEN',
          meetingUrl: (ch.meetingUrl ?? '').trim(),
        })) as unknown as CourseCohort[],
      },
    };
  }

  save(): void {
    const err = this.validate();
    if (err) { this.error.set(err); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    this.saving.set(true);
    this.error.set('');
    this.saved.set(false);
    const req = this.id ? this.svc.adminUpdate(this.id, this.payload()) : this.svc.adminCreate(this.payload());
    req.subscribe({
      next: r => {
        this.saving.set(false);
        if (r.data) this.fill(r.data);   // refreshes the saved snapshot before any navigation
        if (!this.id) { this.id = r.data!._id; this.router.navigate(['/admin/courses/edit', r.data!._id], { replaceUrl: true }); }
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 3000);
      },
      error: e => { this.saving.set(false); this.error.set(e?.error?.message || 'Could not save the course.'); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    });
  }

  go(s: 'basics' | 'content' | 'curriculum' | 'formats' | 'instructor' | 'publish'): void {
    this.section.set(s);
    document.getElementById('cf-' + s)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
