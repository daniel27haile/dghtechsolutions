import { AfterViewInit, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ServiceService } from '../../../core/services/service.service';
import { SiteContentService } from '../../../core/services/site-content.service';
import { Service, SiteContentSection } from '../../../core/models';
import { SERVICE_LINES } from '../../../core/data/service-lines';

const ICONS: Record<string, string> = {
  web:    '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M6 6.5h.01M9 6.5h.01"/>',
  ai:     '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3"/>',
  cloud:  '<path d="M17.5 19H8a5 5 0 1 1 1.1-9.88A6 6 0 0 1 20.5 12 3.5 3.5 0 0 1 17.5 19z"/>',
  api:    '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  team:   '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
};

@Component({
  selector: 'app-services',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './services.component.html',
  styleUrls: ['./services.component.scss'],
})
export class ServicesComponent implements OnInit, AfterViewInit, OnDestroy {
  private observer?: IntersectionObserver;
  private san = inject(DomSanitizer);
  private svc = inject(ServiceService);
  private contentSvc = inject(SiteContentService);

  /** Service packages managed in Admin → Services (shown when published). */
  packages = signal<Service[]>([]);
  content = signal<SiteContentSection | null>(null);
  openFaq = signal<number | null>(0);
  active = signal('web');

  readonly lines = SERVICE_LINES;

  readonly steps = [
    { title: 'Discovery call', desc: 'A free conversation about your goals, constraints and timeline. We will tell you honestly whether we are the right fit.' },
    { title: 'Scope & proposal', desc: 'A written scope with deliverables, milestones and cost, so you know exactly what you are agreeing to before work begins.' },
    { title: 'Build & review', desc: 'Work is delivered in short iterations with regular demos. You review progress in a staging environment as it happens.' },
    { title: 'Launch & support', desc: 'We deploy, document and hand over — and remain available for fixes, improvements and new features.' },
  ];

  readonly work = [
    { type: 'Web application', title: 'Transportation booking platform', desc: 'Ride and charter booking with real-time tracking, driver management and payment processing.', tags: ['Node.js', 'React', 'MongoDB', 'Stripe'] },
    { type: 'Web application', title: 'Photography portfolio & booking', desc: 'Portfolio and appointment booking with client galleries, scheduling and payment collection.', tags: ['Angular', 'Node.js', 'MongoDB'] },
    { type: 'AI integration', title: 'AI assistant for a business website', desc: 'An assistant trained on product documentation that answers customer questions and captures leads.', tags: ['Claude API', 'React', 'Node.js'] },
    { type: 'Learning platform', title: 'DGH learning platform', desc: 'This site: courses and live classes, coding practice with instant tests in the browser, a system design canvas that checks your diagram, study materials, a job search workspace, checkout and enrollment.', tags: ['Angular', 'Node.js', 'WebAssembly', 'MongoDB', 'Stripe'] },
  ];

  readonly stack = [
    { group: 'Front end', items: ['Angular', 'React', 'TypeScript', 'HTML & CSS', 'Accessibility'] },
    { group: 'Back end', items: ['Node.js', 'Express', 'REST APIs', 'MongoDB', 'Authentication'] },
    { group: 'Cloud & delivery', items: ['AWS', 'Docker', 'GitHub Actions', 'Nginx', 'CI/CD'] },
    { group: 'AI', items: ['Claude API', 'OpenAI API', 'Retrieval', 'Evaluation', 'Automation'] },
  ];

  readonly faqs = [
    { q: 'How quickly do you respond to inquiries?', a: 'We reply to every inquiry within one business day with next steps or questions about your project.' },
    { q: 'Do you work with clients remotely?', a: 'Yes. Planning, delivery and support are handled fully remotely, with clients across the US and internationally.' },
    { q: 'Can you take over an existing codebase?', a: 'Yes. We start with a short review of the code and infrastructure, then recommend whether to extend, refactor or rebuild.' },
    { q: 'What happens after launch?', a: 'You own the code and receive documentation. We can continue with ongoing support, maintenance or new features if you need them.' },
  ];

  icon(name: string): SafeHtml {
    return this.san.bypassSecurityTrustHtml(
      `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ''}</svg>`);
  }

  ngOnInit(): void {
    this.svc.getActive().subscribe({ next: r => this.packages.set(r.data ?? []), error: () => {} });
    this.contentSvc.getByKey('services.main').subscribe({ next: r => this.content.set(r.data ?? null), error: () => {} });
  }

  /** Highlight the service currently in view in the side index. */
  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(entries => {
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) this.active.set(visible.target.id.replace('svc-', ''));
    }, { rootMargin: '-30% 0px -60% 0px' });
    for (const l of this.lines) { const el = document.getElementById('svc-' + l.id); if (el) this.observer.observe(el); }
  }
  ngOnDestroy(): void { this.observer?.disconnect(); }

  toggleFaq(i: number): void { this.openFaq.set(this.openFaq() === i ? null : i); }
  scrollTo(id: string, ev: Event): void {
    ev.preventDefault();
    this.active.set(id);
    document.getElementById('svc-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
