import { Component, OnInit, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QrCodeService } from '../../../core/services/qr-code.service';
import { QrCode } from '../../../core/models';

import { IconComponent } from '../../../shared/components/icon/icon.component';
@Component({
  selector: 'app-admin-qr-codes',
  standalone: true,
  imports: [IconComponent, RouterLink],
  templateUrl: './qr-codes.component.html',
  styleUrls: ['./qr-codes.component.scss'],
})
export class AdminQrCodesComponent implements OnInit {
  qrCodes  = signal<QrCode[]>([]);
  loading  = signal(true);
  errorMsg = signal('');
  deleting = signal<string | null>(null);
  search   = signal('');

  filtered = computed(() => {
    const s = this.search().toLowerCase().trim();
    if (!s) return this.qrCodes();
    return this.qrCodes().filter(
      (q) =>
        q.name.toLowerCase().includes(s) ||
        q.slug.toLowerCase().includes(s) ||
        q.destinationUrl.toLowerCase().includes(s)
    );
  });

  constructor(private qrSvc: QrCodeService) {}

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.qrSvc.list().subscribe({
      next: (res) => {
        this.qrCodes.set(res.data ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.message ?? 'Failed to load QR codes.');
        this.loading.set(false);
      },
    });
  }

  delete(qr: QrCode): void {
    if (!qr._id) return;
    if (!confirm(`Delete "${qr.name}"? This cannot be undone.`)) return;
    this.deleting.set(qr._id);
    this.qrSvc.delete(qr._id).subscribe({
      next: () => {
        this.qrCodes.update((list) => list.filter((q) => q._id !== qr._id));
        this.deleting.set(null);
      },
      error: (err) => {
        alert(err?.error?.message ?? 'Delete failed.');
        this.deleting.set(null);
      },
    });
  }

  copyRedirectUrl(qr: QrCode): void {
    const url = `${window.location.origin}/q/${qr.slug}`;
    navigator.clipboard.writeText(url).catch(() => {/* ignore */});
  }

  redirectUrl(qr: QrCode): string {
    return `${window.location.origin}/q/${qr.slug}`;
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
