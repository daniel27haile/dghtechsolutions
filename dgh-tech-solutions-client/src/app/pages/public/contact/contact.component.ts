import { Component, DestroyRef, ElementRef, Injector, OnInit, ViewChild, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, map, startWith } from 'rxjs';
import { ContactFieldError, ContactFormData, ContactService } from '../../../core/services/contact.service';
import { SiteContentService } from '../../../core/services/site-content.service';
import { SettingsService } from '../../../core/services/settings.service';
import { CourseService } from '../../../core/services/course.service';
import { ServiceService } from '../../../core/services/service.service';
import { UserAuthService } from '../../../core/services/user-auth.service';
import { Course, SiteContentSection, SiteSettings } from '../../../core/models';
import { SERVICE_LINES } from '../../../core/data/service-lines';
import {
  BUDGETS, COURSE_FORMATS, INQUIRY_LABELS, INQUIRY_OPTIONS, InquiryType, MESSAGE_MAX, MESSAGE_MIN,
  SUPPORT_TOPICS, TEAM_SIZES, TIMELINES,
} from '../../../core/data/contact-options';

const PHONE_PATTERN = /^[\d\s()+.-]{7,20}$/;
const NOT_SURE = 'Not sure yet';

/** Older links passed free-text "type" labels; map them onto inquiry types. */
const LEGACY_TYPES: Record<string, InquiryType> = {
  'business website': 'project', 'web application': 'project', 'ai assistant integration': 'project',
  'api development': 'project', 'mobile application': 'project', 'cloud solution': 'project',
  'system integration': 'project', 'team training': 'training', 'courses & live classes': 'course',
  'learning resources question': 'course', other: 'general',
};

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.scss'],
})
export class ContactComponent implements OnInit {
  @ViewChild('successHeading') successHeading?: ElementRef<HTMLElement>;
  @ViewChild('formEl') formEl?: ElementRef<HTMLFormElement>;

  private fb = inject(FormBuilder);
  private injector = inject(Injector);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private contactSvc = inject(ContactService);
  private contentSvc = inject(SiteContentService);
  private settingsSvc = inject(SettingsService);
  private courseSvc = inject(CourseService);
  private serviceSvc = inject(ServiceService);
  userAuth = inject(UserAuthService);

  readonly inquiryOptions = INQUIRY_OPTIONS;
  readonly supportTopics = SUPPORT_TOPICS;
  readonly budgets = BUDGETS;
  readonly timelines = TIMELINES;
  readonly teamSizes = TEAM_SIZES;
  readonly courseFormats = COURSE_FORMATS;
  readonly messageMax = MESSAGE_MAX;
  readonly messageMin = MESSAGE_MIN;
  readonly notSure = NOT_SURE;

  content = signal<SiteContentSection | null>(null);
  settings = signal<SiteSettings | null>(null);
  courses = signal<Course[]>([]);
  coursesLoading = signal(true);
  packages = signal<string[]>([]);

  submitting = signal(false);
  submitted = signal(false);          // a submit was attempted — show all errors
  errorMsg = signal('');
  serverErrors = signal<Record<string, string>>({});
  success = signal<{ id: string; firstName: string; type: InquiryType; topic: string } | null>(null);
  intent = signal<'waitlist' | 'enrollment' | 'recommendation' | ''>('');
  openFaq = signal<number | null>(null);

  form = this.fb.nonNullable.group({
    inquiryType: this.fb.nonNullable.control<InquiryType>('general', Validators.required),
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    phone: ['', [Validators.pattern(PHONE_PATTERN)]],
    company: ['', [Validators.maxLength(100)]],
    message: ['', [Validators.required, Validators.minLength(MESSAGE_MIN), Validators.maxLength(MESSAGE_MAX)]],
    details: this.fb.nonNullable.group({
      service: [''],
      courseId: [''],
      courseFormat: [''],
      budget: [''],
      timeline: [''],
      teamSize: [''],
      supportTopic: [''],
    }),
    website: [''], // honeypot
  });

  readonly type = toSignal(this.form.controls.inquiryType.valueChanges.pipe(startWith(this.form.controls.inquiryType.value)), { requireSync: true });
  readonly messageLength = toSignal(this.form.controls.message.valueChanges.pipe(map(v => v.length), startWith(0)), { requireSync: true });
  readonly activeOption = computed(() => INQUIRY_OPTIONS.find(o => o.value === this.type())!);

  /** Service choices: shared service lines + admin-managed packages, without duplicates. */
  readonly serviceOptions = computed(() => {
    const lines = SERVICE_LINES.filter(l => l.contactType === 'project').map(l => l.title);
    const extra = this.packages().filter(p => !lines.includes(p));
    return [...lines, ...extra, NOT_SURE];
  });

  readonly contactEmail = computed(() => this.meta('email') || this.settings()?.email || 'info@dghtechsolutions.com');
  readonly contactPhone = computed(() => this.meta('phone') || this.settings()?.phone || '');
  /** tel: link target, only for a number that can actually be dialed (digits, spaces, + ( ) - .), else null. */
  readonly phoneHref = computed(() => {
    const p = this.contactPhone().trim();
    return /^\+?[\d\s().-]{7,}$/.test(p) ? 'tel:' + p.replace(/[^\d+]/g, '') : null;
  });
  readonly contactLocation = computed(() => this.meta('location') || this.settings()?.location || 'Seattle, WA and remote');
  readonly responseTime = computed(() => this.meta('responseTime') || 'Within one business day');
  readonly availability = computed(() => this.meta('availability') || 'Monday–Friday');

  readonly faqItems = [
    { q: 'How quickly do you respond?', a: 'We reply to every message within one business day, usually sooner on weekdays.' },
    { q: 'I have a question about a course before enrolling.', a: 'Choose “Courses & enrollment” above and select the course. We can help you compare the self-paced and live options or recommend a starting point.' },
    { q: 'I paid but cannot access my course or resource.', a: 'Choose “Technical support” and the “Course access” or “Payment & billing” topic. Use the email address on your account so we can find your purchase quickly.' },
    { q: 'Can you build a website or application for my business?', a: 'Yes. Choose “Project or service request”, pick the closest service and describe your goals. We will follow up to schedule a free discovery call.' },
    { q: 'Do you offer private training for teams?', a: 'Yes. Choose “Team training”, tell us your team size and the skills you want to build, and we will propose a schedule and curriculum.' },
    { q: 'Do you work with clients remotely?', a: 'Yes. We work with clients across the US and internationally, and all planning and delivery can be handled remotely.' },
    { q: 'How do I stop announcement emails?', a: 'Use the Unsubscribe link at the bottom of any announcement, or turn “Email announcements” off in Profile and settings. We only send them to learners who asked for them.' },
  ];

  ngOnInit(): void {
    this.contentSvc.getByKey('contact.main').subscribe({ next: r => this.content.set(r.data ?? null), error: () => {} });
    this.settingsSvc.get().subscribe({ error: () => {} });
    this.settingsSvc.latest$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(s => this.settings.set(s));
    this.serviceSvc.getActive().subscribe({ next: r => this.packages.set((r.data ?? []).map(s => s.title)), error: () => {} });

    this.form.controls.inquiryType.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(t => this.applyTypeRules(t));

    this.prefillFromAccount();
    this.prefillFromLink();
    this.applyTypeRules(this.form.controls.inquiryType.value);

    this.courseSvc.list().subscribe({
      next: r => {
        this.courses.set(r.data ?? []);
        this.coursesLoading.set(false);
        const slug = this.route.snapshot.queryParamMap.get('course');
        const match = slug ? this.courses().find(c => c.slug === slug) : null;
        if (match) this.form.controls.details.controls.courseId.setValue(match._id);
      },
      error: () => this.coursesLoading.set(false),
    });

    // Clear a server-side error for a field as soon as the user edits it.
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (Object.keys(this.serverErrors()).length) this.serverErrors.set({});
    });
  }

  // ── Type-dependent validation ─────────────────────────────────────────────
  private applyTypeRules(type: InquiryType): void {
    const d = this.form.controls.details.controls;
    const set = (c: AbstractControl, validators: ValidatorFn[]) => { c.setValidators(validators); c.updateValueAndValidity({ emitEvent: false }); };
    set(d.service, type === 'project' ? [Validators.required] : []);
    set(d.teamSize, type === 'training' ? [Validators.required] : []);
    set(d.supportTopic, type === 'support' ? [Validators.required] : []);
    set(this.form.controls.company, type === 'training' ? [Validators.required, Validators.maxLength(100)] : [Validators.maxLength(100)]);
  }

  private prefillFromAccount(): void {
    const u = this.userAuth.currentUser();
    if (!u) return;
    this.form.patchValue({ name: u.name ?? '', email: u.email ?? '' });
  }

  private prefillFromLink(): void {
    const qp = this.route.snapshot.queryParamMap;
    const rawType = (qp.get('type') ?? '').trim();
    const subject = (qp.get('subject') ?? '').slice(0, 140).trim();
    const service = (qp.get('service') ?? '').trim();
    const intent = qp.get('intent');

    let type: InquiryType | null =
      (INQUIRY_OPTIONS.some(o => o.value === rawType) ? rawType as InquiryType : null) ?? LEGACY_TYPES[rawType.toLowerCase()] ?? null;
    if (!type && subject) {
      const s = subject.toLowerCase();
      type = s.includes('training') ? 'training' : /course|class|enroll|waitlist/.test(s) ? 'course' : s.includes('project') ? 'project' : 'general';
    }
    if (type) this.form.controls.inquiryType.setValue(type);

    if (service) {
      const line = SERVICE_LINES.find(l => l.id === service);
      this.form.controls.details.controls.service.setValue(service === 'not-sure' ? NOT_SURE : line?.title ?? service.slice(0, 200));
    }
    if (intent === 'waitlist' || intent === 'enrollment' || intent === 'recommendation') {
      this.intent.set(intent);
      if (intent === 'waitlist') {
        this.form.controls.details.controls.courseFormat.setValue('Live online');
        this.form.controls.message.setValue('Please add me to the waitlist and let me know when the next live class is scheduled.');
      }
    }
    if (subject && !this.form.controls.message.value) this.form.controls.message.setValue(`${subject}\n\n`);
  }

  // ── Template helpers ──────────────────────────────────────────────────────
  private meta(key: string): string {
    return String(((this.content()?.metadata ?? {}) as Record<string, unknown>)[key] ?? '');
  }

  control(path: string): AbstractControl | null { return this.form.get(path); }

  /** Error text for a field, or '' when it is valid (or not yet shown). */
  error(path: string, label: string): string {
    const server = this.serverErrors()[path];
    if (server) return server;
    const c = this.form.get(path);
    if (!c || c.valid || !(c.touched || this.submitted())) return '';
    const e = c.errors ?? {};
    if (e['required']) return path === 'inquiryType' ? 'Please choose a topic.' : `${label} is required.`;
    if (e['email']) return 'Please enter a valid email address, like name@example.com.';
    if (e['pattern']) return 'Please enter a valid phone number (digits, spaces, + ( ) - allowed).';
    if (e['minlength']) return `${label} must be at least ${e['minlength'].requiredLength} characters.`;
    if (e['maxlength']) return `${label} must be ${e['maxlength'].requiredLength} characters or fewer.`;
    return `Please check ${label.toLowerCase()}.`;
  }

  selectType(t: InquiryType): void {
    this.form.controls.inquiryType.setValue(t);
    this.errorMsg.set('');
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  submit(): void {
    if (this.submitting()) return; // guard against double submission
    this.submitted.set(true);
    this.errorMsg.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }

    const v = this.form.getRawValue();
    const type = v.inquiryType;
    const d = v.details;
    const details: ContactFormData['details'] = {};
    if (type === 'course')   { if (d.courseId) details.courseId = d.courseId; if (d.courseFormat) details.courseFormat = d.courseFormat; }
    if (type === 'project')  { details.service = d.service; if (d.budget) details.budget = d.budget; if (d.timeline) details.timeline = d.timeline; }
    if (type === 'training') { details.teamSize = d.teamSize; if (d.courseId) details.courseId = d.courseId; }
    if (type === 'support')  { details.supportTopic = d.supportTopic; }

    const showsPhone = type === 'project' || type === 'training' || type === 'course';
    const showsCompany = type === 'project' || type === 'training';
    const payload: ContactFormData = {
      inquiryType: type,
      name: v.name.trim(),
      email: v.email.trim(),
      phone: showsPhone ? v.phone.trim() : '',
      company: showsCompany ? v.company.trim() : '',
      message: v.message.trim(),
      details,
      website: v.website,
    };

    this.submitting.set(true);
    this.contactSvc.submit(payload).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: res => {
        const topic =
          type === 'course' ? this.courses().find(c => c._id === d.courseId)?.title ?? '' :
          type === 'project' ? d.service : type === 'support' ? d.supportTopic : type === 'training' ? `Team of ${d.teamSize}` : '';
        this.success.set({ id: res.id ? String(res.id).slice(-6).toUpperCase() : '', firstName: payload.name.split(' ')[0], type, topic });
        // Move focus to the confirmation once it is in the DOM so screen readers announce it.
        afterNextRender(() => this.successHeading?.nativeElement.focus(), { injector: this.injector });
      },
      error: (err: HttpErrorResponse) => {
        // Entered data is kept so the user can fix and resend.
        if (err.status === 400 && Array.isArray(err.error?.errors)) {
          const map: Record<string, string> = {};
          for (const e of err.error.errors as ContactFieldError[]) if (e.path && !map[e.path]) map[e.path] = e.msg;
          this.serverErrors.set(map);
          this.errorMsg.set(err.error?.message || 'Please correct the highlighted fields.');
          this.focusFirstInvalid();
        } else if (err.status === 429) {
          this.errorMsg.set('You have sent several messages recently. Please wait a little while and try again, or email us directly.');
        } else if (err.status === 0) {
          this.errorMsg.set('We could not reach the server. Check your connection and try again — your message has not been lost.');
        } else {
          this.errorMsg.set(`Something went wrong on our side. Please try again, or email us at ${this.contactEmail()}.`);
        }
      },
    });
  }

  private focusFirstInvalid(): void {
    setTimeout(() => {
      const el = this.formEl?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]');
      el?.focus();
    }, 0);
  }

  startOver(): void {
    const keep = { name: this.form.controls.name.value, email: this.form.controls.email.value };
    this.form.reset({ inquiryType: 'general', ...keep });
    this.submitted.set(false);
    this.serverErrors.set({});
    this.success.set(null);
    this.intent.set('');
    setTimeout(() => this.formEl?.nativeElement.querySelector<HTMLElement>('input[name="inquiryType"]:checked')?.focus(), 0);
  }

  inquiryLabel(t: InquiryType): string { return INQUIRY_LABELS[t]; }
  toggleFaq(i: number): void { this.openFaq.set(this.openFaq() === i ? null : i); }
}
