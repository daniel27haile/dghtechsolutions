import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExerciseRuntime, ExerciseSummary, RUNTIME_LABELS } from '../../../../core/models/exercise';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';

interface Sample {
  runtime: ExerciseRuntime;
  file: string;
  slug: string;          // the matching sample exercise (linked when it exists)
  code: string;
  tests: string[];
}

/** Real solutions from the sample exercises, shown in a static editor preview. */
const SAMPLES: Sample[] = [
  {
    runtime: 'javascript', file: 'main.js', slug: 'js-sum-array',
    code: `function sum(numbers) {
  let total = 0;
  for (const n of numbers) total += n;
  return total;
}

console.log(sum([1, 2, 3])); // 6`,
    tests: ['sum([1, 2, 3]) returns 6', 'An empty array returns 0', 'Negative numbers are added correctly'],
  },
  {
    runtime: 'python', file: 'main.py', slug: 'py-word-count',
    code: `def word_count(text):
    counts = {}
    for word in text.lower().split():
        counts[word] = counts.get(word, 0) + 1
    return counts

print(word_count("the cat and the hat"))`,
    tests: ['Counts repeated words', 'Ignores upper and lower case', 'Returns {} for an empty string'],
  },
  {
    runtime: 'sql', file: 'query.sql', slug: 'sql-top-customers',
    code: `-- The three customers who spent the most
SELECT c.name, SUM(o.amount) AS total_spent
FROM customers c
JOIN orders o ON o.customer_id = c.id
GROUP BY c.name
ORDER BY total_spent DESC
LIMIT 3;`,
    tests: ['Returns exactly 3 rows', 'Grace is first with 320.00', 'The top three are in the right order'],
  },
  {
    runtime: 'react', file: 'App.jsx', slug: 'react-counter',
    code: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <button onClick={() => setCount(count + 1)}>
      Clicked {count} times
    </button>
  );
}`,
    tests: ['Starts at 0', 'Each click adds one', 'Shows the current count'],
  },
];

const KEYWORDS: Record<string, string[]> = {
  javascript: ['function', 'let', 'const', 'for', 'of', 'return', 'if', 'else', 'new', 'class'],
  react: ['import', 'from', 'export', 'default', 'function', 'const', 'let', 'return', 'useState'],
  python: ['def', 'for', 'in', 'return', 'if', 'else', 'import', 'from', 'class', 'print'],
  sql: ['SELECT', 'FROM', 'JOIN', 'ON', 'GROUP', 'BY', 'ORDER', 'DESC', 'ASC', 'LIMIT', 'AS', 'WHERE', 'SUM', 'COUNT'],
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Tiny syntax highlighter for the fixed samples above (comments, strings, numbers, keywords, calls, JSX tags). */
export function highlight(code: string, runtime: ExerciseRuntime): string {
  const kw = KEYWORDS[runtime] ?? KEYWORDS['javascript'];
  const groups: [cls: string, pattern: string][] = [
    ['c', runtime === 'python' ? '#[^\\n]*' : runtime === 'sql' ? '--[^\\n]*' : '//[^\\n]*'],
    ['s', `"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'`],
    ['n', '\\b\\d+(?:\\.\\d+)?\\b'],
    ['k', `\\b(?:${kw.join('|')})\\b`],
    ['f', '\\b[A-Za-z_]\\w*(?=\\()'],
  ];
  if (runtime === 'react') groups.push(['t', '<\\/?[A-Za-z][\\w.]*|\\/?>']);
  const re = new RegExp(groups.map(([, p]) => `(${p})`).join('|'), runtime === 'sql' ? 'gi' : 'g');
  let out = '', last = 0;
  for (const m of code.matchAll(re)) {
    const g = m.slice(1).findIndex(x => x !== undefined);
    out += esc(code.slice(last, m.index)) + `<span class="tk-${groups[g][0]}">${esc(m[0])}</span>`;
    last = m.index! + m[0].length;
  }
  return out + esc(code.slice(last));
}

/**
 * Home page section that shows off hands-on coding: a static, tabbed editor preview with
 * real sample solutions and passing tests, plus the language list and calls to action.
 */
@Component({
  selector: 'app-code-showcase',
  standalone: true,
  imports: [RouterLink, LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cs" aria-labelledby="cs-title">
      <div class="container cs__grid">
        <div class="cs__copy">
          <h2 id="cs-title">Write real code, right in your browser</h2>
          <p class="cs__lead">No installs and no setup. Pick an exercise, write your solution and run the tests in seconds, or bring your own question to the playground.</p>

          <ul class="cs__langs" aria-label="Languages you can practise">
            @for (r of languages; track r) {
              <li><app-lang-icon [runtime]="r" size="sm" />{{ labels[r] }}</li>
            }
          </ul>

          <ul class="cs__points">
            <li>
              <span class="cs__tick" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
              <span>@if (count() > 0) { <strong>{{ count() }} {{ count() === 1 ? 'exercise' : 'exercises' }}</strong> with instant tests } @else { Exercises with instant tests } that show exactly what passed</span>
            </li>
            <li>
              <span class="cs__tick" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
              <span>Hints when you're stuck, and a reference solution after a few tries</span>
            </li>
            <li>
              <span class="cs__tick" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
              <span>Your code and progress saved to your account, with a weekly view in My learning</span>
            </li>
          </ul>

          <div class="cs__actions">
            <a routerLink="/hands-on" class="btn btn--light">Try a free exercise</a>
            <a routerLink="/hands-on/playground" class="btn btn--outline-white">Open the playground</a>
          </div>
        </div>

        <!-- Editor preview (static; the real editor lives on /hands-on) -->
        <div class="win">
          <div class="win__tabs" role="tablist" aria-label="Example solutions">
            @for (s of samples; track s.runtime; let i = $index) {
              <button type="button" role="tab" [id]="'cs-tab-' + s.runtime" [attr.aria-selected]="active() === i"
                      [attr.aria-controls]="'cs-panel'" [attr.tabindex]="active() === i ? 0 : -1"
                      [class.is-active]="active() === i" (click)="active.set(i)" (keydown)="onTabKey($event, i)">
                <app-lang-icon [runtime]="s.runtime" size="sm" />{{ labels[s.runtime] }}
              </button>
            }
          </div>

          <div class="win__body" id="cs-panel" role="tabpanel" [attr.aria-labelledby]="'cs-tab-' + sample().runtime">
            <div class="win__bar" aria-hidden="true">
              <span class="win__file">{{ sample().file }}</span>
              <span class="win__btns"><span class="win__btn">▶ Run</span><span class="win__btn win__btn--primary">Run tests</span></span>
            </div>
            <div class="win__code">
              <ol class="win__nums" aria-hidden="true">@for (n of lineNumbers(); track n) { <li>{{ n }}</li> }</ol>
              <pre [attr.aria-label]="'Example ' + labels[sample().runtime] + ' solution'"><code [innerHTML]="html()"></code></pre>
            </div>
            <div class="win__tests">
              <div class="win__tests-head">
                <span>Tests</span>
                <span class="win__pass">{{ sample().tests.length }}/{{ sample().tests.length }} passed</span>
              </div>
              <ul>
                @for (t of sample().tests; track t) {
                  <li><span class="win__ok" aria-hidden="true">✓</span>{{ t }}</li>
                }
              </ul>
            </div>
          </div>

          <a class="win__link" [routerLink]="link()">
            Try this {{ labels[sample().runtime] }} exercise
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </a>
        </div>
      </div>
    </section>
  `,
  styleUrl: './code-showcase.component.scss',
})
export class CodeShowcaseComponent {
  /** Published exercises (from the home page): for the count and to link samples that exist. */
  readonly exercises = input<ExerciseSummary[]>([]);

  readonly labels = RUNTIME_LABELS;
  readonly samples = SAMPLES;
  readonly languages: ExerciseRuntime[] = ['javascript', 'typescript', 'python', 'web', 'react', 'sql'];
  readonly active = signal(0);

  readonly sample = computed(() => SAMPLES[this.active()]);
  readonly html = computed(() => highlight(this.sample().code, this.sample().runtime));
  readonly lineNumbers = computed(() => this.sample().code.split('\n').map((_, i) => i + 1));
  readonly count = computed(() => this.exercises().length);
  readonly link = computed(() => {
    const s = this.sample();
    const found = this.exercises().find(e => e.slug === s.slug);
    return found ? ['/hands-on', s.slug] : ['/hands-on'];
  });

  onTabKey(e: KeyboardEvent, i: number): void {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + SAMPLES.length) % SAMPLES.length;
    this.active.set(next);
    document.getElementById('cs-tab-' + SAMPLES[next].runtime)?.focus();
  }
}
