import { canHighlight, highlight } from './highlight';
import { renderInstructions } from './instructions';

describe('hands-on: code highlighting', () => {
  it('colours SQL keywords, strings, numbers, functions and comments', () => {
    const html = highlight("SELECT COUNT(*) FROM employees WHERE salary > 80000 AND city = 'Denver'; -- big earners", 'sql');
    expect(html).toContain('<span class="hl-kw">SELECT</span>');
    expect(html).toContain('<span class="hl-fn">COUNT</span>');
    expect(html).toContain('<span class="hl-num">80000</span>');
    expect(html).toContain('<span class="hl-str">&#39;Denver&#39;</span>');
    expect(html).toContain('<span class="hl-com">-- big earners</span>');
    expect(html).toContain('employees');
  });

  it('colours Python keywords, strings, numbers, calls, classes, decorators and comments', () => {
    const html = highlight(
      '@functools.wraps(fn)\ndef greet(name="Ana"):\n    return f"Hi {name}"  # says hi\nclass Book:\n    pages = 300\nprint(greet())\nnote = """two\nlines"""',
      'python');
    expect(html).toContain('<span class="hl-attr">@functools.wraps</span>');
    expect(html).toContain('<span class="hl-kw">def</span>');
    expect(html).toContain('<span class="hl-fn">greet</span>');
    expect(html).toContain('<span class="hl-str">&quot;Ana&quot;</span>');
    expect(html).toContain('<span class="hl-str">f&quot;Hi {name}&quot;</span>');
    expect(html).toContain('<span class="hl-com"># says hi</span>');
    expect(html).toContain('<span class="hl-type">Book</span>');
    expect(html).toContain('<span class="hl-num">300</span>');
    expect(html).toContain('<span class="hl-fn">print</span>');
    expect(html).toContain('<span class="hl-str">&quot;&quot;&quot;two\nlines&quot;&quot;&quot;</span>');
    expect(canHighlight('py')).toBeTrue();
  });

  it('does not colour Python keywords inside names or a # inside strings', () => {
    const html = highlight('index = "#1"\nis_done = True', 'python');
    expect(html).not.toContain('<span class="hl-kw">in</span>');
    expect(html).not.toContain('<span class="hl-kw">is</span>');
    expect(html).toContain('<span class="hl-str">&quot;#1&quot;</span>');
    expect(html).toContain('<span class="hl-kw">True</span>');
  });

  it('does not colour keywords inside longer names', () => {
    const html = highlight('SELECT selected_total, order_id FROM orders', 'sql');
    expect(html).toContain('selected_total');
    expect(html).not.toContain('<span class="hl-kw">select</span>');
    expect(html).not.toContain('>order<');
  });

  it('colours JSX tags, props, hooks, components and keywords', () => {
    const html = highlight("const [count, setCount] = useState(0);\nreturn <Button label=\"Save\" onClick={() => setCount(count + 1)} />;", 'jsx');
    expect(html).toContain('<span class="hl-kw">const</span>');
    expect(html).toContain('<span class="hl-fn">useState</span>');
    expect(html).toContain('<span class="hl-tag">&lt;Button</span>');
    expect(html).toContain('<span class="hl-attr">label</span>');
    expect(html).toContain('<span class="hl-str">&quot;Save&quot;</span>');
    expect(html).toContain('<span class="hl-num">1</span>');
  });

  it('leaves JSX text plain, even capitalised words', () => {
    const html = highlight('<p>No items yet</p>\n<span style={{ color: 1 }}>New</span>', 'jsx');
    expect(html).toContain('&gt;No items yet<span class="hl-tag">&lt;/p</span>');
    expect(html).toContain('&gt;New<span class="hl-tag">&lt;/span</span>');
    expect(highlight('return <Card />;', 'jsx')).toContain('<span class="hl-tag">&lt;Card</span>');
  });

  it('colours HTML tags, attributes, values and comments, and leaves text plain', () => {
    const html = highlight('<!doctype html>\n<!-- note -->\n<a href="#main" class=\'skip\'>We\'ll skip</a>', 'html');
    expect(canHighlight('html')).toBeTrue();
    expect(html).toContain('<span class="hl-kw">&lt;!doctype html&gt;</span>');
    expect(html).toContain('<span class="hl-com">&lt;!-- note --&gt;</span>');
    expect(html).toContain('<span class="hl-tag">&lt;a</span> <span class="hl-attr">href</span>=<span class="hl-str">&quot;#main&quot;</span>');
    expect(html).toContain('<span class="hl-str">&#39;skip&#39;</span>');
    expect(html).toContain('&gt;We&#39;ll skip<span class="hl-tag">&lt;/a</span>');
  });

  it('escapes everything, so code can never become markup', () => {
    const html = highlight('const s = "<img src=x onerror=alert(1)>"; // </span><script>', 'js');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html.match(/<span/g)!.length).toBe(html.match(/<\/span>/g)!.length - 0);
  });

  it('leaves unknown languages uncoloured but escaped', () => {
    expect(canHighlight('cobol')).toBeFalse();
    expect(highlight('<b>x</b>', 'cobol')).toBe('&lt;b&gt;x&lt;/b&gt;');
  });

  it('colours HTTP methods, paths, status codes and field names, and leaves other words plain', () => {
    expect(highlight('POST /links { long_url } → 201 redirect', 'http')).toBe(
      '<span class="hl-kw">POST</span> <span class="hl-str">/links</span> { <span class="hl-attr">long_url</span> } → <span class="hl-num">201</span> redirect');
    expect(highlight('GET /{code}', 'http')).toBe('<span class="hl-kw">GET</span> <span class="hl-str">/{code}</span>');
  });
  it('renders a fence with a language as a highlighted block, and a plain fence as before', () => {
    expect(renderInstructions('```sql\nSELECT 1;\n```')).toBe('<pre class="hl-code"><code class="hl" data-lang="sql"><span class="hl-kw">SELECT</span> <span class="hl-num">1</span>;</code></pre>');
    expect(renderInstructions('```\nSELECT 1;\n```')).toBe('<pre><code>SELECT 1;</code></pre>');
  });
});
