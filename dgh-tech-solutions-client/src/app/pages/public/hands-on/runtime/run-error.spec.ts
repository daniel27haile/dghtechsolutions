import { LOCATION_LINE, parseRunError } from './run-error';

describe('parseRunError', () => {
  it('reads a Python traceback: type, message, the deepest line in your files and the code there', () => {
    const e = parseRunError(`Traceback (most recent call last):
  File "main.py", line 7, in <module>
    print(total([1, "2"]))
          ~~~~~^^^^^^^^^^
  File "main.py", line 2, in total
    return sum(xs)
TypeError: unsupported operand type(s) for +: 'int' and 'str'
`, 'Python', ['main.py']);
    expect(e.type).toBe('TypeError');
    expect(e.message).toBe("unsupported operand type(s) for +: 'int' and 'str'");
    expect(e.where).toEqual({ file: 'main.py', line: 2, fn: 'total' });
    expect(e.code).toBe('return sum(xs)');
    expect(e.explain).toContain('wrong type');
    expect(e.trace).toContain('line 7');
  });

  it('skips library frames when pointing at a line', () => {
    const e = parseRunError(`Traceback (most recent call last):
  File "main.py", line 4, in <module>
    df['nope']
  File "/lib/python3.12/site-packages/pandas/core/frame.py", line 4102, in __getitem__
    indexer = self.columns.get_loc(key)
KeyError: 'nope'`, 'Python', ['main.py']);
    expect(e.where?.line).toBe(4);
    expect(e.code).toBe("df['nope']");
  });

  it('reads a Python syntax error without a traceback header', () => {
    const e = parseRunError(`  File "main.py", line 3
    if x
        ^
SyntaxError: expected ':'`, 'Python');
    expect(e.type).toBe('SyntaxError');
    expect(e.where).toEqual({ file: 'main.py', line: 3, fn: undefined });
    expect(e.code).toBe('if x');
    expect(e.explain).toContain('not valid Python');
    expect(e.trace).toBeNull();
  });

  it('reads a JavaScript error, and leaves other messages as they are', () => {
    const js = parseRunError('ReferenceError: undefinedFn is not defined', 'JavaScript');
    expect(js.type).toBe('ReferenceError');
    expect(js.message).toBe('undefinedFn is not defined');
    expect(js.where).toBeNull();
    const plain = parseRunError('Your code ran for more than 5 seconds, so it was stopped.');
    expect(plain.type).toBe('');
    expect(plain.message).toContain('ran for more than 5 seconds');
  });

  it('finds a location at the start of a console line', () => {
    expect(LOCATION_LINE.exec('main.ts:3:7 Type \'string\' is not assignable')?.slice(1, 4)).toEqual(['main.ts', '3', '7']);
    expect(LOCATION_LINE.exec('main.py:2: DeprecationWarning: old')?.slice(1, 3)).toEqual(['main.py', '2']);
    expect(LOCATION_LINE.test('Hello: world')).toBeFalse();
  });
});
