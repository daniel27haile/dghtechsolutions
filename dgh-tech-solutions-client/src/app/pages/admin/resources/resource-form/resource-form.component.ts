import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ResourceService } from '../../../../core/services/resource.service';
import { UploadService }   from '../../../../core/services/upload.service';
import { Resource, McqQuestion, ShortAnswerCard, ResourcePricing, ResourceLabels, AffiliatePromotion, CommissionPayer } from '../../../../core/models';
import { AuthService } from '../../../../core/services/auth.service';
import { AffiliateService, PAYER_LABEL } from '../../../../core/services/affiliate.service';

import { IconComponent } from '../../../../shared/components/icon/icon.component';
/** One entry per non-empty line. */
const lines = (v: unknown): string[] => String(v ?? '').split('\n').map(s => s.trim()).filter(Boolean);

/** A PDF is an uploaded file ("pdfs/…") or an http(s) link; anything else is rejected before saving. */
function fileLink(c: AbstractControl): { fileLink: true } | null {
  const v = String(c.value ?? '').trim();
  return !v || /^pdfs\/[A-Za-z0-9._-]+$/.test(v) || /^https?:\/\/\S+$/i.test(v) ? null : { fileLink: true };
}

@Component({
  selector: 'app-resource-form',
  standalone: true,
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './resource-form.component.html',
  styleUrls: ['./resource-form.component.scss'],
})
export class ResourceFormComponent implements OnInit {
  form!: FormGroup;
  addQForm!: FormGroup;
  editQForm!: FormGroup;
  addCardForm!: FormGroup;
  editCardForm!: FormGroup;

  resourceId  = signal<string | null>(null);
  loading     = signal(false);
  saving      = signal(false);
  errorMsg    = signal('');
  successMsg  = signal('');

  // ── Content (questions / cards) ────────────────────────────────────────────
  questions       = signal<McqQuestion[]>([]);
  cards           = signal<ShortAnswerCard[]>([]);
  loadingContent  = signal(false);
  showAddQ        = signal(false);
  showAddCard     = signal(false);
  editingQId      = signal<string | null>(null);
  editingCardId   = signal<string | null>(null);
  savingContent   = signal(false);
  contentError    = signal('');

  // ── Upload state ───────────────────────────────────────────────────────────
  uploadingThumb  = signal(false);
  uploadingPdf    = signal(false);
  uploadThumbError = signal('');
  uploadPdfError  = signal('');
  /** null until the server answers; false means S3 isn't configured yet (links still work). */
  uploadsEnabled  = signal<boolean | null>(null);
  previewingPdf   = signal(false);

  /** "What's inside" sections: a title and one topic per line. */
  curriculum = signal<{ sectionTitle: string; lessonsText: string }[]>([]);

  readonly categories = [
    'Interview Questions',
    'Certification Questions',
    'Useful Resources',
    'Multiple Choice Practice',
    'Short Answer / Flashcards',
  ] as const;

  readonly types = [
    { value: 'PDF',             label: 'PDF Guide' },
    { value: 'MULTIPLE_CHOICE', label: 'Multiple Choice (Quiz)' },
    { value: 'SHORT_ANSWER',    label: 'Short Answer / Flashcards' },
    { value: 'BUNDLE',          label: 'Bundle (collection of resources)' },
  ] as const;

  readonly levels = [
    'Beginner → Intermediate',
    'Intermediate → Advanced',
    'All Levels',
  ] as const;

  /** Mirrors the Type select. A computed() over a plain form value would never update, so it is kept as a signal. */
  private typeValue = signal('');
  currentType  = computed(() => this.typeValue());
  /** Unit for the free preview of the chosen type. */
  previewUnit  = computed(() => ({ PDF: 'pages', MULTIPLE_CHOICE: 'questions', SHORT_ANSWER: 'cards' } as Record<string, string>)[this.typeValue()] ?? '');
  get isPhased(): boolean {
    const lv = this.form?.get('level')?.value as string ?? '';
    return lv === 'Beginner → Intermediate' || lv === 'Intermediate → Advanced';
  }
  isEditing   = computed(() => !!this.resourceId());
  showContent = computed(() =>
    this.isEditing() && (this.currentType() === 'MULTIPLE_CHOICE' || this.currentType() === 'SHORT_ANSWER')
  );
  showBundlePicker = computed(() => this.currentType() === 'BUNDLE');

  // ── Bundle resource selection ───────────────────────────────────────────────
  allResources    = signal<Resource[]>([]);
  bundleIncluded  = signal<Set<string>>(new Set());
  loadingResources = signal(false);

  // ── Affiliate promotion (publisher-owned items only; DGH items are open to every affiliate) ──
  private auth    = inject(AuthService);
  private affSvc  = inject(AffiliateService);
  private ownerId = signal<string | null>(null);
  isPublisher     = computed(() => this.auth.currentAdmin()?.role === 'publisher');
  /** A publisher's own item, or one an admin opened that belongs to a publisher. */
  publisherOwned  = computed(() => this.isPublisher() || !!this.ownerId());
  promoMode       = signal<AffiliatePromotion['mode']>('none');
  promoIds        = signal<Set<string>>(new Set());
  affiliateDir    = signal<{ _id: string; fullName: string }[]>([]);
  commissionPayer = signal<CommissionPayer | null>(null);
  readonly payerLabel = PAYER_LABEL;

  setPromoMode(mode: AffiliatePromotion['mode']): void {
    this.promoMode.set(mode);
    this.form.markAsDirty();
  }
  togglePromoAffiliate(id: string): void {
    const next = new Set(this.promoIds());
    next.has(id) ? next.delete(id) : next.add(id);
    this.promoIds.set(next);
    this.form.markAsDirty();
  }

  constructor(
    private route:       ActivatedRoute,
    private router:      Router,
    private fb:          FormBuilder,
    private resourceSvc: ResourceService,
    private uploadSvc:   UploadService,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.resourceId.set(id);
    this.buildForms();
    this.affSvc.directory().subscribe({
      next: (r) => { this.affiliateDir.set(r.data?.affiliates ?? []); this.commissionPayer.set(r.data?.commissionPayer ?? null); },
      error: () => this.affiliateDir.set([]),
    });
    this.uploadSvc.status().subscribe({
      next: (r) => this.uploadsEnabled.set(!!r.data?.enabled),
      error: () => this.uploadsEnabled.set(false),
    });

    if (id) {
      const state = (history.state as { resource?: Resource }).resource;
      if (state?._id === id) {
        this.patchForm(state);
        this.loadContent(id);
        if (state.type === 'BUNDLE') this.loadAllResources();
      } else {
        this.loading.set(true);
        this.resourceSvc.getAdminById(id).subscribe({
          next:  (r) => {
            if (r.data) {
              this.patchForm(r.data);
              this.loadContent(id);
              if (r.data.type === 'BUNDLE') this.loadAllResources();
            }
            this.loading.set(false);
          },
          error: ()  => this.loading.set(false),
        });
      }
    }

    // Watch for type changes to lazy-load resource list for bundle picker
    this.typeValue.set(this.form.get('type')?.value ?? '');
    this.form.get('type')?.valueChanges.subscribe((type) => {
      this.typeValue.set(type ?? '');
      if (type === 'BUNDLE' && this.allResources().length === 0) {
        this.loadAllResources();
      }
    });

    // Auto-calculate discount when old/sale price changes
    this.form.get('pricingOldPrice')?.valueChanges.subscribe(() => this.autoCalcDiscount());
    this.form.get('pricingSalePrice')?.valueChanges.subscribe(() => this.autoCalcDiscount());
    this.form.get('pricingAutoCalc')?.valueChanges.subscribe(() => this.autoCalcDiscount());
  }

  private autoCalcDiscount(): void {
    if (!this.form.get('pricingAutoCalc')?.value) return;
    const old  = Number(this.form.get('pricingOldPrice')?.value  ?? 0);
    const sale = Number(this.form.get('pricingSalePrice')?.value ?? 0);
    if (old > 0 && old > sale) {
      const pct = Math.round(((old - sale) / old) * 100);
      this.form.get('pricingDiscPct')?.setValue(Math.min(100, pct), { emitEvent: false });
    } else {
      this.form.get('pricingDiscPct')?.setValue(0, { emitEvent: false });
    }
  }

  /** Live preview string shown below the pricing card. */
  get pricingPreview(): string {
    const isFree = this.form.get('pricingIsFree')?.value;
    if (isFree) return 'Free';
    const sym  = '$';   // checkout charges in USD
    const sale = Number(this.form.get('pricingSalePrice')?.value ?? 0);
    const old  = Number(this.form.get('pricingOldPrice')?.value  ?? 0);
    const pct  = Number(this.form.get('pricingDiscPct')?.value   ?? 0);
    let preview = `${sym}${sale.toFixed(2)}`;
    if (old > sale) preview = `${sym}${old.toFixed(2)} → ${preview}`;
    if (pct > 0)    preview += `  (${pct}% OFF)`;
    return preview;
  }

  private buildForms(): void {
    this.form = this.fb.group({
      title:            ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
      description:      ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]],
      category:         ['', Validators.required],
      type:             ['', Validators.required],
      thumbnailUrl:     [''],
      pdfUrl:           ['', [fileLink]],
      previewPageLimit: [2, [Validators.min(0), Validators.max(50)]],
      // ── Page details (shown on the study material page) ─────────────────
      fullDescription:  ['', [Validators.maxLength(5000)]],
      duration:         ['', [Validators.maxLength(40)]],
      whatYouWillLearn: [''],
      targetAudience:   [''],
      requirements:     [''],
      isPublished:      [false],
      isFeatured:       [false],
      tags:             [''],
      displayOrder:     [0, [Validators.min(0), Validators.max(999)]],
      level:            ['All Levels'],
      // ── Pricing ──────────────────────────────────────────────────────────
      pricingIsFree:    [false],
      pricingCurrency:  ['USD'],
      pricingOldPrice:  [0, [Validators.min(0)]],
      pricingSalePrice: [0, [Validators.min(0)]],
      pricingDiscPct:   [0, [Validators.min(0), Validators.max(100)]],
      pricingAutoCalc:  [true],
      // ── Labels ───────────────────────────────────────────────────────────
      labelBestSeller:  [false],
      labelHotSelling:  [false],
      labelIsNew:       [false],
      labelRecommended: [false],
    });

    this.addQForm = this.fb.group({
      question:      ['', Validators.required],
      choiceA:       ['', Validators.required],
      choiceB:       ['', Validators.required],
      choiceC:       ['', Validators.required],
      choiceD:       ['', Validators.required],
      correctAnswer: ['A', Validators.required],
      explanation:   [''],
      order:         [0],
      phase:         [1],
    });

    this.editQForm = this.fb.group({
      question:      ['', Validators.required],
      choiceA:       ['', Validators.required],
      choiceB:       ['', Validators.required],
      choiceC:       ['', Validators.required],
      choiceD:       ['', Validators.required],
      correctAnswer: ['A', Validators.required],
      explanation:   [''],
      order:         [0],
      phase:         [1],
    });

    this.addCardForm = this.fb.group({
      question:    ['', Validators.required],
      answer:      ['', Validators.required],
      explanation: [''],
      order:       [0],
      phase:       [1],
    });

    this.editCardForm = this.fb.group({
      question:    ['', Validators.required],
      answer:      ['', Validators.required],
      explanation: [''],
      order:       [0],
      phase:       [1],
    });
  }

  private patchForm(r: Resource): void {
    this.ownerId.set(r.ownerId ?? null);
    this.promoMode.set(r.affiliatePromotion?.mode ?? 'none');
    this.promoIds.set(new Set((r.affiliatePromotion?.affiliateIds ?? []).map(String)));
    const p = r.pricing;
    const l = r.labels;
    this.form.patchValue({
      title:            r.title,
      description:      r.description,
      category:         r.category,
      type:             r.type,
      thumbnailUrl:     r.thumbnailUrl     ?? '',
      pdfUrl:           r.pdfUrl           ?? '',
      previewPageLimit: r.previewPageLimit ?? 2,
      isPublished:      r.isPublished,
      isFeatured:       r.isFeatured,
      tags:             r.tags?.join(', ') ?? '',
      displayOrder:     r.displayOrder     ?? 0,
      level:            r.level            ?? 'All Levels',
      fullDescription:  r.fullDescription  ?? '',
      duration:         r.duration         ?? '',
      whatYouWillLearn: (r.whatYouWillLearn ?? []).join('\n'),
      targetAudience:   (r.targetAudience   ?? []).join('\n'),
      requirements:     (r.requirements     ?? []).join('\n'),
      // Pricing — fall back to legacy isPaid/price when pricing subdoc absent
      pricingIsFree:    p?.isFree    ?? !r.isPaid,
      pricingCurrency:  p?.currency  ?? 'USD',
      pricingOldPrice:  p?.oldPrice  ?? 0,
      pricingSalePrice: p?.salePrice ?? r.price ?? 0,
      pricingDiscPct:   p?.discountPercent ?? 0,
      pricingAutoCalc:  p?.autoCalculateDiscount ?? true,
      // Labels
      labelBestSeller:  l?.bestSeller  ?? false,
      labelHotSelling:  l?.hotSelling  ?? false,
      labelIsNew:       l?.isNew       ?? false,
      labelRecommended: l?.recommended ?? false,
    });
    if (r.includedResourceIds?.length) {
      this.bundleIncluded.set(new Set(r.includedResourceIds));
    }
    this.curriculum.set((r.curriculum ?? []).map(c => ({ sectionTitle: c.sectionTitle ?? '', lessonsText: (c.lessons ?? []).join('\n') })));
  }

  // ── "What's inside" editor ─────────────────────────────────────────────────
  addSection(): void { this.curriculum.update(list => [...list, { sectionTitle: '', lessonsText: '' }]); }
  removeSection(i: number): void { this.curriculum.update(list => list.filter((_, j) => j !== i)); }
  moveSection(i: number, dir: -1 | 1): void {
    this.curriculum.update(list => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next;
    });
  }
  updateSection(i: number, field: 'sectionTitle' | 'lessonsText', value: string): void {
    this.form.markAsDirty();
    this.curriculum.update(list => list.map((c, j) => j === i ? { ...c, [field]: value } : c));
  }

  loadAllResources(): void {
    if (this.loadingResources()) return;
    this.loadingResources.set(true);
    this.resourceSvc.getAll().subscribe({
      next:  (r) => {
        // Exclude the current resource from the picker (can't add a bundle to itself)
        const id = this.resourceId();
        this.allResources.set((r.data ?? []).filter(res => res._id !== id && res.type !== 'BUNDLE'));
        this.loadingResources.set(false);
      },
      error: () => this.loadingResources.set(false),
    });
  }

  toggleBundleResource(id: string): void {
    const current = new Set(this.bundleIncluded());
    if (current.has(id)) { current.delete(id); } else { current.add(id); }
    this.bundleIncluded.set(current);
  }

  isBundleSelected(id: string): boolean {
    return this.bundleIncluded().has(id);
  }

  private loadContent(id: string): void {
    const type = this.form.get('type')?.value;
    if (type === 'MULTIPLE_CHOICE') {
      this.loadingContent.set(true);
      this.resourceSvc.getAdminQuestions(id).subscribe({
        next:  (r) => { this.questions.set(r.data ?? []); this.loadingContent.set(false); },
        error: ()  => this.loadingContent.set(false),
      });
    } else if (type === 'SHORT_ANSWER') {
      this.loadingContent.set(true);
      this.resourceSvc.getAdminCards(id).subscribe({
        next:  (r) => { this.cards.set(r.data ?? []); this.loadingContent.set(false); },
        error: ()  => this.loadingContent.set(false),
      });
    }
  }

  // ── Save resource info ─────────────────────────────────────────────────────
  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (this.publisherOwned() && this.promoMode() === 'selected' && !this.promoIds().size) {
      this.errorMsg.set('Choose at least one affiliate, or pick another promotion option.');
      return;
    }
    this.saving.set(true);
    this.errorMsg.set('');
    this.successMsg.set('');

    const v = this.form.value;

    const pricing: ResourcePricing = {
      isFree:                !!v.pricingIsFree,
      currency:              'USD',   // checkout charges in USD
      oldPrice:              Number(v.pricingOldPrice  ?? 0),
      salePrice:             Number(v.pricingSalePrice ?? 0),
      discountPercent:       Number(v.pricingDiscPct   ?? 0),
      autoCalculateDiscount: !!v.pricingAutoCalc,
    };

    const labels: ResourceLabels = {
      bestSeller:  !!v.labelBestSeller,
      hotSelling:  !!v.labelHotSelling,
      isNew:       !!v.labelIsNew,
      recommended: !!v.labelRecommended,
    };

    const payload: Partial<Resource> = {
      title:               v.title,
      description:         v.description,
      category:            v.category,
      type:                v.type,
      thumbnailUrl:        v.thumbnailUrl,
      pdfUrl:              v.pdfUrl,
      previewPageLimit:    v.previewPageLimit,
      // Legacy fields — kept in sync by backend syncPricingFields()
      isPaid:              !v.pricingIsFree,
      price:               v.pricingIsFree ? 0 : Number(v.pricingSalePrice ?? 0),
      pricing,
      labels,
      isPublished:         v.isPublished,
      isFeatured:          v.isFeatured,
      displayOrder:        v.displayOrder,
      tags:                v.tags ? (v.tags as string).split(',').map((s: string) => s.trim()).filter(Boolean) : [],
      includedResourceIds: v.type === 'BUNDLE' ? Array.from(this.bundleIncluded()) : [],
      level:               v.level || 'All Levels',
      fullDescription:     (v.fullDescription ?? '').trim(),
      duration:            (v.duration ?? '').trim(),
      whatYouWillLearn:    lines(v.whatYouWillLearn),
      targetAudience:      lines(v.targetAudience),
      requirements:        lines(v.requirements),
      curriculum:          this.curriculum()
        .map(c => ({ sectionTitle: c.sectionTitle.trim(), lessons: lines(c.lessonsText) }))
        .filter(c => c.sectionTitle || c.lessons.length),
      ...(this.publisherOwned() ? {
        affiliatePromotion: {
          mode: this.promoMode(),
          affiliateIds: this.promoMode() === 'selected' ? Array.from(this.promoIds()) : [],
        },
      } : {}),
    };

    const id = this.resourceId();
    const op = id
      ? this.resourceSvc.update(id, payload)
      : this.resourceSvc.create(payload);

    op.subscribe({
      next: (r) => {
        this.saving.set(false);
        if (!id && r.data?._id) {
          // After creating, redirect to edit page so content section appears
          this.router.navigate(['/admin/resources/edit', r.data._id], { state: { resource: r.data } });
        } else {
          this.form.markAsPristine();
          this.successMsg.set('Resource saved successfully.');
          setTimeout(() => this.successMsg.set(''), 3000);
        }
      },
      error: (e: { error?: { message?: string } }) => {
        this.errorMsg.set(e?.error?.message || 'Save failed. Please try again.');
        this.saving.set(false);
      },
    });
  }

  // ── MCQ Question management ────────────────────────────────────────────────
  openAddQuestion(): void { this.showAddQ.set(true); this.addQForm.reset({ correctAnswer: 'A', order: 0, phase: 1 }); }
  cancelAddQuestion(): void { this.showAddQ.set(false); }

  submitAddQuestion(): void {
    if (this.addQForm.invalid) { this.addQForm.markAllAsTouched(); return; }
    this.savingContent.set(true);
    this.contentError.set('');
    const v = this.addQForm.value;
    const body: Partial<McqQuestion> = {
      question:      v.question,
      choices:       { A: v.choiceA, B: v.choiceB, C: v.choiceC, D: v.choiceD },
      correctAnswer: v.correctAnswer,
      explanation:   v.explanation,
      order:         v.order,
      phase:         (Number(v.phase) === 2 ? 2 : 1),
    };
    this.resourceSvc.addQuestion(this.resourceId()!, body).subscribe({
      next:  () => { this.savingContent.set(false); this.showAddQ.set(false); this.loadContent(this.resourceId()!); },
      error: (e: { error?: { message?: string } }) => {
        this.contentError.set(e?.error?.message || 'Failed to add question.');
        this.savingContent.set(false);
      },
    });
  }

  startEditQuestion(q: McqQuestion): void {
    this.editingQId.set(q._id!);
    this.editQForm.patchValue({
      question:      q.question,
      choiceA:       q.choices.A,
      choiceB:       q.choices.B,
      choiceC:       q.choices.C,
      choiceD:       q.choices.D,
      correctAnswer: q.correctAnswer,
      explanation:   q.explanation ?? '',
      order:         q.order       ?? 0,
      phase:         q.phase       ?? 1,
    });
  }

  cancelEditQuestion(): void { this.editingQId.set(null); }

  submitEditQuestion(): void {
    if (this.editQForm.invalid) { this.editQForm.markAllAsTouched(); return; }
    this.savingContent.set(true);
    this.contentError.set('');
    const v = this.editQForm.value;
    const body: Partial<McqQuestion> = {
      question:      v.question,
      choices:       { A: v.choiceA, B: v.choiceB, C: v.choiceC, D: v.choiceD },
      correctAnswer: v.correctAnswer,
      explanation:   v.explanation,
      order:         v.order,
      phase:         (Number(v.phase) === 2 ? 2 : 1),
    };
    this.resourceSvc.updateQuestion(this.editingQId()!, body).subscribe({
      next:  () => { this.savingContent.set(false); this.editingQId.set(null); this.loadContent(this.resourceId()!); },
      error: (e: { error?: { message?: string } }) => {
        this.contentError.set(e?.error?.message || 'Failed to update question.');
        this.savingContent.set(false);
      },
    });
  }

  deleteQuestion(qid: string): void {
    if (!confirm('Delete this question?')) return;
    this.resourceSvc.deleteQuestion(qid).subscribe({
      next:  () => this.loadContent(this.resourceId()!),
      error: () => this.contentError.set('Failed to delete question.'),
    });
  }

  // ── Short Answer Card management ───────────────────────────────────────────
  openAddCard(): void { this.showAddCard.set(true); this.addCardForm.reset({ order: 0, phase: 1 }); }
  cancelAddCard(): void { this.showAddCard.set(false); }

  submitAddCard(): void {
    if (this.addCardForm.invalid) { this.addCardForm.markAllAsTouched(); return; }
    this.savingContent.set(true);
    this.contentError.set('');
    const v = this.addCardForm.value;
    const body: Partial<ShortAnswerCard> = {
      question: v.question, answer: v.answer, explanation: v.explanation, order: v.order,
      phase: (Number(v.phase) === 2 ? 2 : 1),
    };
    this.resourceSvc.addCard(this.resourceId()!, body).subscribe({
      next:  () => { this.savingContent.set(false); this.showAddCard.set(false); this.loadContent(this.resourceId()!); },
      error: (e: { error?: { message?: string } }) => {
        this.contentError.set(e?.error?.message || 'Failed to add card.');
        this.savingContent.set(false);
      },
    });
  }

  startEditCard(c: ShortAnswerCard): void {
    this.editingCardId.set(c._id!);
    this.editCardForm.patchValue({
      question:    c.question,
      answer:      c.answer,
      explanation: c.explanation ?? '',
      order:       c.order       ?? 0,
      phase:       c.phase       ?? 1,
    });
  }

  cancelEditCard(): void { this.editingCardId.set(null); }

  submitEditCard(): void {
    if (this.editCardForm.invalid) { this.editCardForm.markAllAsTouched(); return; }
    this.savingContent.set(true);
    this.contentError.set('');
    const v = this.editCardForm.value;
    const cardBody = { ...v, phase: (Number(v.phase) === 2 ? 2 : 1) };
    this.resourceSvc.updateCard(this.editingCardId()!, cardBody).subscribe({
      next:  () => { this.savingContent.set(false); this.editingCardId.set(null); this.loadContent(this.resourceId()!); },
      error: (e: { error?: { message?: string } }) => {
        this.contentError.set(e?.error?.message || 'Failed to update card.');
        this.savingContent.set(false);
      },
    });
  }

  deleteCard(cid: string): void {
    if (!confirm('Delete this card?')) return;
    this.resourceSvc.deleteCard(cid).subscribe({
      next:  () => this.loadContent(this.resourceId()!),
      error: () => this.contentError.set('Failed to delete card.'),
    });
  }

  // ── File upload handlers ───────────────────────────────────────────────────
  onThumbnailSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { this.uploadThumbError.set('The image is larger than 5 MB.'); return; }
    this.uploadThumbError.set('');
    this.uploadingThumb.set(true);
    this.uploadSvc.uploadThumbnail(file).subscribe({
      next: (res) => {
        // Store the stable public image URL returned by the API (not the raw S3 key)
        this.form.patchValue({ thumbnailUrl: res.data?.url ?? '' });
        this.uploadingThumb.set(false);
      },
      error: (e: { error?: { message?: string } }) => {
        this.uploadThumbError.set(e?.error?.message || 'Upload failed.');
        this.uploadingThumb.set(false);
      },
    });
  }

  onPdfSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') { this.uploadPdfError.set('Choose a PDF file.'); return; }
    if (file.size > 50 * 1024 * 1024) { this.uploadPdfError.set('The PDF is larger than 50 MB.'); return; }
    this.uploadPdfError.set('');
    this.uploadingPdf.set(true);
    this.uploadSvc.uploadPdf(file).subscribe({
      next: (res) => {
        // PDFs stay private: the key is stored and readers with access get a signed link
        this.form.patchValue({ pdfUrl: res.data?.url ?? '' });
        this.uploadingPdf.set(false);
      },
      error: (e: { error?: { message?: string } }) => {
        this.uploadPdfError.set(e?.error?.message || 'Upload failed.');
        this.uploadingPdf.set(false);
      },
    });
  }

  /** Warning shown under "Published" when learners would open an empty item. */
  missingContent(): string {
    if (!this.form.get('isPublished')?.value) return '';
    const t = this.currentType();
    if (t === 'PDF' && !(this.form.get('pdfUrl')?.value ?? '').trim()) return 'No PDF is attached yet. Learners will see "not available yet" until you add one and save.';
    if (t === 'BUNDLE' && this.bundleIncluded().size === 0) return 'This bundle has no items yet.';
    if (this.isEditing() && t === 'MULTIPLE_CHOICE' && !this.loadingContent() && this.questions().length === 0) return 'This quiz has no questions yet.';
    if (this.isEditing() && t === 'SHORT_ANSWER' && !this.loadingContent() && this.cards().length === 0) return 'This flashcard set has no cards yet.';
    return '';
  }

  /** What the PDF field holds: an uploaded file, a pasted link, or nothing. */
  get pdfSource(): 'upload' | 'link' | 'none' {
    const v = (this.form.get('pdfUrl')?.value ?? '').trim();
    if (!v) return 'none';
    return /^pdfs\//.test(v) ? 'upload' : 'link';
  }

  /** Opens the PDF in a new tab: uploaded files through a short-lived signed link. */
  previewPdf(): void {
    const v = (this.form.get('pdfUrl')?.value ?? '').trim();
    if (!v) return;
    if (this.pdfSource === 'link') { window.open(v, '_blank', 'noopener'); return; }
    this.previewingPdf.set(true);
    this.uploadSvc.getPresignedUrl(v).subscribe({
      next: (r) => { this.previewingPdf.set(false); if (r.data?.url) window.open(r.data.url, '_blank', 'noopener'); },
      error: (e: { error?: { message?: string } }) => {
        this.previewingPdf.set(false);
        this.uploadPdfError.set(e?.error?.message || 'Could not open the PDF.');
      },
    });
  }

  clearPdf(): void { this.form.patchValue({ pdfUrl: '' }); this.form.get('pdfUrl')?.markAsDirty(); }

  // ── Helpers ────────────────────────────────────────────────────────────────
  back(): void { this.router.navigate(['/admin/resources']); }
  ctrl(name: string): AbstractControl { return this.form.get(name)!; }
  err(name: string, error: string): boolean {
    const c = this.ctrl(name);
    return c.hasError(error) && (c.dirty || c.touched);
  }
  invalid(name: string): boolean {
    const c = this.ctrl(name);
    return c.invalid && (c.dirty || c.touched);
  }
  qCtrl(form: FormGroup, name: string): AbstractControl { return form.get(name)!; }
  qInvalid(form: FormGroup, name: string): boolean {
    const c = form.get(name)!;
    return c.invalid && (c.dirty || c.touched);
  }

  /** Safe accessor for MCQ question choices by label string */
  getQChoice(q: McqQuestion, label: string): string {
    return q.choices[label as 'A' | 'B' | 'C' | 'D'];
  }
}
