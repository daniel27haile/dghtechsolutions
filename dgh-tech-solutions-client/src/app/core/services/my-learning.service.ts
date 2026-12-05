import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Enrollment } from '../models';
import { CourseService } from './course.service';
import { UserAuthService } from './user-auth.service';

/**
 * Signed-in learner's active course enrollments, loaded once and shared by every
 * course view (cards, detail, hub, workspace) so enrollment status is consistent.
 */
@Injectable({ providedIn: 'root' })
export class MyLearningService {
  private courses = inject(CourseService);
  private auth = inject(UserAuthService);

  readonly enrollments = signal<Enrollment[]>([]);
  readonly loaded = signal(false);
  /** Set when the last load failed, so views don't mistake an error for "no enrollments". */
  readonly error = signal(false);

  /** courseId → enrollments for that course (a learner may hold both formats). */
  readonly byCourse = computed(() => {
    const m = new Map<string, Enrollment[]>();
    for (const e of this.enrollments()) {
      const id = String(e.courseId ?? '');
      if (!id) continue;
      m.set(id, [...(m.get(id) ?? []), e]);
    }
    return m;
  });

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) untracked(() => this.refresh());
      else untracked(() => { this.enrollments.set([]); this.error.set(false); this.loaded.set(false); });
    });
  }

  refresh(): void {
    this.courses.myEnrollments().subscribe({
      next: r => { this.enrollments.set(r.data ?? []); this.error.set(false); this.loaded.set(true); },
      error: () => { this.error.set(true); this.loaded.set(true); },
    });
  }

  forCourse(courseId: string | undefined | null): Enrollment[] {
    return courseId ? this.byCourse().get(String(courseId)) ?? [] : [];
  }
}
