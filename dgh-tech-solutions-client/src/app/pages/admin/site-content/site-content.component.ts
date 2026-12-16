import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { SiteContentService } from '../../../core/services/site-content.service';
import { SiteContentSection } from '../../../core/models';

import { IconComponent } from '../../../shared/components/icon/icon.component';
interface BlockConfig {
  key: string;
  label: string;
  page: string;
  /** Where this text appears on the site, shown to the admin above the form. */
  hint: string;
  hideTitle?: boolean;
  hideSubtitle?: boolean;
  showBody?: boolean;
  showImageUrl?: boolean;
  showButtons?: boolean;
  showHighlights?: boolean;
  showContactInfo?: boolean;
}

/**
 * Only fields the public pages actually display are offered here, so every edit shows up on the site.
 * Empty fields fall back to the page's built-in wording.
 */
const BLOCKS: BlockConfig[] = [
  { key: 'home.hero',            label: 'Hero',               page: 'Home',     hint: 'Heading, intro and image at the top of the home page. With an image set, it shows beside the heading; without one, a sample practice question from your quizzes appears there instead.', showImageUrl: true },
  { key: 'home.servicesPreview', label: 'For businesses band', page: 'Home',    hint: 'Heading and text of the dark "For businesses" section on the home page.', hideSubtitle: true, showBody: true },
  { key: 'home.projectsPreview', label: 'Client work label',  page: 'Home',     hint: 'Small label above the list of recent client work on the home page.', hideSubtitle: true },
  { key: 'home.contactCta',      label: 'Closing banner',     page: 'Home',     hint: 'Blue banner at the bottom of the home page, with up to two buttons.', showButtons: true },
  { key: 'about.main',           label: 'About Page',         page: 'About',    hint: 'Heading, intro and story text on the About page.', showBody: true },
  { key: 'services.main',        label: 'Services Page',      page: 'Services', hint: 'Heading and intro at the top of the Services page.' },
  { key: 'contact.main',         label: 'Contact Page',       page: 'Contact',  hint: 'Heading, intro and contact details on the Contact page.', showContactInfo: true },
  { key: 'footer.main',          label: 'Footer',             page: 'Footer',   hint: 'Short description under the logo in the site footer.', hideTitle: true, hideSubtitle: true, showBody: true },
];

const PAGES = ['Home', 'About', 'Services', 'Contact', 'Footer'];

@Component({
  selector: 'app-site-content',
  standalone: true,
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './site-content.component.html',
  styleUrls: ['./site-content.component.scss'],
})
export class SiteContentComponent implements OnInit, OnDestroy {
  readonly pages  = PAGES;
  readonly blocks = BLOCKS;

  activeKey    = signal('home.hero');
  loading      = signal(false);
  saving       = signal(false);
  saved        = signal(false);
  errorMsg     = signal('');
  imagePreview = signal('');

  form!: FormGroup;

  private imgSub?: Subscription;

  get activeBlock(): BlockConfig {
    return BLOCKS.find((b) => b.key === this.activeKey()) ?? BLOCKS[0];
  }

  blocksForPage(page: string): BlockConfig[] {
    return BLOCKS.filter((b) => b.page === page);
  }

  constructor(private fb: FormBuilder, private contentSvc: SiteContentService) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      title:               [''],
      subtitle:            [''],
      body:                [''],
      imageUrl:            [''],
      primaryButtonText:   [''],
      primaryButtonUrl:    [''],
      secondaryButtonText: [''],
      secondaryButtonUrl:  [''],
      highlights:          [''],   // comma-separated → metadata.highlights[]
      email:               [''],   // → metadata.email
      phone:               [''],   // → metadata.phone
      responseTime:        [''],   // → metadata.responseTime
      availability:        [''],   // → metadata.availability
    });
    this.imgSub = this.form.get('imageUrl')!.valueChanges.subscribe((url: string) => {
      this.imagePreview.set((url ?? '').trim());
    });
    this.loadContent(this.activeKey());
  }

  ngOnDestroy(): void { this.imgSub?.unsubscribe(); }

  selectBlock(key: string): void {
    if (key === this.activeKey()) return;
    this.activeKey.set(key);
    this.saved.set(false);
    this.errorMsg.set('');
    this.loadContent(key);
  }

  private loadContent(key: string): void {
    this.loading.set(true);
    this.imagePreview.set('');
    this.form.reset();
    this.contentSvc.getByKey(key).subscribe({
      next: (r) => { if (r.data) this.patchForm(r.data); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  private patchForm(d: SiteContentSection): void {
    this.imagePreview.set((d.imageUrl ?? '').trim());
    const meta = (d.metadata ?? {}) as Record<string, unknown>;
    const highlights = Array.isArray(meta['highlights'])
      ? (meta['highlights'] as string[]).join(', ')
      : '';
    this.form.patchValue({
      title:               d.title               ?? '',
      subtitle:            d.subtitle            ?? '',
      body:                d.body                ?? '',
      imageUrl:            d.imageUrl            ?? '',
      primaryButtonText:   d.primaryButtonText   ?? '',
      primaryButtonUrl:    d.primaryButtonUrl    ?? '',
      secondaryButtonText: d.secondaryButtonText ?? '',
      secondaryButtonUrl:  d.secondaryButtonUrl  ?? '',
      highlights,
      email:        (meta['email']        as string) ?? '',
      phone:        (meta['phone']        as string) ?? '',
      responseTime: (meta['responseTime'] as string) ?? '',
      availability: (meta['availability'] as string) ?? '',
    });
  }

  save(): void {
    this.saving.set(true);
    this.saved.set(false);
    this.errorMsg.set('');
    const v = this.form.value;
    const block = this.activeBlock;

    const payload: Record<string, unknown> = {
      title:    v.title    ?? '',
      subtitle: v.subtitle ?? '',
    };

    if (block.showBody)     payload['body']     = v.body ?? '';
    if (block.showImageUrl) payload['imageUrl'] = v.imageUrl ?? '';

    if (block.showButtons) {
      payload['primaryButtonText']   = v.primaryButtonText   ?? '';
      payload['primaryButtonUrl']    = v.primaryButtonUrl    ?? '';
      payload['secondaryButtonText'] = v.secondaryButtonText ?? '';
      payload['secondaryButtonUrl']  = v.secondaryButtonUrl  ?? '';
    }

    const metadata: Record<string, unknown> = {};

    if (block.showHighlights) {
      metadata['highlights'] = v.highlights
        ? (v.highlights as string).split(',').map((s: string) => s.trim()).filter(Boolean)
        : [];
    }

    if (block.showContactInfo) {
      metadata['email']        = v.email        ?? '';
      metadata['phone']        = v.phone        ?? '';
      metadata['responseTime'] = v.responseTime ?? '';
      metadata['availability'] = v.availability ?? '';
    }

    if (Object.keys(metadata).length) payload['metadata'] = metadata;

    this.contentSvc.upsert(this.activeKey(), payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.set(true);
        setTimeout(() => this.saved.set(false), 3000);
      },
      error: (e: { error?: { message?: string } }) => {
        this.errorMsg.set(e?.error?.message || 'Save failed. Please try again.');
        this.saving.set(false);
      },
    });
  }
}
