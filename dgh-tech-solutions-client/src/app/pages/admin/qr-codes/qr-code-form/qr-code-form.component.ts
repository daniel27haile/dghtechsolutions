import { Component, OnInit, signal, computed } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators, AbstractControl } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { QrCodeService } from '../../../../core/services/qr-code.service';
import { QrCode } from '../../../../core/models';

@Component({
  selector: 'app-qr-code-form',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './qr-code-form.component.html',
  styleUrls: ['./qr-code-form.component.scss'],
})
export class QrCodeFormComponent implements OnInit {
  isEdit   = signal(false);
  loading  = signal(false);
  fetching = signal(false);
  errorMsg = signal('');
  saved    = signal(false);

  editId = signal<string | null>(null);

  previewUrl = computed(() => {
    const slug = this.form.get('slug')?.value?.trim();
    if (!slug) return '';
    return `${window.location.origin}/q/${slug}`;
  });

  form = this.fb.group({
    name:           ['', [Validators.required, Validators.maxLength(100)]],
    slug:           ['', [Validators.required, Validators.maxLength(80), Validators.pattern(/^[a-z0-9-]+$/)]],
    destinationUrl: ['', [Validators.required, Validators.maxLength(2000)]],
    isActive:       [true],
    notes:          ['', Validators.maxLength(500)],
  });

  constructor(
    private fb:    FormBuilder,
    private qrSvc: QrCodeService,
    private router: Router,
    private route:  ActivatedRoute,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEdit.set(true);
      this.editId.set(id);
      this.loadQr(id);
    }
  }

  private loadQr(id: string): void {
    this.fetching.set(true);
    this.qrSvc.get(id).subscribe({
      next: (res) => {
        const qr = res.data!;
        this.form.patchValue({
          name:           qr.name,
          slug:           qr.slug,
          destinationUrl: qr.destinationUrl,
          isActive:       qr.isActive,
          notes:          qr.notes ?? '',
        });
        this.fetching.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.message ?? 'Failed to load QR code.');
        this.fetching.set(false);
      },
    });
  }

  autoSlug(): void {
    const name = this.form.get('name')?.value ?? '';
    if (this.isEdit()) return; // don't auto-override slug on edit
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80);
    this.form.get('slug')?.setValue(slug);
  }

  ctrl(name: string): AbstractControl {
    return this.form.get(name)!;
  }

  copyPreview(): void {
    const url = this.previewUrl();
    if (url) navigator.clipboard.writeText(url).catch(() => {/* ignore */});
  }

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading.set(true);
    this.errorMsg.set('');

    const payload: Partial<QrCode> = {
      name:           this.form.value.name!,
      slug:           this.form.value.slug!,
      destinationUrl: this.form.value.destinationUrl!,
      isActive:       this.form.value.isActive ?? true,
      notes:          this.form.value.notes ?? '',
    };

    const req$ = this.isEdit()
      ? this.qrSvc.update(this.editId()!, payload)
      : this.qrSvc.create(payload);

    req$.subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/admin/qr-codes']);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.message ?? 'Save failed. Please try again.');
        this.loading.set(false);
      },
    });
  }
}
