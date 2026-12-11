import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteContentService } from '../../../core/services/site-content.service';
import { SiteContentSection } from '../../../core/models';

/**
 * About page: who DGH is, why it exists, how it works, and what it offers.
 * Title, subtitle and body can be overridden from Admin → Site Content (about.main).
 */
@Component({
  selector: 'app-about',
  standalone: true,
  imports: [RouterLink],
  template: `
    <!-- Intro -->
    <section class="ab-hero" aria-labelledby="ab-title">
      <div class="container">
        <nav class="crumbs" aria-label="Breadcrumb"><a routerLink="/">Home</a><span aria-hidden="true">/</span><span>About</span></nav>
        <div class="ab-hero__grid">
          <div>
            <p class="overline">About DGH Tech Solutions</p>
            <h1 id="ab-title">{{ content()?.title || 'Engineers who build software — and teach others to build it' }}</h1>
          </div>
          <p class="lead ab-hero__lead">{{ content()?.subtitle || 'DGH Tech Solutions is a software development and training company. We build web applications, AI assistants and cloud infrastructure for businesses, and we teach those same skills through self-paced courses, live online classes and study materials.' }}</p>
        </div>
        <dl class="ab-facts">
          @for (f of facts; track f.label) {
            <div><dt>{{ f.label }}</dt><dd>{{ f.value }}</dd></div>
          }
        </dl>
      </div>
    </section>

    <!-- Story -->
    <section class="section" aria-labelledby="story-title">
      <div class="container ab-split">
        <div>
          <span class="overline">Our story</span>
          <h2 id="story-title">Why DGH exists</h2>
        </div>
        <div class="ab-prose">
          @if (content()?.body) {
            <p class="ab-body">{{ content()!.body }}</p>
          } @else {
            <p>DGH started with client work: building booking platforms, business websites and internal tools for companies that needed reliable software without the overhead of a large agency.</p>
            <p>Along the way, the same questions kept coming from developers we mentored — how production systems are really structured, how to prepare for technical interviews, and how to move from tutorials to shipping real features. Our courses and study materials grew out of those conversations.</p>
            <p>Today the two sides of the business strengthen each other. Client projects keep our teaching grounded in how software is built in practice, and teaching keeps our engineering clear, documented and easy to hand over.</p>
          }
        </div>
      </div>
    </section>

    <!-- Mission / vision / values -->
    <section class="section section--surface" aria-labelledby="mvv-title">
      <div class="container">
        <h2 id="mvv-title" class="sr-only">Mission, vision and values</h2>
        <div class="ab-mvv">
          @for (m of mvv; track m.heading) {
            <div>
              <p class="overline">{{ m.heading }}</p>
              <p class="ab-mvv__text">{{ m.body }}</p>
            </div>
          }
        </div>
      </div>
    </section>

    <!-- Principles -->
    <section class="section" aria-labelledby="principles-title">
      <div class="container ab-split">
        <div>
          <span class="overline">How we work</span>
          <h2 id="principles-title">Principles we hold ourselves to</h2>
          <p class="ab-muted">The same standards apply whether we're shipping a client project or publishing a lesson.</p>
        </div>
        <ol class="ab-principles">
          @for (p of principles; track p.title; let i = $index) {
            <li>
              <span class="ab-principles__n">{{ (i + 1).toString().padStart(2, '0') }}</span>
              <div><h3>{{ p.title }}</h3><p>{{ p.body }}</p></div>
            </li>
          }
        </ol>
      </div>
    </section>

    <!-- What we offer -->
    <section class="section section--surface" aria-labelledby="offer-title">
      <div class="container">
        <div class="section-head">
          <div class="section-head__text">
            <span class="overline">What we offer</span>
            <h2 id="offer-title">Two ways to work with us</h2>
          </div>
        </div>
        <div class="ab-offer">
          <article>
            <p class="ab-offer__kicker">For learners</p>
            <h3>Courses, hands-on coding &amp; study materials</h3>
            <p>Self-paced courses you can start today, instructor-led live classes with a cohort, coding exercises with instant tests in JavaScript, TypeScript, Python, HTML &amp; CSS, React and PostgreSQL, system design practice on a diagram canvas, a playground for your own practice, and study materials — PDF guides, quizzes and flashcards — for interview preparation.</p>
            <div class="ab-offer__links">
              <a routerLink="/resources" class="btn btn--primary">Browse courses</a>
              <a routerLink="/hands-on" class="btn btn--secondary">Hands-on coding</a>
            </div>
          </article>
          <article>
            <p class="ab-offer__kicker">For businesses</p>
            <h3>Software development &amp; AI services</h3>
            <p>Websites and web applications, AI assistants grounded in your content, cloud and DevOps work, system integrations and private training for your team.</p>
            <div class="ab-offer__links">
              <a routerLink="/services" class="btn btn--primary">Explore services</a>
              <a routerLink="/contact" [queryParams]="{ type: 'project' }" class="btn btn--secondary">Contact us</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- Expertise -->
    <section class="section" aria-labelledby="exp-title">
      <div class="container ab-split">
        <div>
          <span class="overline">Expertise</span>
          <h2 id="exp-title">What we know well</h2>
          <p class="ab-muted">The technologies we build with are the ones we teach.</p>
        </div>
        <div class="ab-exp">
          @for (g of expertise; track g.group) {
            <div><p class="ab-exp__group">{{ g.group }}</p><p>{{ g.items }}</p></div>
          }
        </div>
      </div>
    </section>

    <!-- Closing -->
    <section class="ab-close" aria-labelledby="close-title">
      <div class="container ab-close__inner">
        <div>
          <h2 id="close-title">Have a question for us?</h2>
          <p>Whether you're choosing a course or planning a project, we reply within one business day.</p>
        </div>
        <a routerLink="/contact" class="btn btn--light btn--lg">Get in touch</a>
      </div>
    </section>
  `,
  styles: [`
    .ab-hero { background: var(--surface); border-bottom: 1px solid var(--line); padding: 2rem 0 0; }
    .ab-hero .crumbs { margin-bottom: 2.5rem; }
    .ab-hero__grid {
      display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr); gap: 3rem; align-items: end; padding-bottom: 3rem;
      @media (max-width: 900px) { grid-template-columns: 1fr; gap: 1.25rem; padding-bottom: 2rem; }
      h1 { margin: 0; max-width: 18ch; }
    }
    .ab-hero__lead { margin: 0; }
    .ab-facts {
      display: grid; grid-template-columns: repeat(4, 1fr); margin: 0; border-top: 1px solid var(--line);
      @media (max-width: 760px) { grid-template-columns: 1fr 1fr; }
      > div { padding: 1.5rem 1.5rem 1.75rem 0; @media (max-width: 760px) { padding: 1.1rem 1rem 1.1rem 0; } }
      dt { font-size: .85rem; color: var(--muted); margin-bottom: .25rem; }
      dd { margin: 0; font-family: var(--font-display); font-size: 1.6rem; font-weight: 700; color: var(--ink); letter-spacing: -.02em; }
    }

    .ab-split { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 4rem; align-items: start; @media (max-width: 900px) { grid-template-columns: 1fr; gap: 1.5rem; } h2 { margin: 0 0 .75rem; } }
    .ab-muted { color: var(--muted); max-width: 40ch; margin: 0; }
    .ab-prose p { font-size: 1.075rem; line-height: 1.8; color: var(--body); margin: 0 0 1.25rem; max-width: 64ch; }
    .ab-body { white-space: pre-line; }

    .ab-mvv { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3rem; @media (max-width: 860px) { grid-template-columns: 1fr; gap: 2rem; } > div { padding-top: 1.25rem; border-top: 2px solid var(--ink); } }
    .ab-mvv__text { margin: 0; font-size: 1.1rem; line-height: 1.65; color: var(--ink); }

    .ab-principles { display: flex; flex-direction: column; border-top: 1px solid var(--line); }
    .ab-principles li { display: flex; gap: 1.5rem; padding: 1.5rem 0; border-bottom: 1px solid var(--line); h3 { font-size: 1.1rem; margin: 0 0 .35rem; } p { margin: 0; color: var(--body); } }
    .ab-principles__n { width: 2rem; flex-shrink: 0; font-family: var(--font-display); font-weight: 700; color: var(--brand); font-size: .9rem; padding-top: .15rem; }

    .ab-offer { display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; @media (max-width: 760px) { grid-template-columns: 1fr; } }
    .ab-offer article { display: flex; flex-direction: column; padding: 2rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-lg); h3 { font-size: 1.35rem; margin: 0 0 .75rem; } p { color: var(--body); margin: 0 0 1.5rem; } @media (max-width: 560px) { padding: 1.5rem; } }
    .ab-offer__kicker { margin: 0 0 .5rem !important; font-size: .8rem; font-weight: 600; color: var(--brand) !important; }
    .ab-offer__links { display: flex; gap: .6rem; flex-wrap: wrap; margin-top: auto; }

    .ab-exp { display: grid; grid-template-columns: 1fr 1fr; gap: 0 2.5rem; @media (max-width: 560px) { grid-template-columns: 1fr; } > div { padding: 1.1rem 0; border-top: 1px solid var(--line); } p { margin: 0; color: var(--body); } }
    .ab-exp__group { font-weight: 600; color: var(--ink) !important; margin-bottom: .3rem !important; }

    .ab-close { background: var(--navy-900); padding: 4rem 0; }
    .ab-close__inner { display: flex; align-items: center; justify-content: space-between; gap: 2rem; flex-wrap: wrap; h2 { color: #fff; margin: 0 0 .4rem; } p { color: #a9b6cb; margin: 0; } }
  `],
})
export class AboutComponent implements OnInit {
  private contentSvc = inject(SiteContentService);
  content = signal<SiteContentSection | null>(null);

  readonly facts = [
    { label: 'Building production software', value: '8+ years' },
    { label: 'Client projects delivered', value: '50+' },
    { label: 'Ways to learn', value: 'Live, self-paced, hands-on' },
    { label: 'Works with clients', value: 'US & international' },
  ];

  readonly mvv = [
    { heading: 'Mission', body: 'Help people build real technical skills, and help businesses grow with software that is reliable, maintainable and honestly scoped.' },
    { heading: 'Vision', body: 'A place where learners find structured, practical training and businesses find a capable engineering partner — not templates or hollow promises.' },
    { heading: 'Values', body: 'Clarity, accuracy and practical value. We describe what we offer precisely, build to production standards and never overpromise.' },
  ];

  readonly principles = [
    { title: 'Teach what we practise', body: 'Course content comes from patterns we use on client projects, not from theory alone.' },
    { title: 'Be precise about scope', body: 'Projects start with a written scope; courses state exactly what they cover and who they are for.' },
    { title: 'Build things people can maintain', body: 'Readable code, documentation and clean handovers matter as much as the launch.' },
    { title: 'Respect people\'s time', body: 'Focused lessons, clear schedules and replies within one business day.' },
  ];

  readonly expertise = [
    { group: 'Web development', items: 'Angular, React, TypeScript, Node.js, Express, REST APIs' },
    { group: 'Data', items: 'MongoDB, data modelling, authentication and access control' },
    { group: 'Cloud & DevOps', items: 'AWS, Docker, GitHub Actions, CI/CD, Nginx' },
    { group: 'AI integration', items: 'Claude and OpenAI APIs, retrieval, assistants, automation' },
    { group: 'Engineering practice', items: 'System design, data structures, software architecture' },
    { group: 'Career preparation', items: 'Technical interviews, certifications, portfolio projects' },
  ];

  ngOnInit(): void {
    this.contentSvc.getByKey('about.main').subscribe({ next: r => this.content.set(r.data ?? null), error: () => {} });
  }
}
