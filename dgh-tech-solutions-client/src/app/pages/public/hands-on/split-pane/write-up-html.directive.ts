import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { renderMermaid } from '../runtime/design/writeup-render';

/**
 * Shows rendered write-up HTML (from renderWriteUp, which escapes everything itself) and then turns
 * its Mermaid blocks into diagrams. Done here, after the element exists, so the diagrams never
 * miss their placeholders.
 */
@Directive({ selector: '[appWriteUpHtml]', standalone: true })
export class WriteUpHtmlDirective {
  readonly appWriteUpHtml = input('');
  private el = inject(ElementRef<HTMLElement>);

  constructor() {
    effect(() => {
      const el = this.el.nativeElement as HTMLElement;
      el.innerHTML = this.appWriteUpHtml();
      void renderMermaid(el);
    });
  }
}
