import { renderInstructions } from './instructions';
import {
  buildModuleProgram, buildReactDocument, buildScriptProgram, buildWebDocument, importsLocalFile, jsonForScript, scriptSafe,
} from './program';
import { PreviewSession, collectResults, runJavaScript } from './runners';
import { mergeFiles } from '../exercise/exercise.component';
import { LogLine } from './program';

describe('hands-on: instructions renderer', () => {
  it('escapes HTML and renders the supported subset', () => {
    const html = renderInstructions('Use `sum` **now** <img src=x onerror=alert(1)>\n\n- one\n- two\n\n```\nif (a < b) {}\n```');
    expect(html).toContain('<code>sum</code>');
    expect(html).toContain('<strong>now</strong>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img');
    expect(html).toContain('<ul><li>one</li><li>two</li></ul>');
    expect(html).toContain('<pre><code>if (a &lt; b) {}</code></pre>');
  });
  it('keeps list items separated by blank lines in one list', () => {
    expect(renderInstructions('Intro\n\n- a\n\n- b\n\nEnd')).toBe('<p>Intro</p><ul><li>a</li><li>b</li></ul><p>End</p>');
  });
  it('returns an empty string for no text', () => {
    expect(renderInstructions(undefined)).toBe('');
  });
  it('joins wrapped lines and leaves "## " as text by default (exercise instructions)', () => {
    expect(renderInstructions('one\ntwo\n\n## Title')).toBe('<p>one two</p><p>## Title</p>');
  });
  it('keeps single line breaks with lineBreaks (course lesson notes)', () => {
    expect(renderInstructions('one\ntwo <b>\n\nthree', { lineBreaks: true })).toBe('<p>one<br>two &lt;b&gt;</p><p>three</p>');
  });
  it('renders "## " and "### " headings with headings', () => {
    const html = renderInstructions('## What you will learn\n- `SELECT`\n### Sub <i>\ntext', { headings: true });
    expect(html).toBe('<h3>What you will learn</h3><ul><li><code>SELECT</code></li></ul><h4>Sub &lt;i&gt;</h4><p>text</p>');
    expect(renderInstructions('# Not a heading\n#### Nor this', { headings: true })).toBe('<p># Not a heading #### Nor this</p>');
  });
  it('makes a "### " heading with no "## " before it an h3, so no heading level is skipped', () => {
    expect(renderInstructions('### How it works\ntext\n### Next', { headings: true })).toBe('<h3>How it works</h3><p>text</p><h3>Next</h3>');
  });
  it('renders "1. " lines as a numbered list, one item per line', () => {
    expect(renderInstructions('Steps:\n\n1. **Clarify.** Who uses it?\n2. Define requirements.\n\nEnd'))
      .toBe('<p>Steps:</p><ol><li><strong>Clarify.</strong> Who uses it?</li><li>Define requirements.</li></ol><p>End</p>');
  });
  it('keeps the first number of a numbered list, and splits bullets from numbers', () => {
    expect(renderInstructions('4. four\n5. five')).toBe('<ol start="4"><li>four</li><li>five</li></ol>');
    expect(renderInstructions('- a\n1. one')).toBe('<ul><li>a</li></ul><ol><li>one</li></ol>');
  });
});

describe('hands-on: program builders', () => {
  it('appends tests after the learner code so they share its scope', () => {
    const code = buildScriptProgram(['const x = 1;'], [{ name: 'a', code: 'assert(x === 1);' }]);
    expect(code.indexOf('const x = 1;')).toBeLessThan(code.indexOf('await __test(0'));
    expect(buildScriptProgram(['a()'], null)).toBe('a()');
  });

  /** Runs a built program the way the worker does and returns what the tests reported. */
  async function runProgram(code: string): Promise<{ i: number; ok: boolean; message: string }[]> {
    const sent: { i: number; ok: boolean; message: string }[] = [];
    const prelude = `
      function assert(c, m) { if (!c) throw new Error(m || 'Assertion failed'); }
      async function __test(i, fn) {
        try { await fn(); __sent.push({ i: i, ok: true, message: '' }); }
        catch (e) { __sent.push({ i: i, ok: false, message: e.message }); }
      }`;
    // From a string: the test build turns async functions in this file into generators.
    const AsyncFunction = new Function('return (async function () {}).constructor')();
    const module = { exports: {} };
    await new AsyncFunction('exports', 'module', 'require', '__sent', prelude + '\n' + code)(module.exports, module, () => null, sent);
    return sent;
  }

  it('gives TypeScript tests the type errors as __typeErrors', async () => {
    const test = { name: 't', code: 'assert(__typeErrors.length === 0, __typeErrors.join(";"));' };
    expect(await runProgram(buildScriptProgram(['var x = 1;'], [test], []))).toEqual([{ i: 0, ok: true, message: '' }]);
    const failed = await runProgram(buildScriptProgram(['var x = 1;'], [test], ['main.ts:1:5 Type error']));
    expect(failed[0]).toEqual({ i: 0, ok: false, message: 'main.ts:1:5 Type error' });
    // JavaScript runs don't define it at all.
    expect(buildScriptProgram(['var x = 1;'], [test])).not.toContain('__typeErrors =');
  });

  it('runs TypeScript files that import each other as modules, main first', async () => {
    const modules = [
      { name: 'math.ts', code: '"use strict";\nObject.defineProperty(exports, "__esModule", { value: true });\nexports.add = void 0;\nfunction add(a, b) { return a + b; }\nexports.add = add;\nexports.loads = (exports.loads || 0) + 1;' },
      { name: 'main.ts', code: '"use strict";\nObject.defineProperty(exports, "__esModule", { value: true });\nconst math_1 = require("./math");\nexports.total = (0, math_1.add)(2, 3);' },
    ];
    expect(importsLocalFile(modules[1].code)).toBeTrue();
    expect(importsLocalFile(modules[0].code)).toBeFalse();
    const tests = [
      { name: 'main ran and used math', code: 'assert(__load("./main").total === 5, "total");' },
      { name: 'modules load once', code: 'assert(__load("./math.ts").loads === 1, "loads " + __load("./math").loads);' },
      { name: 'unknown modules fail clearly', code: 'try { __load("./nope"); assert(false, "no error"); } catch (e) { assert(/Cannot find module "\\.\\/nope"/.test(e.message), e.message); }' },
    ];
    const results = await runProgram(buildModuleProgram(modules, tests, []));
    expect(results.map(r => r.ok ? 'ok' : r.message)).toEqual(['ok', 'ok', 'ok']);
  });

  it('keeps "</script" inside learner code from closing the script element', () => {
    expect(scriptSafe('"</script><b>"')).toBe('"<\\/script><b>"');
    expect(jsonForScript({ s: '</script>' })).not.toContain('</script>');
  });

  it('puts the bridge first in <head>, CSS in <head> and JS at the end of <body>', () => {
    const doc = buildWebDocument([
      { name: 'index.html', content: '<html><head><script>early()</script></head><body><p>Hi</p></body></html>' },
      { name: 'styles.css', content: 'p { color: red }' },
      { name: 'script.js', content: 'late()' },
    ], [], 'n1');
    expect(doc.indexOf('__nonce')).toBeLessThan(doc.indexOf('early()'));
    expect(doc.indexOf('p { color: red }')).toBeLessThan(doc.indexOf('</head>'));
    expect(doc.indexOf('late()')).toBeGreaterThan(doc.indexOf('<p>Hi</p>'));
    expect(doc.indexOf('late()')).toBeLessThan(doc.indexOf('</body>'));
  });

  it('builds a page even when the learner HTML has no <head> or <body>', () => {
    const doc = buildWebDocument([{ name: 'index.html', content: '<h1>Bare</h1>' }, { name: 'script.js', content: 'go()' }], null, 'n2');
    expect(doc.indexOf('__nonce')).toBeLessThan(doc.indexOf('<h1>Bare</h1>'));
    expect(doc.indexOf('go()')).toBeGreaterThan(doc.indexOf('<h1>Bare</h1>'));
  });

  it('registers React modules by their import path', () => {
    const doc = buildReactDocument([{ name: 'App.jsx', code: 'exports.default = 1;' }], '', null, 'n3', { react: 'r.js', reactDom: 'rd.js' });
    expect(doc).toContain('"./App": function (module, exports, require)');
    expect(doc).toContain('<script src="r.js"></script>');
    expect(doc).toContain('window.__load = req;');
  });

  it('merges saved files over the starter files', () => {
    const starter = [{ name: 'a.js', content: 'A' }, { name: 'b.js', content: 'B' }];
    expect(mergeFiles(starter, [{ name: 'b.js', content: 'mine' }, { name: 'x.js', content: 'ignored' }]))
      .toEqual([{ name: 'a.js', content: 'A' }, { name: 'b.js', content: 'mine' }]);
    expect(mergeFiles(starter, null)).toEqual(starter);
  });

  it('marks tests that never reported as failed', () => {
    const r = collectResults([{ name: 'a', code: '' }, { name: 'b', code: '' }], new Map([[0, { ok: true, message: '' }]]), 'Not run.');
    expect(r).toEqual([{ name: 'a', ok: true, message: '' }, { name: 'b', ok: false, message: 'Not run.' }]);
  });
});

describe('hands-on: JavaScript runner (real Web Worker)', () => {
  const tests = [
    { name: 'sum works', code: 'assertEqual(sum([1, 2, 3]), 6);' },
    { name: 'empty is 0', code: 'assertEqual(sum([]), 0);' },
  ];

  it('captures console output and runs the checks', async () => {
    const logs: LogLine[] = [];
    const code = buildScriptProgram(['function sum(a) { return a.reduce((x, y) => x + y, 0); }\nconsole.log("total", sum([1, 2]), { a: [1] });'], tests);
    const out = await runJavaScript(code, tests, { onLog: l => logs.push(l), graceMs: 0 });
    expect(out.error).toBeNull();
    expect(out.tests!.map(t => t.ok)).toEqual([true, true]);
    expect(logs[0]).toEqual({ level: 'log', text: 'total 3 { a: [1] }' });
  });

  it('reports failing checks with the expected and actual values', async () => {
    const code = buildScriptProgram(['function sum(a) { return 0; }'], tests);
    const out = await runJavaScript(code, tests, { onLog: () => {}, graceMs: 0 });
    expect(out.tests![0]).toEqual({ name: 'sum works', ok: false, message: 'expected 6, got 0' });
    expect(out.tests![1].ok).toBeTrue();
  });

  it('reports syntax errors and fails every check', async () => {
    const out = await runJavaScript(buildScriptProgram(['function (('], tests), tests, { onLog: () => {}, graceMs: 0 });
    expect(out.error).toContain('SyntaxError');
    expect(out.tests!.every(t => !t.ok)).toBeTrue();
  });

  it('stops an infinite loop at the time limit', async () => {
    const out = await runJavaScript('while (true) {}', null, { onLog: () => {}, timeoutMs: 400 });
    expect(out.timedOut).toBeTrue();
    expect(out.error).toContain('infinite loop');
  });

  it('cannot read the signed-in session (no localStorage in the worker)', async () => {
    const logs: LogLine[] = [];
    await runJavaScript('console.log(typeof localStorage, typeof document)', null, { onLog: l => logs.push(l), graceMs: 0 });
    expect(logs[0].text).toBe('undefined undefined');
  });
});

describe('hands-on: HTML preview (real sandboxed iframe)', () => {
  it('runs page checks in an opaque-origin iframe that cannot reach the app', async () => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    const logs: LogLine[] = [];
    const session = new PreviewSession(() => frame.contentWindow, l => logs.push(l));
    const tests = [
      { name: 'has h1', code: "assert(document.querySelector('h1'), 'no h1');" },
      { name: 'button toggles', code: "const b = document.querySelector('button'); b.click(); await tick(); assertEqual(b.textContent, 'On');" },
    ];
    frame.srcdoc = buildWebDocument([
      { name: 'index.html', content: '<html><head></head><body><h1>Hi</h1><button>Off</button></body></html>' },
      { name: 'script.js', content: "document.querySelector('button').onclick = e => e.target.textContent = 'On';\n"
        + "try { console.log(String(window.parent.localStorage)); } catch (e) { console.log('blocked'); }" },
    ], tests, session.nonce);
    document.body.appendChild(frame);
    try {
      const out = await session.wait(tests, 4000);
      expect(out.tests!.map(t => t.ok)).toEqual([true, true]);
      expect(logs.map(l => l.text)).toContain('blocked');
    } finally {
      frame.remove();
    }
  });
});
