import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { CoachFinding } from '../runtime/design/coach';

/**
 * The design coach's cards: what's wrong, "Show on diagram" and a hint question behind a button.
 * Used in the canvas (details panel) and on the exercise and playground pages (Analysis tab).
 * No canvas code here, so the pages can use it without loading the canvas library.
 */
@Component({
  selector: 'app-coach-cards',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="cc" [class.cc--compact]="compact()">
      @for (f of findings(); track f.id) {
        <li class="cc-card cc-card--{{ f.severity }}">
          <div class="cc-card__head">
            <span class="cc-tag">{{ f.severity === 'problem' ? 'Problem' : 'Check' }}</span>
            <strong class="cc-card__title">{{ f.title }}</strong>
          </div>
          <p class="cc-card__text">{{ f.explain }}</p>
          @if (open().has(f.id)) {
            <p class="cc-card__ask"><span class="cc-card__ask-label">Think about it:</span> {{ f.ask }}</p>
          }
          <div class="cc-card__actions">
            @if (showable() && f.targets.length) {
              <button type="button" class="cc-btn" (click)="show.emit(f)">Show on diagram</button>
            }
            @if (f.ask) {
              <button type="button" class="cc-btn cc-btn--quiet" (click)="toggle(f.id)" [attr.aria-expanded]="open().has(f.id)">
                {{ open().has(f.id) ? 'Hide hint' : 'Need a hint?' }}
              </button>
            }
          </div>
        </li>
      }
    </ul>
  `,
  styles: [`
    :host { display: block; }
    .cc { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .cc-card {
      padding: .6rem .7rem; border: 1px solid var(--line, #e2e8f0);
      border-radius: var(--radius-sm, 6px); background: #fff;
    }
    .cc-card__head { display: flex; align-items: baseline; gap: .45rem; flex-wrap: wrap; }
    .cc-tag {
      display: inline-flex; align-items: center; gap: .3rem;
      font-size: 10.5px; font-weight: 700; color: var(--danger, #b91c1c);
      &::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    }
    .cc-card--warning .cc-tag { color: var(--warning, #b45309); }
    .cc-card__title { color: var(--ink, #0f172a); font-size: var(--fs-sm, .875rem); }
    .cc-card__text { margin: .3rem 0 0; color: var(--body, #334155); font-size: var(--fs-sm, .875rem); line-height: 1.45; }
    .cc-card__ask {
      margin: .45rem 0 0; padding: .4rem .55rem; border-radius: var(--radius-sm, 6px); background: var(--brand-50, #eef4ff);
      color: var(--ink-2, #1e293b); font-size: var(--fs-sm, .875rem); line-height: 1.45;
    }
    .cc-card__ask-label { font-weight: 600; }
    .cc-card__actions { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .45rem; }
    .cc-btn {
      font: inherit; font-size: var(--fs-xs, .75rem); font-weight: 600; min-height: 28px; padding: .15rem .6rem; cursor: pointer;
      border: 1px solid var(--line-2, #cbd5e1); border-radius: var(--radius-sm, 6px); background: #fff; color: var(--brand, #1b5bd9);
      &:hover { border-color: var(--brand, #1b5bd9); }
      &:focus-visible { outline: 2px solid var(--brand, #1b5bd9); outline-offset: 1px; }
    }
    .cc-btn--quiet { border-color: transparent; background: none; color: var(--muted, #64748b); &:hover { color: var(--brand, #1b5bd9); border-color: transparent; } }
    .cc--compact {
      gap: .4rem;
      .cc-card { padding: .5rem .55rem; }
      .cc-card__text, .cc-card__ask { font-size: var(--fs-xs, .75rem); }
    }
  `],
})
export class CoachCardsComponent {
  readonly findings = input.required<CoachFinding[]>();
  readonly compact = input(false);
  /** Show "Show on diagram" (off when the diagram isn't on screen). */
  readonly showable = input(true);
  readonly show = output<CoachFinding>();

  readonly open = signal<Set<string>>(new Set());
  toggle(id: string): void {
    const next = new Set(this.open());
    next.has(id) ? next.delete(id) : next.add(id);
    this.open.set(next);
  }
}
