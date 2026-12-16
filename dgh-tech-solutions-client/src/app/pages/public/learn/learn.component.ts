import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl, Title } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { LearnData, LearnLesson } from '../../../core/models';
import { CourseService } from '../../../core/services/course.service';
import { MyLearningService } from '../../../core/services/my-learning.service';
import { toVideo } from '../../../core/utils/video';

import { CourseExercisesComponent } from '../../../shared/components/course-exercises/course-exercises.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { renderInstructions } from '../hands-on/runtime/instructions';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';
@Component({
  selector: 'app-learn',
  standalone: true,
  imports: [RouterLink, DatePipe, CourseExercisesComponent, IconComponent, PluralPipe],
  templateUrl: './learn.component.html',
  styleUrls: ['./learn.component.scss'],
})
export class LearnComponent implements OnInit, OnDestroy {
  private svc = inject(CourseService);
  private learning = inject(MyLearningService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private san = inject(DomSanitizer);
  private title = inject(Title);

  data = signal<LearnData | null>(null);
  loading = signal(true);
  error = signal<'not-enrolled' | 'not-found' | 'error' | null>(null);
  currentId = signal<string | null>(null);
  completed = signal<Set<string>>(new Set());
  saving = signal(false);
  navOpen = signal(false);
  private slug = '';
  get courseSlug(): string { return this.slug; }
  private dirty = false;

  lessons = computed(() => this.data()?.course.curriculum.flatMap(m => m.lessons) ?? []);
  current = computed<LearnLesson | null>(() => this.lessons().find(l => l._id === this.currentId()) ?? null);
  index = computed(() => this.lessons().findIndex(l => l._id === this.currentId()));
  prev = computed(() => this.lessons()[this.index() - 1] ?? null);
  next = computed(() => this.lessons()[this.index() + 1] ?? null);
  doneCount = computed(() => this.lessons().filter(l => this.completed().has(l._id)).length);
  percent = computed(() => { const t = this.lessons().length; return t ? Math.round((this.doneCount() / t) * 100) : 0; });
  moduleNumber = computed(() => (this.data()?.course.curriculum.indexOf(this.moduleOf()!) ?? -1) + 1);
  isLive = computed(() => !!this.data()?.formats.includes('LIVE'));
  video = computed(() => toVideo(this.current()?.videoUrl ?? '', this.san));
  /** Lesson notes: plain text keeps its line breaks; "## " headings, "- " lists, `code` and ``` blocks are formatted. */
  notesHtml = computed(() => renderInstructions(this.current()?.content, { lineBreaks: true, headings: true }));
  moduleOf = computed(() => this.data()?.course.curriculum.find(m => m.lessons.some(l => l._id === this.currentId())) ?? null);

  classState = computed(() => {
    const c = this.data()?.cohort;
    if (!c) return null;
    const start = new Date(c.startDate).getTime();
    const end = c.endDate ? new Date(c.endDate).getTime() + 86_400_000 : null;
    const now = Date.now();
    if (end && now > end) return 'ended';
    if (now >= start) return 'running';
    return 'upcoming';
  });

  ngOnInit(): void {
    this.slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.svc.learn(this.slug).subscribe({
      next: r => {
        const d = r.data!;
        this.data.set(d);
        this.completed.set(new Set(d.progress.completedLessonIds));
        this.title.setTitle(`${d.course.title} | Learning | DGH Tech Solutions`);
        const wanted = this.route.snapshot.queryParamMap.get('lesson');
        const list = d.course.curriculum.flatMap(m => m.lessons);
        const pick =
          list.find(l => l._id === wanted) ??
          list.find(l => l._id === d.progress.lastLessonId) ??
          list.find(l => !d.progress.completedLessonIds.includes(l._id)) ??
          list[0] ?? null;
        // Live learners land on the class overview first unless a lesson was requested.
        this.currentId.set(this.isLive() && !wanted && !d.progress.lastLessonId ? null : pick?._id ?? null);
        this.loading.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.error.set(e.status === 403 ? 'not-enrolled' : e.status === 404 ? 'not-found' : 'error');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void { if (this.dirty) this.learning.refresh(); }

  open(lesson: LearnLesson | null): void {
    this.navOpen.set(false);
    this.currentId.set(lesson?._id ?? null);
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: { lesson: lesson?._id ?? null } });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (lesson) this.persist(lesson._id); // remember resume point
  }

  toggleComplete(): void {
    const l = this.current();
    if (!l) return;
    const done = !this.completed().has(l._id);
    this.persist(l._id, done, () => { if (done && this.next()) this.open(this.next()); });
  }

  private persist(lessonId: string, completed?: boolean, after?: () => void): void {
    if (completed !== undefined) this.saving.set(true);
    this.svc.saveProgress(this.slug, lessonId, completed).subscribe({
      next: r => {
        this.completed.set(new Set(r.data!.completedLessonIds));
        this.dirty = true;
        this.saving.set(false);
        after?.();
      },
      error: () => this.saving.set(false),
    });
  }

  resourceLabel(type: string): string {
    return ({ PDF: 'PDF guide', MULTIPLE_CHOICE: 'Practice quiz', SHORT_ANSWER: 'Flashcards', BUNDLE: 'Resource bundle' } as Record<string, string>)[type] ?? 'Resource';
  }
}
