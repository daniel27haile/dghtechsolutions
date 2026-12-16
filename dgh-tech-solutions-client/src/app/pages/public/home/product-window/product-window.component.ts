import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExerciseFolderSummary, ExerciseRuntime, FolderIcon } from '../../../../core/models/exercise';
import { LangIconComponent } from '../../../../shared/components/lang-icon/lang-icon.component';

interface Sample {
  /** Button label under the window. */
  label: string;
  runtime: ExerciseRuntime;
  icon?: FolderIcon;
  /** Which path the question comes from (matched against the live folders for the link). */
  folderSlug: string;
  /** Shown only once its path is published (a new path that may not be live yet). */
  onlyWhenLive?: boolean;
  path: string;
  level: 'Easy' | 'Medium' | 'Advanced';
  title: string;
  task: string;
  file: string;
  /** Highlighting rules to use. */
  syntax: 'javascript' | 'python' | 'sql' | 'tsx';
  code: string;
  tests: string[];
}

/**
 * Real questions from the step-by-step paths, with their reference solutions. The window is a
 * static picture of the exercise page; the real editor lives on /hands-on.
 */
export const SAMPLES: Sample[] = [
  {
    label: 'JavaScript', runtime: 'javascript', folderSlug: 'javascript-beginner-to-advanced',
    path: 'JavaScript', level: 'Easy', title: 'Sum of an array',
    task: 'Add up every number in an array. An empty array adds up to 0.',
    file: 'main.js', syntax: 'javascript',
    code: `function sum(numbers) {
  let total = 0;
  for (const n of numbers) {
    total += n;
  }
  return total;
}

console.log(sum([1, 2, 3])); // 6`,
    tests: ['sum([1, 2, 3]) returns 6', 'An empty array returns 0', 'Negative numbers are added correctly'],
  },
  {
    label: 'NumPy', runtime: 'python', icon: 'numpy', folderSlug: 'numpy-beginner-to-advanced', onlyWhenLive: true,
    path: 'NumPy', level: 'Medium', title: 'Standardize each column',
    task: 'Give every column of a table mean 0 and standard deviation 1, without a loop.',
    file: 'main.py', syntax: 'python',
    code: `import numpy as np


def standardize(m):
    return (m - m.mean(axis=0)) / m.std(axis=0)


m = np.array([[1.0, 10.0], [3.0, 30.0]])
print(standardize(m))`,
    tests: ['Two rows', 'Each column ends with mean 0 and standard deviation 1', 'No loops'],
  },
  {
    label: 'SQL', runtime: 'sql', folderSlug: 'sql-beginner-to-advanced',
    path: 'SQL', level: 'Advanced', title: 'Top earner in each department',
    task: 'Return the highest-paid employee of every department, with the department name.',
    file: 'query.sql', syntax: 'sql',
    code: `WITH ranked AS (
  SELECT e.first_name, d.department_name, e.salary,
         ROW_NUMBER() OVER (PARTITION BY e.department_id
                            ORDER BY e.salary DESC) AS rn
  FROM employees e
  JOIN departments d ON d.department_id = e.department_id
)
SELECT first_name, department_name, salary
FROM ranked
WHERE rn = 1;`,
    tests: ['One row per department', 'The right employee in each', 'No helper column in the result'],
  },
  {
    label: 'React', runtime: 'react', folderSlug: 'react-beginner-to-advanced',
    path: 'React', level: 'Easy', title: 'Counter',
    task: 'A button that shows how many times it has been clicked.',
    file: 'App.tsx', syntax: 'tsx',
    code: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState<number>(0);
  return (
    <button onClick={() => setCount(count + 1)}>
      Clicked {count} times
    </button>
  );
}`,
    tests: ['Starts at 0', 'Each click adds one', 'Shows the current count'],
  },
];

const KEYWORDS: Record<Sample['syntax'], string[]> = {
  javascript: ['function', 'let', 'const', 'for', 'of', 'return', 'if', 'else', 'new', 'class'],
  tsx: ['import', 'from', 'export', 'default', 'function', 'const', 'let', 'return'],
  python: ['def', 'for', 'in', 'return', 'if', 'else', 'import', 'from', 'as', 'class'],
  sql: ['WITH', 'AS', 'SELECT', 'FROM', 'JOIN', 'ON', 'OVER', 'PARTITION', 'BY', 'ORDER', 'DESC', 'WHERE', 'GROUP', 'LIMIT'],
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Small highlighter for the fixed samples above: comments, strings, numbers, keywords, calls, JSX tags. */
export function highlight(code: string, syntax: Sample['syntax']): string {
  const groups: [cls: string, pattern: string][] = [
    ['c', syntax === 'python' ? '#[^\\n]*' : syntax === 'sql' ? '--[^\\n]*' : '//[^\\n]*'],
    ['s', `"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'`],
    ['n', '\\b\\d+(?:\\.\\d+)?\\b'],
    ['k', `\\b(?:${KEYWORDS[syntax].join('|')})\\b`],
    ['f', '\\b[A-Za-z_]\\w*(?=\\()'],
  ];
  if (syntax === 'tsx') groups.push(['t', '<\\/?[A-Za-z][\\w.]*|\\/?>']);
  const re = new RegExp(groups.map(([, p]) => `(${p})`).join('|'), syntax === 'sql' ? 'gi' : 'g');
  let out = '', last = 0;
  for (const m of code.matchAll(re)) {
    const g = m.slice(1).findIndex(x => x !== undefined);
    out += esc(code.slice(last, m.index)) + `<span class="tk-${groups[g][0]}">${esc(m[0])}</span>`;
    last = m.index! + m[0].length;
  }
  return out + esc(code.slice(last));
}

/**
 * The home page hero's picture of the product: one real question as it looks on the exercise
 * page (question, editor, passing tests), with a switch to see the same in other languages.
 */
@Component({
  selector: 'app-product-window',
  standalone: true,
  imports: [RouterLink, LangIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="pw" aria-label="An example question on the hands-on coding page">
      <div class="pw__bar">
        <span class="pw__crumb">
          <app-lang-icon [runtime]="sample().runtime" [icon]="sample().icon" size="sm" />
          {{ sample().path }} path<span class="pw__sep" aria-hidden="true">/</span>{{ sample().level }}
        </span>
        <span class="pw__actions" aria-hidden="true">
          <span class="pw__btn">Run</span>
          <span class="pw__btn pw__btn--primary">Run tests</span>
        </span>
      </div>

      <div class="pw__body" id="pw-panel" role="tabpanel" [attr.aria-labelledby]="'pw-tab-' + active()">
        <div class="pw__task">
          <span class="pw__level" [attr.data-level]="sample().level">{{ sample().level }}</span>
          <p class="pw__title">{{ sample().title }}</p>
          <p class="pw__text">{{ sample().task }}</p>
          <div class="pw__tests">
            <p class="pw__tests-head">Tests <span>{{ sample().tests.length }} of {{ sample().tests.length }} passed</span></p>
            <ul>
              @for (t of sample().tests; track t) {
                <li>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-label="Passed"><path d="M20 6 9 17l-5-5"/></svg>
                  {{ t }}
                </li>
              }
            </ul>
          </div>
        </div>
        <div class="pw__editor">
          <span class="pw__file">{{ sample().file }}</span>
          <div class="pw__code">
            <ol aria-hidden="true">@for (n of lines(); track n) { <li>{{ n }}</li> }</ol>
            <pre [attr.aria-label]="sample().label + ' solution'"><code [innerHTML]="html()"></code></pre>
          </div>
        </div>
      </div>
    </figure>

    <div class="pw__switch">
      <div class="pw__tabs" role="tablist" aria-label="See an example in">
        @for (s of samples(); track s.label; let i = $index) {
          <button type="button" role="tab" [id]="'pw-tab-' + i" aria-controls="pw-panel" [attr.aria-selected]="active() === i"
                  [attr.tabindex]="active() === i ? 0 : -1" [class.is-active]="active() === i"
                  (click)="active.set(i)" (keydown)="onTabKey($event, i)">
            <app-lang-icon [runtime]="s.runtime" [icon]="s.icon" size="sm" />{{ s.label }}
          </button>
        }
      </div>
      <a class="pw__open" [routerLink]="link()">Open this path</a>
    </div>
  `,
  styleUrl: './product-window.component.scss',
})
export class ProductWindowComponent {
  /** Published paths, to link each sample to its path (falls back to /hands-on). */
  readonly folders = input<ExerciseFolderSummary[]>([]);

  readonly samples = computed(() => SAMPLES.filter(s => !s.onlyWhenLive || this.folders().some(f => f.slug === s.folderSlug)));
  readonly active = signal(0);
  readonly sample = computed(() => this.samples()[this.active()] ?? this.samples()[0]);
  readonly html = computed(() => highlight(this.sample().code, this.sample().syntax));
  readonly lines = computed(() => this.sample().code.split('\n').map((_, i) => i + 1));
  readonly link = computed(() => {
    const f = this.folders().find(x => x.slug === this.sample().folderSlug);
    return f ? ['/hands-on/path', f.slug] : ['/hands-on'];
  });

  /** Arrow keys move between the tabs (WAI-ARIA tabs pattern). */
  onTabKey(e: KeyboardEvent, i: number): void {
    const n = this.samples().length;
    const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    this.active.set(next);
    (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }
}
