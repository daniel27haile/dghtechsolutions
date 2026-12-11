import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ExerciseRuntime } from '../../../core/models/exercise';

/** Official language logos (Devicon 2.18.0, MIT; see assets/vendor/devicon-2.18.0/README.txt). */
const LOGO_BASE = 'assets/vendor/devicon-2.18.0/';
/** Runtimes that aren't a language get our own icon. */
const OWN_ICONS: Partial<Record<ExerciseRuntime, string>> = { design: 'assets/icons/system-design.svg' };

/**
 * Language logo. Decorative — always pair it with the language name, or give the
 * surrounding control an aria-label / title when the logo is shown alone.
 */
@Component({
  selector: 'app-lang-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class]': "'li li--' + size()" },
  template: `<img [src]="src()" alt="" draggable="false" decoding="async" />`,
  styles: [`
    :host {
      --li-size: 20px;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      width: var(--li-size); height: var(--li-size); user-select: none;
    }
    :host(.li--sm) { --li-size: 18px; }
    :host(.li--lg) { --li-size: 28px; }
    :host(.li--xl) { --li-size: 36px; }
    img { display: block; width: 100%; height: 100%; object-fit: contain; }
  `],
})
export class LangIconComponent {
  readonly runtime = input.required<ExerciseRuntime>();
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly src = computed(() => OWN_ICONS[this.runtime()] ?? `${LOGO_BASE}${this.runtime()}.svg`);
}
