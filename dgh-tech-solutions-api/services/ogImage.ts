import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg, initWasm } from '@resvg/resvg-wasm';

/**
 * Link-preview images (1200 × 630 PNG) for shared hands-on questions and paths: the card
 * LinkedIn, X, WhatsApp… show above a shared link. satori lays the card out as SVG (text as
 * shapes, using the site's own Inter font); resvg (WebAssembly) turns it into a PNG. Both are
 * plain JS/WASM, so nothing native has to build in the Alpine image. Fonts: Inter (OFL), logos:
 * Devicon (MIT) — licences next to them in assets/og/.
 */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** assets/og from the source tree (ts-node) or from dist/ (compiled). */
const ASSETS = [path.join(__dirname, '..', 'assets', 'og'), path.join(__dirname, '..', '..', 'assets', 'og')]
  .find(p => fs.existsSync(p)) ?? path.join(process.cwd(), 'assets', 'og');

const INK = '#0f172a', BODY = '#475569', MUTED = '#64748b', LINE = '#e2e8f0', SURFACE = '#f6f8fb', BRAND = '#1b5bd9';

let ready: Promise<{ fonts: { name: string; data: Buffer; weight: 400 | 600 | 700; style: 'normal' }[] }> | null = null;

function setup() {
  ready ??= (async () => {
    await initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
    const font = (w: 400 | 600 | 700) => ({ name: 'Inter', data: fs.readFileSync(path.join(ASSETS, `inter-latin-${w}-normal.woff`)), weight: w, style: 'normal' as const });
    return { fonts: [font(400), font(600), font(700)] };
  })();
  // A failed start (e.g. missing file) is retried on the next request instead of being cached.
  ready.catch(() => { ready = null; });
  return ready;
}

const logoCache = new Map<string, string | null>();
function logo(runtime: string | null): string | null {
  if (!runtime || !/^[a-z][a-z-]*$/.test(runtime)) return null;
  if (!logoCache.has(runtime)) {
    const file = path.join(ASSETS, 'logos', `${runtime}.svg`);
    logoCache.set(runtime, fs.existsSync(file) ? `data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}` : null);
  }
  return logoCache.get(runtime)!;
}

/** satori takes React-style element objects; this keeps the card readable without JSX. */
type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string | null | false)[]): Node =>
  ({ type, props: { style, children: children.filter(c => c !== null && c !== false) } });

export interface OgCard {
  /** Small line above the title, e.g. "Python · Medium" or "Python path · 150 questions". */
  eyebrow: string;
  title: string;
  summary?: string;
  /** Left of the footer, e.g. "Write code in your browser · Run the tests · Free". */
  footer: string;
  /** Button-like call to action on the right of the footer. */
  cta: string;
  runtime?: string | null;
}

function card(c: OgCard): Node {
  const src = logo(c.runtime ?? null);
  const titleSize = c.title.length > 70 ? 52 : c.title.length > 40 ? 60 : 68;
  return h('div', { width: OG_WIDTH, height: OG_HEIGHT, display: 'flex', flexDirection: 'column', background: '#ffffff', fontFamily: 'Inter', color: INK },
    h('div', { display: 'flex', flexDirection: 'column', flexGrow: 1, padding: '60px 72px 0' },
      h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
        h('div', { display: 'flex', alignItems: 'center' },
          src ? { type: 'img', props: { src, width: 56, height: 56, style: { marginRight: 20 } } } : null,
          h('div', { fontSize: 28, fontWeight: 600, color: MUTED }, c.eyebrow),
        ),
        h('div', { fontSize: 26, fontWeight: 700, color: INK }, 'DGH Tech Solutions'),
      ),
      h('div', { display: 'block', marginTop: 44, fontSize: titleSize, fontWeight: 700, lineHeight: 1.12, letterSpacing: -1.2, lineClamp: 3 }, c.title),
      c.summary ? h('div', { display: 'block', marginTop: 24, fontSize: 30, fontWeight: 400, lineHeight: 1.4, color: BODY, lineClamp: 2 }, c.summary) : null,
    ),
    h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 72px', height: 128, background: SURFACE, borderTop: `1px solid ${LINE}` },
      h('div', { fontSize: 26, fontWeight: 600, color: BODY }, c.footer),
      h('div', { display: 'flex', padding: '18px 32px', borderRadius: 14, background: BRAND, color: '#ffffff', fontSize: 28, fontWeight: 700 }, c.cta),
    ),
  );
}

/** Small LRU: re-rendering takes ~100 ms, and crawlers ask for the same few images. */
const cache = new Map<string, Buffer>();
const MAX_CACHED = 300;

/** PNG for the card; `key` identifies its content (include updatedAt so edits show). */
export async function renderOgImage(key: string, c: OgCard): Promise<Buffer> {
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const { fonts } = await setup();
  const svg = await satori(card(c) as any, { width: OG_WIDTH, height: OG_HEIGHT, fonts });
  const png = Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng());
  cache.set(key, png);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return png;
}
