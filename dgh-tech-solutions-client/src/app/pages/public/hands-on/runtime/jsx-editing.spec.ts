import { canStartElement, closingTagFor, isJsxFile, tagSnippet } from './jsx-editing';

describe('hands-on: JSX editing helpers', () => {
  it('only applies to .jsx and .tsx files', () => {
    expect(isJsxFile('/exercise/App.tsx')).toBeTrue();
    expect(isJsxFile('/exercise/App.jsx')).toBeTrue();
    expect(isJsxFile('/exercise/main.ts')).toBeFalse();
  });

  it('expands a tag name where an element can start', () => {
    expect(canStartElement('    ')).toBeTrue();
    expect(canStartElement('  return ')).toBeTrue();
    expect(canStartElement('  return (')).toBeTrue();
    expect(canStartElement('      <div>')).toBeTrue();
    expect(canStartElement('{open && ')).toBeTrue();
    expect(canStartElement('{done ? ')).toBeTrue();
    expect(canStartElement('{items.map(item => ')).toBeTrue();
  });

  it('does not expand names that are code, not elements', () => {
    expect(canStartElement('const ')).toBeFalse();
    expect(canStartElement('items.')).toBeFalse();
    expect(canStartElement("const s = '")).toBeFalse();
    expect(canStartElement('<p className="')).toBeFalse();
    expect(canStartElement('function ')).toBeFalse();
  });

  it('builds a snippet with the cursor between the tags, or a self-closing one', () => {
    expect(tagSnippet('h2')).toBe('<h2>$0</h2>');
    expect(tagSnippet('img')).toBe('<img $0/>');
  });

  it('closes an opening tag when its ">" is typed', () => {
    expect(closingTagFor('    <div>', '')).toBe('</div>');
    expect(closingTagFor('  return <section className="card" id={x}>', ';')).toBe('</section>');
    expect(closingTagFor('<Card title="Hi">', '')).toBe('</Card>');
    expect(closingTagFor('(<li key={item}>', ')')).toBe('</li>');
  });

  it('leaves everything else alone', () => {
    expect(closingTagFor('<br>', '')).toBeNull();
    expect(closingTagFor('<Card />', '')).toBeNull();
    expect(closingTagFor('const f = () =>', '')).toBeNull();
    expect(closingTagFor('const ref = useRef<HTMLInputElement>', '(null);')).toBeNull();
    expect(closingTagFor('function f(e: FormEvent<HTMLFormElement>', ') {')).toBeNull();
    expect(closingTagFor('<p title="a > b">', '')).toBe('</p>');
    expect(closingTagFor('<p title="a >', '')).toBeNull();
    expect(closingTagFor('<span>{count > 0 && <b>', '')).toBe('</b>');
    expect(closingTagFor('<div><span>', '')).toBe('</span>');
    expect(closingTagFor('<div>text</div>', '')).toBeNull();
    expect(closingTagFor('<div>', '</div>')).toBeNull();
    expect(closingTagFor('<button onClick={() => go()}>', '')).toBe('</button>');
  });
});
