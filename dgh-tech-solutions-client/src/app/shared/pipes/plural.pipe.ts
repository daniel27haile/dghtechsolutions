import { Pipe, PipeTransform } from '@angular/core';

/**
 * A count with the right word: {{ n | plural: 'module' }} → "1 module", "3 modules".
 * Pass the plural when it isn't just "+s": {{ n | plural: 'person' : 'people' }}.
 * Numbers get thousands separators (1,250 learners).
 */
@Pipe({ name: 'plural', standalone: true })
export class PluralPipe implements PipeTransform {
  transform(count: number | null | undefined, singular: string, plural = singular + 's'): string {
    const n = count ?? 0;
    return `${n.toLocaleString('en-US')} ${n === 1 ? singular : plural}`;
  }
}
