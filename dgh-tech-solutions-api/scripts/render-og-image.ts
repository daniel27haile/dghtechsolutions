/**
 * Renders the site-wide link-preview image (client src/assets/og-image.png, referenced by
 * index.html) with the same card design as the per-question previews (services/ogImage.ts).
 *
 *   npx ts-node scripts/render-og-image.ts [output.png]
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderOgImage } from '../services/ogImage';

const out = process.argv[2] ?? path.join(__dirname, '..', '..', 'dgh-tech-solutions-client', 'src', 'assets', 'og-image.png');

renderOgImage('site', {
  eyebrow: 'Courses · Coding practice · Interview prep',
  title: 'Learn the skills, write real code, land the job',
  summary: 'Courses taught by working engineers, and coding questions that run right in your browser, from Easy to Advanced.',
  footer: 'dghtechsolutions.com',
  cta: 'Start free',
}).then(png => { fs.writeFileSync(out, png); console.log(`Wrote ${out} (${png.length} bytes)`); })
  .catch(err => { console.error(err); process.exitCode = 1; });
