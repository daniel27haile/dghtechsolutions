/** Python Advanced level, questions 26–50: events, architecture patterns, state, async services and larger features. */
import { py, question, test } from './build';
import type { PySpec } from './build';

const q = (s: PySpec) => question('Advanced', s);

export const advancedPart2 = [
  q({
    n: 26, title: 'Event emitter', slug: 'event-emitter', topic: 'patterns', minutes: 25,
    summary: 'Register, remove and fire named events, including one-time listeners.',
    question: 'Implement an event emitter class with on, off, once, and emit methods.',
    details: [
      '`on(event, fn)` adds a listener; `once(event, fn)` adds one that runs only the first time; `off(event, fn)` removes a listener (also one added with `once`)',
      '`emit(event, *args, **kwargs)` calls the event\'s listeners in the order added and returns `True` if there were any, else `False`',
      'Adding or removing listeners while an event is being emitted doesn\'t affect that emit',
    ],
    example: py`events = EventEmitter()
events.on("login", lambda user: print("Welcome", user))
events.emit("login", "Ana")   # Welcome Ana`,
    starter: py`class EventEmitter:
    def __init__(self):
        pass

    def on(self, event, fn):
        pass

    def once(self, event, fn):
        pass

    def off(self, event, fn):
        pass

    def emit(self, event, *args, **kwargs):
        return False`,
    solution: py`class EventEmitter:
    def __init__(self):
        self._listeners = {}

    def on(self, event, fn):
        self._listeners.setdefault(event, []).append((fn, False))

    def once(self, event, fn):
        self._listeners.setdefault(event, []).append((fn, True))

    def off(self, event, fn):
        self._listeners[event] = [(f, once) for f, once in self._listeners.get(event, []) if f is not fn]

    def emit(self, event, *args, **kwargs):
        listeners = list(self._listeners.get(event, []))
        if not listeners:
            return False
        for fn, once in listeners:
            if once:
                self.off(event, fn)
            fn(*args, **kwargs)
        return True`,
    tests: [
      test('Calls listeners in order with the arguments', py`e = EventEmitter()
log = []
e.on('login', lambda user: log.append('a ' + user))
e.on('login', lambda user, **kw: log.append('b ' + user + kw.get('suffix', '')))
_eq(e.emit('login', 'Ana'), True, 'emit() with listeners')
_eq(log, ['a Ana', 'b Ana'], 'calls')
_eq(e.emit('logout'), False, 'emit() with no listeners')`),
      test('off removes a listener', py`e = EventEmitter()
log = []
f = lambda: log.append('f')
e.on('x', f)
e.off('x', f)
e.emit('x')
_eq(log, [], 'after off')
e.off('never-added', f)`),
      test('once runs once and can be removed', py`e = EventEmitter()
log = []
e.once('x', lambda: log.append(1))
e.emit('x'); e.emit('x')
_eq(log, [1], 'once listener calls')
g = lambda: log.append(2)
e.once('y', g)
e.off('y', g)
e.emit('y')
_eq(log, [1], 'a once listener removed with off')`),
      test('Changes during emit apply to the next emit', py`e = EventEmitter()
log = []
def first():
    log.append('first')
    e.off('x', second)
    e.on('x', lambda: log.append('late'))
def second():
    log.append('second')
e.on('x', first)
e.on('x', second)
e.emit('x')
_eq(log, ['first', 'second'], 'the first emit')`),
    ],
    hints: ['Store listeners per event in a dictionary of lists, with a flag for "once".', 'Loop over a **copy** of the list in `emit`, so changes during the loop don\'t affect it.'],
  }),
  q({
    n: 27, title: 'Observable value', slug: 'observable', topic: 'patterns', minutes: 20,
    summary: 'A value that notifies subscribers, with subscriptions you can cancel.',
    question: 'Implement an observable class that supports subscribing, emitting values, and unsubscribing.',
    details: [
      '`Observable(initial=...)`: if an initial value is given, it is the current value',
      '`subscribe(fn)` returns a subscription with `unsubscribe()`; a new subscriber is called straight away with the current value, if there is one',
      '`emit(value)` sets the current value and calls every subscriber; `value` reads the current value; unsubscribing twice is harmless',
    ],
    example: py`temperature = Observable(20)
sub = temperature.subscribe(lambda t: print("Now", t))   # Now 20
temperature.emit(22)                                      # Now 22
sub.unsubscribe()`,
    starter: py`class Observable:
    def __init__(self, initial=None):
        self.value = initial

    def subscribe(self, fn):
        pass

    def emit(self, value):
        self.value = value`,
    solution: py`_NOTHING = object()


class Subscription:
    def __init__(self, observable, fn):
        self._observable = observable
        self._fn = fn

    def unsubscribe(self):
        if self._fn in self._observable._subscribers:
            self._observable._subscribers.remove(self._fn)


class Observable:
    def __init__(self, initial=_NOTHING):
        self._value = initial
        self._subscribers = []

    @property
    def value(self):
        return None if self._value is _NOTHING else self._value

    def subscribe(self, fn):
        self._subscribers.append(fn)
        if self._value is not _NOTHING:
            fn(self._value)
        return Subscription(self, fn)

    def emit(self, value):
        self._value = value
        for fn in list(self._subscribers):
            fn(value)`,
    tests: [
      test('Subscribers get the current value and new ones', py`o = Observable(20)
log = []
o.subscribe(log.append)
o.emit(22)
_eq(log, [20, 22], 'values received')
_eq(o.value, 22, 'value')`),
      test('No initial value: nothing sent on subscribe', py`o = Observable()
log = []
o.subscribe(log.append)
_eq(log, [], 'before any emit')
o.emit(None)
_eq(log, [None], 'None is a real value once emitted')`),
      test('unsubscribe stops updates', py`o = Observable(1)
a, b = [], []
sub = o.subscribe(a.append)
o.subscribe(b.append)
sub.unsubscribe()
sub.unsubscribe()
o.emit(2)
_eq((a, b), ([1], [1, 2]), '(a, b)')`),
    ],
    hints: ['Use a private marker object for "no value yet", so `None` can still be a real value.', 'A small `Subscription` class can remember the observable and the function it should remove.'],
  }),
  q({
    n: 28, title: 'Publish-subscribe by topic', slug: 'pubsub-topics', topic: 'patterns', minutes: 25,
    summary: 'Deliver messages to subscribers of a topic, with wildcards.',
    question: 'Implement a publish-subscribe system with topic-based subscriptions.',
    details: [
      '`subscribe(topic, fn)` returns a token; `unsubscribe(token)` removes that subscription; `publish(topic, message)` calls matching subscribers and returns how many were called',
      'Topics are dot-separated (`"orders.created"`); a `*` in a subscription matches exactly one part: `"orders.*"` matches `"orders.created"` but not `"orders"` or `"orders.eu.created"`',
      'Subscribers are called in the order they subscribed',
    ],
    example: py`bus = PubSub()
bus.subscribe("orders.*", lambda msg: print("order event:", msg))
print(bus.publish("orders.created", {"id": 7}))   # order event: {'id': 7}  then 1`,
    starter: py`class PubSub:
    def __init__(self):
        pass

    def subscribe(self, topic, fn):
        pass

    def unsubscribe(self, token):
        pass

    def publish(self, topic, message):
        return 0`,
    solution: py`import itertools


class PubSub:
    def __init__(self):
        self._subs = {}
        self._ids = itertools.count(1)

    def subscribe(self, topic, fn):
        token = next(self._ids)
        self._subs[token] = (topic.split("."), fn)
        return token

    def unsubscribe(self, token):
        self._subs.pop(token, None)

    @staticmethod
    def _matches(pattern, parts):
        return len(pattern) == len(parts) and all(p == "*" or p == part for p, part in zip(pattern, parts))

    def publish(self, topic, message):
        parts = topic.split(".")
        called = 0
        for pattern, fn in list(self._subs.values()):
            if self._matches(pattern, parts):
                fn(message)
                called += 1
        return called`,
    tests: [
      test('Delivers to exact topics', py`bus = PubSub()
log = []
bus.subscribe('orders.created', lambda m: log.append(('a', m)))
bus.subscribe('orders.paid', lambda m: log.append(('b', m)))
_eq(bus.publish('orders.created', 1), 1, 'subscribers called')
_eq(log, [('a', 1)], 'deliveries')
_eq(bus.publish('nobody.listens', 2), 0, 'no subscribers')`),
      test('Wildcards match one part', py`bus = PubSub()
log = []
bus.subscribe('orders.*', lambda m: log.append('any order ' + m))
bus.subscribe('*.created', lambda m: log.append('anything created ' + m))
bus.publish('orders.created', 'x')
bus.publish('orders', 'y')
bus.publish('orders.eu.created', 'z')
_eq(log, ['any order x', 'anything created x'], 'deliveries')`),
      test('unsubscribe by token', py`bus = PubSub()
log = []
t1 = bus.subscribe('a', lambda m: log.append(1))
t2 = bus.subscribe('a', lambda m: log.append(2))
assert t1 != t2, 'tokens must be different'
bus.unsubscribe(t1)
bus.unsubscribe(t1)
bus.publish('a', None)
_eq(log, [2], 'after unsubscribing the first')`),
    ],
    hints: ['Give every subscription a unique token (a counter works) and store it in a dictionary.', 'Split topics on "." and compare part by part; `*` matches any single part.'],
  }),
  q({
    n: 29, title: 'Middleware pipeline', slug: 'middleware-pipeline', topic: 'patterns', minutes: 25,
    summary: 'Chain functions that each decide whether to pass control on, like a web framework.',
    question: 'Implement a middleware pipeline in which each middleware can pass control to the next function.',
    details: [
      '`Pipeline()` with `use(middleware)` and `run(ctx)`; a middleware is `fn(ctx, next)`',
      'Calling `next()` runs the rest of the pipeline and then returns, so code after `next()` runs on the way back ("onion" order)',
      'A middleware that doesn\'t call `next()` stops the pipeline; calling `next()` twice raises `RuntimeError`; `run` returns `ctx`',
    ],
    example: py`app = Pipeline()
app.use(lambda ctx, next: (ctx["log"].append("auth"), next()))
app.use(lambda ctx, next: ctx["log"].append("handler"))
print(app.run({"log": []}))   # {'log': ['auth', 'handler']}`,
    starter: py`class Pipeline:
    def __init__(self):
        self.middlewares = []

    def use(self, middleware):
        self.middlewares.append(middleware)

    def run(self, ctx):
        for mw in self.middlewares:
            mw(ctx, lambda: None)
        return ctx`,
    solution: py`class Pipeline:
    def __init__(self):
        self.middlewares = []

    def use(self, middleware):
        self.middlewares.append(middleware)
        return self

    def run(self, ctx):
        def dispatch(i):
            if i >= len(self.middlewares):
                return
            called = False

            def next_():
                nonlocal called
                if called:
                    raise RuntimeError("next() called more than once")
                called = True
                dispatch(i + 1)

            self.middlewares[i](ctx, next_)

        dispatch(0)
        return ctx`,
    tests: [
      test('Runs in onion order', py`app = Pipeline()
def outer(ctx, next):
    ctx.append('outer in')
    next()
    ctx.append('outer out')
def inner(ctx, next):
    ctx.append('inner')
    next()
app.use(outer)
app.use(inner)
_eq(app.run([]), ['outer in', 'inner', 'outer out'], 'order')`),
      test('A middleware can stop the pipeline', py`app = Pipeline()
def guard(ctx, next):
    if not ctx.get('user'):
        ctx['status'] = 401
        return
    next()
def handler(ctx, next):
    ctx['status'] = 200
app.use(guard)
app.use(handler)
_eq(app.run({})['status'], 401, 'without a user')
_eq(app.run({'user': 'ana'})['status'], 200, 'with a user')`),
      test('next() twice is an error', py`app = Pipeline()
def twice(ctx, next):
    next()
    next()
app.use(twice)
try:
    app.run({})
except RuntimeError:
    pass
else:
    raise AssertionError('calling next() twice should raise RuntimeError')`),
    ],
    hints: ['Write a helper `dispatch(i)` that calls middleware i with a `next` that calls `dispatch(i + 1)`.', 'Each `next` remembers whether it was already called.'],
  }),
  q({
    n: 30, title: 'Router with parameters', slug: 'router', topic: 'patterns', minutes: 25,
    summary: 'Match URL paths to handlers and pull out values like a user id.',
    question: 'Implement a routing system that maps URL paths to handlers and supports route parameters.',
    details: [
      '`Router()` with `add(pattern, handler)` and `handle(path)`; patterns use `:name` for a parameter: `"/users/:id/posts/:post_id"`',
      '`handle` calls the first matching handler with a dictionary of parameters and returns its result, or returns `"404 Not Found"`',
      'Ignore a trailing slash and anything after `?` in the path; a parameter matches one non-empty part',
    ],
    example: py`router = Router()
router.add("/users/:id", lambda params: f"User {params['id']}")
print(router.handle("/users/42?tab=posts"))   # User 42`,
    starter: py`class Router:
    def __init__(self):
        self.routes = {}

    def add(self, pattern, handler):
        self.routes[pattern] = handler

    def handle(self, path):
        handler = self.routes.get(path)
        return handler({}) if handler else "404 Not Found"`,
    solution: py`class Router:
    def __init__(self):
        self.routes = []

    @staticmethod
    def _parts(path):
        path = path.split("?", 1)[0]
        return [p for p in path.strip("/").split("/") if p != ""]

    def add(self, pattern, handler):
        self.routes.append((self._parts(pattern), handler))

    def handle(self, path):
        parts = self._parts(path)
        for pattern, handler in self.routes:
            if len(pattern) != len(parts):
                continue
            params = {}
            for p, actual in zip(pattern, parts):
                if p.startswith(":"):
                    params[p[1:]] = actual
                elif p != actual:
                    break
            else:
                return handler(params)
        return "404 Not Found"`,
    tests: [
      test('Static and parameter routes', py`r = Router()
r.add('/', lambda p: 'home')
r.add('/users/:id', lambda p: 'user ' + p['id'])
r.add('/users/:id/posts/:post_id', lambda p: p['id'] + '/' + p['post_id'])
_eq(r.handle('/'), 'home', '/')
_eq(r.handle('/users/42'), 'user 42', '/users/42')
_eq(r.handle('/users/7/posts/99'), '7/99', '/users/7/posts/99')`),
      test('Trailing slashes and query strings', py`r = Router()
r.add('/users/:id', lambda p: 'user ' + p['id'])
_eq(r.handle('/users/42/'), 'user 42', 'trailing slash')
_eq(r.handle('/users/42?tab=posts'), 'user 42', 'query string')`),
      test('First match wins, 404 otherwise', py`r = Router()
r.add('/users/me', lambda p: 'my profile')
r.add('/users/:id', lambda p: 'user ' + p['id'])
_eq(r.handle('/users/me'), 'my profile', 'the route added first')
_eq(r.handle('/users'), '404 Not Found', 'missing parameter')
_eq(r.handle('/users/1/extra'), '404 Not Found', 'too many parts')`),
    ],
    hints: ['Split patterns and paths into parts on "/" and compare them part by part.', 'Parts starting with ":" capture the matching part into the params dictionary.'],
  }),
  q({
    n: 31, title: 'Render a virtual tree', slug: 'virtual-tree-render', topic: 'patterns', minutes: 25,
    summary: 'Describe a page as nested data, then turn it into safe HTML.',
    question: 'Define a virtual tree-node format and write a function that renders it as nested text or HTML.',
    details: [
      '`h(tag, props=None, *children)` returns a node: `{"tag": tag, "props": props or {}, "children": [...]}`; children are nodes or text (strings or numbers)',
      '`render(node)` returns HTML: attributes in the order given, `True` as a bare attribute (`disabled`), `False`/`None` left out',
      'Escape text and attribute values (`<`, `>`, `&`, `"`), and don\'t close void tags (`br`, `img`, `input`, `hr`)',
    ],
    example: py`page = h("ul", {"class": "list"}, h("li", None, "Tea & cake"), h("li", None, h("input", {"disabled": True})))
print(render(page))
# <ul class="list"><li>Tea &amp; cake</li><li><input disabled></li></ul>`,
    starter: py`def h(tag, props=None, *children):
    return {"tag": tag, "props": props or {}, "children": list(children)}


def render(node):
    return ""`,
    solution: py`import html

VOID = {"br", "img", "input", "hr", "meta", "link"}


def h(tag, props=None, *children):
    return {"tag": tag, "props": props or {}, "children": list(children)}


def render(node):
    if not isinstance(node, dict):
        return html.escape(str(node), quote=False)
    attrs = ""
    for name, value in node["props"].items():
        if value is True:
            attrs += f" {name}"
        elif value is not False and value is not None:
            attrs += f' {name}="{html.escape(str(value), quote=True)}"'
    tag = node["tag"]
    if tag in VOID:
        return f"<{tag}{attrs}>"
    inner = "".join(render(child) for child in node["children"])
    return f"<{tag}{attrs}>{inner}</{tag}>"`,
    tests: [
      test('Renders nested nodes and attributes', py`page = h('ul', {'class': 'list', 'id': 'x'}, h('li', None, 'One'), h('li', None, 2))
_eq(render(page), '<ul class="list" id="x"><li>One</li><li>2</li></ul>', 'render(page)')
_eq(h('p'), {'tag': 'p', 'props': {}, 'children': []}, 'h("p")')`),
      test('Boolean attributes and void tags', py`_eq(render(h('input', {'type': 'checkbox', 'checked': True, 'disabled': False, 'title': None})), '<input type="checkbox" checked>', 'input')
_eq(render(h('p', None, 'a', h('br'), 'b')), '<p>a<br>b</p>', 'br')`),
      test('Escapes text and attributes', py`out = render(h('a', {'title': 'say "hi" <now>'}, '<script>alert(1)</script> & co'))
assert '<script>' not in out, 'text must be escaped: ' + out
_eq(out, '<a title="say &quot;hi&quot; &lt;now&gt;">&lt;script&gt;alert(1)&lt;/script&gt; &amp; co</a>', 'escaped output')`),
    ],
    hints: ['`render` calls itself for every child; text children are escaped with `html.escape`.', 'Build the attribute string first, then decide between a void tag and an opening + closing pair.'],
  }),
  q({
    n: 32, title: 'Diff two virtual trees', slug: 'virtual-tree-diff', topic: 'patterns', minutes: 35,
    summary: 'Find exactly what changed between two trees, the core of a virtual DOM.',
    question: 'Implement a basic virtual tree diff that identifies added, removed, and changed nodes.',
    details: [
      'Nodes use the format from question 31: `{"tag", "props", "children"}`, or text',
      '`diff(old, new)` returns a list of changes; a path is a tuple of child indexes from the root (`()` is the root):',
      '`("replace", path, new_node)` when the tag or the text differs; `("props", path, {name: new_value})` for changed or added props, with `None` for removed ones; `("add", path, node)` and `("remove", path, node)` for children only in one tree (children are compared by position)',
      'Report changes in tree order (a parent before its children, children from first to last); identical trees give `[]`',
    ],
    example: py`old = h("ul", None, h("li", None, "a"), h("li", None, "b"))
new = h("ul", {"class": "x"}, h("li", None, "a"))
print(diff(old, new))
# [('props', (), {'class': 'x'}), ('remove', (1,), {...li b...})]`,
    starter: py`def h(tag, props=None, *children):
    return {"tag": tag, "props": props or {}, "children": list(children)}


def diff(old, new, path=()):
    return []`,
    solution: py`def h(tag, props=None, *children):
    return {"tag": tag, "props": props or {}, "children": list(children)}


def diff(old, new, path=()):
    if not isinstance(old, dict) or not isinstance(new, dict):
        return [] if old == new and type(old) is type(new) else [("replace", path, new)]
    if old["tag"] != new["tag"]:
        return [("replace", path, new)]
    changes = []
    props = {}
    for name, value in new["props"].items():
        if old["props"].get(name, object()) != value:
            props[name] = value
    for name in old["props"]:
        if name not in new["props"]:
            props[name] = None
    if props:
        changes.append(("props", path, props))
    old_kids, new_kids = old["children"], new["children"]
    for i in range(max(len(old_kids), len(new_kids))):
        child_path = path + (i,)
        if i >= len(old_kids):
            changes.append(("add", child_path, new_kids[i]))
        elif i >= len(new_kids):
            changes.append(("remove", child_path, old_kids[i]))
        else:
            changes.extend(diff(old_kids[i], new_kids[i], child_path))
    return changes`,
    tests: [
      test('Identical trees', py`t = h('div', {'id': 'a'}, h('p', None, 'hi'))
_eq(diff(t, h('div', {'id': 'a'}, h('p', None, 'hi'))), [], 'no changes')`),
      test('Props, added and removed children', py`b = h('li', None, 'b')
old = h('ul', {'id': 'u', 'hidden': True}, h('li', None, 'a'), b)
new = h('ul', {'id': 'v', 'class': 'x'}, h('li', None, 'a'))
_eq(diff(old, new), [('props', (), {'id': 'v', 'class': 'x', 'hidden': None}), ('remove', (1,), b)], 'changes')
c = h('li', None, 'c')
_eq(diff(new, h('ul', {'id': 'v', 'class': 'x'}, h('li', None, 'a'), c)), [('add', (1,), c)], 'an added child')`),
      test('Replaced nodes and text deep in the tree', py`old = h('div', None, h('p', None, 'one'), h('section', None, h('span', None, 'x')))
em = h('em', None, 'x')
new = h('div', None, h('p', None, 'two'), h('section', None, em))
_eq(diff(old, new), [('replace', (0, 0), 'two'), ('replace', (1, 0), em)], 'changes')`),
    ],
    hints: ['Compare tags first: a different tag replaces the whole node.', 'Then compare props, then walk the children by index, recursing with `path + (i,)`.'],
  }),
  q({
    n: 33, title: 'Component with state', slug: 'component-state', topic: 'patterns', minutes: 25,
    summary: 'A base class that re-renders when its state or props change, like a UI component.',
    question: 'Implement a component class with state, properties, and a method to render updates.',
    details: [
      '`Component(**props)` stores `props` (a dictionary) and `state` (starts `{}`); subclasses implement `render()` and return text',
      '`mount()` renders once and stores the result in `output`; `set_state(**changes)` merges into state and re-renders; `set_props(**changes)` does the same for props',
      'If an update changes nothing, don\'t re-render; `render_count` counts renders; calling `render()` on the base class raises `NotImplementedError`',
    ],
    example: py`class Counter(Component):
    def render(self):
        return f"{self.props['label']}: {self.state.get('count', 0)}"

c = Counter(label="Clicks")
c.mount()
c.set_state(count=1)
print(c.output)   # Clicks: 1`,
    starter: py`class Component:
    def __init__(self, **props):
        self.props = props
        self.state = {}

    def render(self):
        return ""`,
    solution: py`class Component:
    def __init__(self, **props):
        self.props = dict(props)
        self.state = {}
        self.output = None
        self.render_count = 0
        self._mounted = False

    def render(self):
        raise NotImplementedError("Subclasses must implement render()")

    def _update(self):
        self.output = self.render()
        self.render_count += 1

    def mount(self):
        self._mounted = True
        self._update()
        return self.output

    def _merge(self, target, changes):
        if all(k in target and target[k] == v for k, v in changes.items()):
            return
        target.update(changes)
        if self._mounted:
            self._update()

    def set_state(self, **changes):
        self._merge(self.state, changes)

    def set_props(self, **changes):
        self._merge(self.props, changes)`,
    tests: [
      test('Renders on mount and on state changes', py`class Counter(Component):
    def render(self):
        return self.props['label'] + ': ' + str(self.state.get('count', 0))
c = Counter(label='Clicks')
c.mount()
_eq(c.output, 'Clicks: 0', 'after mount')
c.set_state(count=1)
_eq(c.output, 'Clicks: 1', 'after set_state')
c.set_props(label='Taps')
_eq(c.output, 'Taps: 1', 'after set_props')
_eq(c.render_count, 3, 'render_count')`),
      test('No re-render when nothing changes', py`class Box(Component):
    def render(self):
        return str(self.state)
b = Box()
b.mount()
b.set_state(open=True)
b.set_state(open=True)
b.set_props()
_eq(b.render_count, 2, 'render_count')`),
      test('Merges state and needs render()', py`class S(Component):
    def render(self):
        return str(sorted(self.state.items()))
s = S()
s.mount()
s.set_state(a=1)
s.set_state(b=2)
_eq(s.state, {'a': 1, 'b': 2}, 'merged state')
try:
    Component().render()
except NotImplementedError:
    pass
else:
    raise AssertionError('Component().render() should raise NotImplementedError')`),
    ],
    hints: ['Put the shared "merge, compare, re-render" logic in one helper used by both `set_state` and `set_props`.', 'Compare before updating: if every changed key already has that value, skip the render.'],
  }),
  q({
    n: 34, title: 'State store', slug: 'state-store', topic: 'state', minutes: 25,
    summary: 'One place for app state, changed only by actions through a reducer.',
    question: 'Implement a small state store with get_state, dispatch, subscribe, and reducer support.',
    details: [
      '`Store(reducer, initial_state)`; `get_state()` returns the current state',
      '`dispatch(action)` sets the state to `reducer(state, action)` and calls every listener with the new state, unless the reducer returned the **same object** (nothing changed)',
      '`subscribe(listener)` returns a function that unsubscribes',
    ],
    example: py`def counter(state, action):
    if action["type"] == "add":
        return {**state, "count": state["count"] + action["by"]}
    return state

store = Store(counter, {"count": 0})
store.subscribe(lambda s: print("count is", s["count"]))
store.dispatch({"type": "add", "by": 2})   # count is 2`,
    starter: py`class Store:
    def __init__(self, reducer, initial_state):
        self.state = initial_state

    def get_state(self):
        return self.state

    def dispatch(self, action):
        pass

    def subscribe(self, listener):
        return lambda: None`,
    solution: py`class Store:
    def __init__(self, reducer, initial_state):
        self._reducer = reducer
        self._state = initial_state
        self._listeners = []

    def get_state(self):
        return self._state

    def dispatch(self, action):
        new_state = self._reducer(self._state, action)
        if new_state is self._state:
            return
        self._state = new_state
        for listener in list(self._listeners):
            listener(new_state)

    def subscribe(self, listener):
        self._listeners.append(listener)

        def unsubscribe():
            if listener in self._listeners:
                self._listeners.remove(listener)

        return unsubscribe`,
    tests: [
      test('Dispatch runs the reducer', py`def counter(state, action):
    if action['type'] == 'add':
        return {**state, 'count': state['count'] + action['by']}
    return state
s = Store(counter, {'count': 0})
s.dispatch({'type': 'add', 'by': 2})
s.dispatch({'type': 'add', 'by': 3})
_eq(s.get_state(), {'count': 5}, 'state')`),
      test('Listeners hear changes only', py`def reducer(state, action):
    return state + 1 if action == 'inc' else state
s = Store(reducer, 0)
heard = []
s.subscribe(heard.append)
s.dispatch('inc')
s.dispatch('unknown')
_eq(heard, [1], 'listener calls')`),
      test('Unsubscribe', py`s = Store(lambda st, a: st + 1, 0)
heard = []
unsubscribe = s.subscribe(heard.append)
s.dispatch(None)
unsubscribe()
unsubscribe()
s.dispatch(None)
_eq(heard, [1], 'listener calls')`),
    ],
    hints: ['Compare with `is`: a reducer that returns the same object means "no change".', '`subscribe` can return an inner function that removes the listener.'],
  }),
  q({
    n: 35, title: 'Undo and redo', slug: 'undo-redo', topic: 'state', minutes: 25,
    summary: 'Keep past and future states so users can step back and forward.',
    question: 'Add undo and redo functionality to a state store.',
    details: [
      '`UndoableStore(reducer, initial_state, limit=100)` with `get_state()` and `dispatch(action)` (actions that don\'t change the state aren\'t recorded)',
      '`undo()` and `redo()` move through history and return `True`, or `False` when there\'s nothing to undo/redo; `can_undo()` / `can_redo()`',
      'A new change after an undo clears the redo history; keep at most `limit` past states',
    ],
    example: py`store = UndoableStore(lambda text, action: text + action, "")
store.dispatch("a"); store.dispatch("b")
store.undo()
print(store.get_state())   # a
store.redo()
print(store.get_state())   # ab`,
    starter: py`class UndoableStore:
    def __init__(self, reducer, initial_state, limit=100):
        self.reducer = reducer
        self.state = initial_state

    def get_state(self):
        return self.state

    def dispatch(self, action):
        self.state = self.reducer(self.state, action)

    def undo(self):
        return False

    def redo(self):
        return False`,
    solution: py`class UndoableStore:
    def __init__(self, reducer, initial_state, limit=100):
        self._reducer = reducer
        self._state = initial_state
        self._past = []
        self._future = []
        self._limit = limit

    def get_state(self):
        return self._state

    def dispatch(self, action):
        new_state = self._reducer(self._state, action)
        if new_state == self._state:
            return
        self._past.append(self._state)
        if len(self._past) > self._limit:
            self._past.pop(0)
        self._future.clear()
        self._state = new_state

    def can_undo(self):
        return bool(self._past)

    def can_redo(self):
        return bool(self._future)

    def undo(self):
        if not self._past:
            return False
        self._future.append(self._state)
        self._state = self._past.pop()
        return True

    def redo(self):
        if not self._future:
            return False
        self._past.append(self._state)
        self._state = self._future.pop()
        return True`,
    tests: [
      test('Undo and redo step through history', py`s = UndoableStore(lambda t, a: t + a, '')
for ch in 'abc':
    s.dispatch(ch)
_eq((s.undo(), s.get_state()), (True, 'ab'), 'undo once')
s.undo()
_eq(s.get_state(), 'a', 'undo twice')
_eq((s.redo(), s.get_state()), (True, 'ab'), 'redo')
_eq((s.can_undo(), s.can_redo()), (True, True), '(can_undo, can_redo)')`),
      test('Nothing to undo or redo', py`s = UndoableStore(lambda t, a: t + a, 'x')
_eq((s.undo(), s.redo(), s.get_state()), (False, False, 'x'), 'fresh store')
s.dispatch('')
_eq(s.can_undo(), False, 'an action that changes nothing isn\'t recorded')`),
      test('A new change clears redo', py`s = UndoableStore(lambda t, a: t + a, '')
s.dispatch('a'); s.dispatch('b')
s.undo()
s.dispatch('c')
_eq((s.get_state(), s.can_redo()), ('ac', False), 'after a new change')`),
      test('History limit', py`s = UndoableStore(lambda n, a: n + a, 0, limit=3)
for _ in range(10):
    s.dispatch(1)
undos = 0
while s.undo():
    undos += 1
_eq((undos, s.get_state()), (3, 7), '(undo steps, state after undoing all)')`),
    ],
    hints: ['Keep two stacks: `past` and `future`. Undo moves the current state to `future`; redo moves it back.', 'Any new change clears `future`.'],
  }),
  q({
    n: 36, title: 'Form state manager', slug: 'form-state', topic: 'state', minutes: 30,
    summary: 'Track values, touched fields and errors the way form libraries do.',
    question: 'Implement a form-state manager that tracks values, errors, touched fields, and validation.',
    details: [
      '`FormState(initial, validators)`: `initial` maps field → starting value; `validators` maps field → `fn(value, values)` returning an error message or `None`',
      '`set_value(field, value)` updates `values`; `touch(field)` marks a field touched (like leaving it); `errors` shows errors **only for touched fields**',
      '`is_valid` is `True` when no field has an error (touched or not); `submit()` touches every field and returns the values if valid, else `None`; `reset()` restores the initial values and clears touched',
    ],
    example: py`form = FormState({"email": "", "password": ""}, {
    "email": lambda v, values: None if "@" in v else "Enter an email",
})
form.touch("email")
print(form.errors)   # {'email': 'Enter an email'}`,
    starter: py`class FormState:
    def __init__(self, initial, validators):
        self.values = dict(initial)

    def set_value(self, field, value):
        self.values[field] = value

    def touch(self, field):
        pass

    @property
    def errors(self):
        return {}`,
    solution: py`class FormState:
    def __init__(self, initial, validators):
        self._initial = dict(initial)
        self._validators = validators
        self.values = dict(initial)
        self.touched = set()

    def set_value(self, field, value):
        if field not in self.values:
            raise KeyError(field)
        self.values[field] = value

    def touch(self, field):
        self.touched.add(field)

    def _all_errors(self):
        errors = {}
        for field, check in self._validators.items():
            message = check(self.values.get(field), self.values)
            if message:
                errors[field] = message
        return errors

    @property
    def errors(self):
        return {f: m for f, m in self._all_errors().items() if f in self.touched}

    @property
    def is_valid(self):
        return not self._all_errors()

    def submit(self):
        self.touched.update(self.values)
        return dict(self.values) if self.is_valid else None

    def reset(self):
        self.values = dict(self._initial)
        self.touched.clear()`,
    tests: [
      test('Errors appear only for touched fields', py`f = FormState({'email': '', 'name': ''}, {
    'email': lambda v, vals: None if '@' in v else 'Enter an email',
    'name': lambda v, vals: None if v else 'Required',
})
_eq(f.errors, {}, 'before touching')
_eq(f.is_valid, False, 'is_valid with empty fields')
f.touch('email')
_eq(f.errors, {'email': 'Enter an email'}, 'after touching email')
f.set_value('email', 'a@b.co')
_eq(f.errors, {}, 'after fixing email')`),
      test('Validators can compare fields', py`f = FormState({'password': 'abc', 'confirm': 'abd'}, {
    'confirm': lambda v, vals: None if v == vals['password'] else 'Passwords must match',
})
f.touch('confirm')
_eq(f.errors, {'confirm': 'Passwords must match'}, 'mismatch')
f.set_value('confirm', 'abc')
_eq(f.is_valid, True, 'after matching')`),
      test('submit and reset', py`f = FormState({'name': ''}, {'name': lambda v, vals: None if v else 'Required'})
_eq(f.submit(), None, 'submit with an error')
_eq(f.errors, {'name': 'Required'}, 'submit touches every field')
f.set_value('name', 'Ana')
_eq(f.submit(), {'name': 'Ana'}, 'valid submit')
f.reset()
_eq((f.values, f.errors), ({'name': ''}, {}), 'after reset')`),
    ],
    hints: ['Compute all errors in one helper, then filter by the set of touched fields for `errors`.', 'Pass the whole `values` dictionary to each validator so rules like "passwords match" work.'],
  }),
  q({
    n: 37, title: 'API response cache', slug: 'api-cache', topic: 'async-services', minutes: 25,
    summary: 'Cache responses with an expiry time and invalidate them on demand.',
    question: 'Implement a client-side cache for API responses with expiration and invalidation.',
    details: [
      '`ApiCache(fetch, ttl, clock=time.monotonic)`; `fetch(url)` is async',
      '`async def get(url)` returns the cached response if it is younger than `ttl` seconds, otherwise fetches, stores and returns it; failed fetches aren\'t cached',
      '`invalidate(url)` drops one entry, `invalidate_prefix(prefix)` drops every URL starting with it, `clear()` drops everything',
    ],
    example: py`cache = ApiCache(fetch, ttl=60)
await cache.get("/users/1")   # fetches
await cache.get("/users/1")   # from the cache
cache.invalidate_prefix("/users")`,
    starter: py`import time


class ApiCache:
    def __init__(self, fetch, ttl, clock=time.monotonic):
        self.fetch = fetch

    async def get(self, url):
        return await self.fetch(url)`,
    solution: py`import time


class ApiCache:
    def __init__(self, fetch, ttl, clock=time.monotonic):
        self._fetch = fetch
        self._ttl = ttl
        self._clock = clock
        self._entries = {}

    async def get(self, url):
        entry = self._entries.get(url)
        if entry is not None and self._clock() - entry[0] < self._ttl:
            return entry[1]
        value = await self._fetch(url)
        self._entries[url] = (self._clock(), value)
        return value

    def invalidate(self, url):
        self._entries.pop(url, None)

    def invalidate_prefix(self, prefix):
        for url in [u for u in self._entries if u.startswith(prefix)]:
            del self._entries[url]

    def clear(self):
        self._entries.clear()`,
    tests: [
      test('Caches until the entry expires', py`now = [0.0]
calls = []
async def fetch(url):
    calls.append(url)
    return url + ' v' + str(len(calls))
c = ApiCache(fetch, ttl=10, clock=lambda: now[0])
_eq(await c.get('/a'), '/a v1', 'first get')
now[0] = 9.9
_eq(await c.get('/a'), '/a v1', 'within ttl')
now[0] = 10.0
_eq(await c.get('/a'), '/a v2', 'after ttl')
_eq(calls, ['/a', '/a'], 'fetches')`),
      test('Invalidate one, by prefix, or all', py`calls = []
async def fetch(url):
    calls.append(url)
    return url
c = ApiCache(fetch, ttl=100, clock=lambda: 0)
for u in ('/users/1', '/users/2', '/posts/1'):
    await c.get(u)
c.invalidate('/users/1')
c.invalidate_prefix('/users')
await c.get('/users/1'); await c.get('/users/2'); await c.get('/posts/1')
_eq(calls, ['/users/1', '/users/2', '/posts/1', '/users/1', '/users/2'], 'fetches after invalidating users')
c.clear()
await c.get('/posts/1')
_eq(calls[-1], '/posts/1', 'fetched again after clear()')`),
      test('Failures aren\'t cached', py`attempts = []
async def flaky(url):
    attempts.append(url)
    if len(attempts) == 1:
        raise ConnectionError('down')
    return 'ok'
c = ApiCache(flaky, ttl=100, clock=lambda: 0)
try:
    await c.get('/x')
except ConnectionError:
    pass
_eq(await c.get('/x'), 'ok', 'second attempt fetches again')`),
    ],
    hints: ['Store `(time_stored, value)` per URL and compare `clock() - time_stored` with `ttl`.', 'Only store after `await self._fetch(url)` succeeds.'],
  }),
  q({
    n: 38, title: 'API client with token refresh', slug: 'api-client-refresh', topic: 'async-services', minutes: 35,
    summary: 'Attach auth headers, refresh an expired token once, and retry.',
    question: 'Implement an API client that adds authentication headers, handles token refresh, and retries a request once after refresh.',
    details: [
      '`ApiClient(transport, token, refresh)`: `transport(method, url, headers)` is async and returns a response with `.status`; `refresh()` is async and returns a new token',
      '`async def request(method, url)` sends `{"Authorization": "Bearer <token>"}`; on status 401 it refreshes the token and retries **once**; a second 401 raises `PermissionError`',
      'If several requests get 401 at the same time, they share **one** refresh',
    ],
    example: py`client = ApiClient(transport, token="old", refresh=get_new_token)
response = await client.request("GET", "/me")   # refreshes and retries if "old" expired`,
    starter: py`class ApiClient:
    def __init__(self, transport, token, refresh):
        self.transport = transport
        self.token = token
        self.refresh = refresh

    async def request(self, method, url):
        return await self.transport(method, url, {})`,
    solution: py`import asyncio


class ApiClient:
    def __init__(self, transport, token, refresh):
        self._transport = transport
        self.token = token
        self._refresh = refresh
        self._refreshing = None

    def _headers(self):
        return {"Authorization": f"Bearer {self.token}"}

    async def _refresh_token(self, failed_token):
        if self.token != failed_token:
            return  # another request already refreshed it
        if self._refreshing is None:
            async def do_refresh():
                try:
                    self.token = await self._refresh()
                finally:
                    self._refreshing = None
            self._refreshing = asyncio.ensure_future(do_refresh())
        await self._refreshing

    async def request(self, method, url):
        used = self.token
        response = await self._transport(method, url, self._headers())
        if response.status != 401:
            return response
        await self._refresh_token(used)
        response = await self._transport(method, url, self._headers())
        if response.status == 401:
            raise PermissionError(f"Unauthorized: {method} {url}")
        return response`,
    tests: [
      test('Sends the token', py`class R:
    def __init__(self, status): self.status = status
sent = []
async def transport(method, url, headers):
    sent.append((method, url, headers.get('Authorization')))
    return R(200)
async def refresh():
    raise AssertionError('no refresh needed')
c = ApiClient(transport, 'abc', refresh)
r = await c.request('GET', '/me')
_eq(r.status, 200, 'status')
_eq(sent, [('GET', '/me', 'Bearer abc')], 'requests sent')`),
      test('Refreshes once on 401 and retries', py`class R:
    def __init__(self, status): self.status = status
sent = []
async def transport(method, url, headers):
    sent.append(headers['Authorization'])
    return R(401 if headers['Authorization'] == 'Bearer old' else 200)
async def refresh():
    return 'new'
c = ApiClient(transport, 'old', refresh)
_eq((await c.request('GET', '/me')).status, 200, 'status after retry')
_eq(sent, ['Bearer old', 'Bearer new'], 'tokens used')
_eq(c.token, 'new', 'stored token')`),
      test('A second 401 raises PermissionError', py`class R:
    status = 401
refreshes = []
async def transport(method, url, headers):
    return R()
async def refresh():
    refreshes.append(1)
    return 'still-bad'
c = ApiClient(transport, 'old', refresh)
try:
    await c.request('GET', '/me')
except PermissionError:
    pass
else:
    raise AssertionError('a 401 after refreshing should raise PermissionError')
_eq(len(refreshes), 1, 'refreshes (retry only once)')`),
      test('Concurrent 401s share one refresh', py`import asyncio
class R:
    def __init__(self, status): self.status = status
refreshes = []
async def transport(method, url, headers):
    await asyncio.sleep(0.01)
    return R(401 if headers['Authorization'] == 'Bearer old' else 200)
async def refresh():
    refreshes.append(1)
    await asyncio.sleep(0.03)
    return 'new'
c = ApiClient(transport, 'old', refresh)
results = await asyncio.gather(*(c.request('GET', '/item/' + str(i)) for i in range(3)))
_eq([r.status for r in results], [200, 200, 200], 'statuses')
_eq(len(refreshes), 1, 'refresh calls')`),
    ],
    hints: ['Remember which token a request used; if `self.token` already changed when it gets 401, another request refreshed it.', 'Keep the running refresh as a task in `self._refreshing` so other requests can await the same one.'],
  }),
  q({
    n: 39, title: 'Deduplicate in-flight requests', slug: 'request-dedup', topic: 'async-services', minutes: 20,
    summary: 'Identical requests running at the same time share one network call.',
    question: 'Implement request deduplication so identical in-flight API requests share one result.',
    details: [
      '`Deduper(fetch)` with `async def get(key)`; `fetch(key)` is async',
      'While a fetch for `key` is running, more `get(key)` calls await **the same** fetch and get the same result (or the same exception)',
      'Once it finishes, the next `get(key)` fetches again (this is not a cache)',
    ],
    example: py`dedupe = Deduper(fetch_user)
a, b = await asyncio.gather(dedupe.get(1), dedupe.get(1))   # one fetch, two results`,
    starter: py`class Deduper:
    def __init__(self, fetch):
        self.fetch = fetch

    async def get(self, key):
        return await self.fetch(key)`,
    solution: py`import asyncio


class Deduper:
    def __init__(self, fetch):
        self._fetch = fetch
        self._in_flight = {}

    async def get(self, key):
        task = self._in_flight.get(key)
        if task is None:
            task = asyncio.ensure_future(self._fetch(key))
            self._in_flight[key] = task
            task.add_done_callback(lambda _t: self._in_flight.pop(key, None))
        return await asyncio.shield(task)`,
    tests: [
      test('Concurrent identical requests share one fetch', py`import asyncio
calls = []
async def fetch(key):
    calls.append(key)
    await asyncio.sleep(0.03)
    return {'id': key}
d = Deduper(fetch)
a, b, c = await asyncio.gather(d.get(1), d.get(1), d.get(2))
_eq(calls, [1, 2], 'fetches')
assert a is b, 'both callers should get the very same result object'
_eq(c, {'id': 2}, 'different key')`),
      test('Fetches again after finishing', py`import asyncio
calls = []
async def fetch(key):
    calls.append(key)
    return key
d = Deduper(fetch)
await d.get('x')
await d.get('x')
_eq(calls, ['x', 'x'], 'fetches for two separate calls')`),
      test('Errors are shared, then cleared', py`import asyncio
calls = []
async def fetch(key):
    calls.append(key)
    await asyncio.sleep(0.01)
    raise ConnectionError('down')
d = Deduper(fetch)
results = await asyncio.gather(d.get('k'), d.get('k'), return_exceptions=True)
assert all(isinstance(r, ConnectionError) for r in results), 'both callers should get the error'
_eq(len(calls), 1, 'fetches')
try:
    await d.get('k')
except ConnectionError:
    pass
_eq(len(calls), 2, 'a later call fetches again')`),
    ],
    hints: ['Keep a dictionary of key → running task; reuse the task if it\'s there.', 'Remove the key when the task finishes (a done-callback works), so later calls fetch fresh data.'],
  }),
  q({
    n: 40, title: 'Search service', slug: 'search-service', topic: 'async-services', minutes: 35,
    summary: 'Debounce typing, cancel stale requests, and never let old answers win.',
    question: 'Implement a search service that debounces input, cancels stale requests, and prevents older responses from replacing newer results.',
    details: [
      '`SearchService(request, wait=0.3)`; `request(term)` is async',
      '`async def search(term)` waits `wait` seconds; if another search started meanwhile, it gives up and returns `None` without requesting',
      'Starting a request cancels any older request still running; only the **latest** search may set `self.results` (an older response that arrives late must not replace newer results)',
    ],
    example: py`service = SearchService(request, wait=0.3)
# typing "p", "py", "pyt" quickly sends one request: "pyt"`,
    starter: py`import asyncio


class SearchService:
    def __init__(self, request, wait=0.3):
        self.request = request
        self.wait = wait
        self.results = None

    async def search(self, term):
        self.results = await self.request(term)
        return self.results`,
    solution: py`import asyncio


class SearchService:
    def __init__(self, request, wait=0.3):
        self._request = request
        self._wait = wait
        self._latest = 0
        self._in_flight = None
        self.results = None

    async def search(self, term):
        self._latest += 1
        my_number = self._latest
        await asyncio.sleep(self._wait)
        if my_number != self._latest:
            return None
        if self._in_flight is not None and not self._in_flight.done():
            self._in_flight.cancel()
        task = asyncio.ensure_future(self._request(term))
        self._in_flight = task
        try:
            results = await task
        except asyncio.CancelledError:
            if task.cancelled():
                return None
            raise
        if my_number != self._latest:
            return None
        self.results = results
        return results`,
    tests: [
      test('Typing quickly sends one request', py`import asyncio
requested = []
async def request(term):
    requested.append(term)
    return [term]
s = SearchService(request, wait=0.05)
tasks = []
for term in ('p', 'py', 'pyt'):
    tasks.append(asyncio.ensure_future(s.search(term)))
    await asyncio.sleep(0.01)
results = await asyncio.gather(*tasks)
_eq(requested, ['pyt'], 'requests sent')
_eq(results, [None, None, ['pyt']], 'search() return values')
_eq(s.results, ['pyt'], 'results')`),
      test('A new request cancels the old one', py`import asyncio
cancelled = []
async def request(term):
    try:
        await asyncio.sleep(0.2 if term == 'slow' else 0.01)
    except asyncio.CancelledError:
        cancelled.append(term)
        raise
    return [term]
s = SearchService(request, wait=0.01)
first = asyncio.ensure_future(s.search('slow'))
await asyncio.sleep(0.05)
_eq(await s.search('fast'), ['fast'], 'second search')
_eq(await first, None, 'the first search')
_eq(cancelled, ['slow'], 'cancelled requests')`),
      test('Older responses never replace newer results', py`import asyncio
async def request(term):
    await asyncio.sleep(0.15 if term == 'old' else 0.01)
    return [term]
s = SearchService(request, wait=0.0)
async def fragile():
    return await s.search('old')
first = asyncio.ensure_future(fragile())
await asyncio.sleep(0.02)
await s.search('new')
await asyncio.sleep(0.2)
_eq(s.results, ['new'], 'results after the old response would have arrived')`),
    ],
    hints: ['Number each search; after waiting, continue only if your number is still the latest.', 'Check the number again after the response arrives before writing `self.results`.'],
  }),
  q({
    n: 41, title: 'Async paginated list', slug: 'async-paged-list', topic: 'async-services', minutes: 25,
    summary: 'Load more items page by page, safely, like an infinite scroll.',
    question: 'Implement an asynchronous paginated list that loads another page when requested.',
    details: [
      '`PagedList(fetch_page)`: `fetch_page(page)` is async and returns `{"items": [...], "has_more": bool}`; pages start at 1',
      '`async def load_more()` fetches the next page and appends its items to `items`; it returns `True` if it loaded a page, `False` if there are no more pages',
      'Calls made while a page is loading share that load (never fetch the same page twice); if a fetch fails, store the exception in `error`, keep the page number, and let the next call retry; `loading` is `True` while fetching',
    ],
    example: py`feed = PagedList(fetch_page)
await feed.load_more()
print(len(feed.items), feed.has_more)`,
    starter: py`class PagedList:
    def __init__(self, fetch_page):
        self.fetch_page = fetch_page
        self.items = []

    async def load_more(self):
        data = await self.fetch_page(1)
        self.items += data["items"]
        return True`,
    solution: py`import asyncio


class PagedList:
    def __init__(self, fetch_page):
        self._fetch_page = fetch_page
        self.items = []
        self.page = 0
        self.has_more = True
        self.loading = False
        self.error = None
        self._task = None

    async def _load(self):
        self.error = None
        try:
            data = await self._fetch_page(self.page + 1)
        except Exception as e:
            self.error = e
            return False
        finally:
            self.loading = False
            self._task = None
        self.page += 1
        self.items.extend(data["items"])
        self.has_more = data["has_more"]
        return True

    async def load_more(self):
        if self._task is not None:
            return await asyncio.shield(self._task)
        if not self.has_more:
            return False
        self.loading = True
        self._task = asyncio.ensure_future(self._load())
        return await asyncio.shield(self._task)`,
    tests: [
      test('Loads pages until there are no more', py`pages = {1: [1, 2], 2: [3, 4], 3: [5]}
fetched = []
async def fetch_page(n):
    fetched.append(n)
    return {'items': pages[n], 'has_more': n < 3}
p = PagedList(fetch_page)
results = [await p.load_more() for _ in range(4)]
_eq(results, [True, True, True, False], 'load_more() results')
_eq(p.items, [1, 2, 3, 4, 5], 'items')
_eq(fetched, [1, 2, 3], 'pages fetched')`),
      test('Concurrent calls share one load', py`import asyncio
fetched = []
async def fetch_page(n):
    fetched.append(n)
    await asyncio.sleep(0.03)
    return {'items': [n], 'has_more': True}
p = PagedList(fetch_page)
t = asyncio.ensure_future(p.load_more())
await asyncio.sleep(0)
_eq(p.loading, True, 'loading while fetching')
await asyncio.gather(t, p.load_more())
_eq((fetched, p.items, p.loading), ([1], [1], False), '(pages fetched, items, loading)')`),
      test('Errors can be retried', py`calls = []
async def fetch_page(n):
    calls.append(n)
    if len(calls) == 1:
        raise ConnectionError('offline')
    return {'items': ['a'], 'has_more': False}
p = PagedList(fetch_page)
_eq(await p.load_more(), False, 'failed load')
assert isinstance(p.error, ConnectionError), 'error should hold the exception'
_eq(await p.load_more(), True, 'retry')
_eq((calls, p.items, p.error), ([1, 1], ['a'], None), '(pages requested, items, error)')`),
    ],
    hints: ['Keep `page`, `has_more`, `loading` and `error` as attributes.', 'Store the running load as a task; a call that finds one awaits it instead of starting another.'],
  }),
  q({
    n: 42, title: 'Reorderable list', slug: 'reorderable-list', topic: 'ui-logic', minutes: 30,
    summary: 'Drag-and-drop ordering plus keyboard controls and screen-reader announcements.',
    question: 'Implement a reorderable list that supports drag-and-drop ordering and keyboard controls.',
    details: [
      '`ReorderableList(items)`; `move(from_index, to_index)` moves one item (what a drop does); indexes outside the list raise `IndexError`',
      'Keyboard: `select(index)`, then `handle_key(key)`: `"ArrowUp"`/`"ArrowDown"` move the selection; `"Alt+ArrowUp"`/`"Alt+ArrowDown"` move the selected item (and keep it selected); `"Home"`/`"End"` select the first/last; `"Escape"` clears the selection (`selected` becomes `None`)',
      'After each move, set `announcement` to `"Moved <item> to position <n> of <total>"` (positions from 1) for screen readers; moves past either end do nothing',
    ],
    example: py`lst = ReorderableList(["Milk", "Bread", "Eggs"])
lst.select(2)
lst.handle_key("Alt+ArrowUp")
print(lst.items)          # ['Milk', 'Eggs', 'Bread']
print(lst.announcement)   # Moved Eggs to position 2 of 3`,
    starter: py`class ReorderableList:
    def __init__(self, items):
        self.items = list(items)
        self.selected = None

    def move(self, from_index, to_index):
        pass

    def select(self, index):
        self.selected = index

    def handle_key(self, key):
        pass`,
    solution: py`class ReorderableList:
    def __init__(self, items):
        self.items = list(items)
        self.selected = None
        self.announcement = ""

    def move(self, from_index, to_index):
        n = len(self.items)
        if not (0 <= from_index < n and 0 <= to_index < n):
            raise IndexError("index out of range")
        item = self.items.pop(from_index)
        self.items.insert(to_index, item)
        self.announcement = f"Moved {item} to position {to_index + 1} of {n}"

    def select(self, index):
        if not 0 <= index < len(self.items):
            raise IndexError("index out of range")
        self.selected = index

    def handle_key(self, key):
        if key == "Escape":
            self.selected = None
            return
        if not self.items:
            return
        last = len(self.items) - 1
        if key == "Home":
            self.selected = 0
        elif key == "End":
            self.selected = last
        elif self.selected is None:
            return
        elif key == "ArrowUp":
            self.selected = max(0, self.selected - 1)
        elif key == "ArrowDown":
            self.selected = min(last, self.selected + 1)
        elif key in ("Alt+ArrowUp", "Alt+ArrowDown"):
            target = self.selected + (-1 if key == "Alt+ArrowUp" else 1)
            if 0 <= target <= last:
                self.move(self.selected, target)
                self.selected = target`,
    tests: [
      test('Drag and drop moves an item', py`l = ReorderableList(['a', 'b', 'c', 'd'])
l.move(0, 2)
_eq(l.items, ['b', 'c', 'a', 'd'], 'after move(0, 2)')
_eq(l.announcement, 'Moved a to position 3 of 4', 'announcement')
try:
    l.move(0, 9)
except IndexError:
    pass
else:
    raise AssertionError('move(0, 9) should raise IndexError')`),
      test('Keyboard moves the selected item', py`l = ReorderableList(['Milk', 'Bread', 'Eggs'])
l.select(2)
l.handle_key('Alt+ArrowUp')
_eq((l.items, l.selected), (['Milk', 'Eggs', 'Bread'], 1), 'after Alt+ArrowUp')
_eq(l.announcement, 'Moved Eggs to position 2 of 3', 'announcement')
l.handle_key('Alt+ArrowUp'); l.handle_key('Alt+ArrowUp')
_eq((l.items, l.selected), (['Eggs', 'Milk', 'Bread'], 0), 'stops at the top')`),
      test('Keyboard moves the selection', py`l = ReorderableList(['a', 'b', 'c'])
l.handle_key('ArrowDown')
_eq(l.selected, None, 'arrows do nothing without a selection')
l.handle_key('End')
_eq(l.selected, 2, 'End')
l.handle_key('ArrowDown')
_eq(l.selected, 2, 'stays on the last item')
l.handle_key('ArrowUp'); l.handle_key('Home')
_eq(l.selected, 0, 'Home')
l.handle_key('Escape')
_eq(l.selected, None, 'Escape')`),
    ],
    hints: ['`move` is `pop(from_index)` then `insert(to_index, item)`.', 'Alt+arrows reuse `move`, then update `selected` to follow the item.'],
  }),
  q({
    n: 43, title: 'Data table', slug: 'data-table', topic: 'ui-logic', minutes: 35,
    summary: 'Sorting, filtering, paging and choosing columns over a list of rows.',
    question: 'Build a data-table program with sorting, filtering, pagination, and column selection.',
    details: [
      '`DataTable(rows, page_size=10)`: rows are dictionaries; `columns` starts as the keys of the first row',
      '`sort_by(column, descending=False)` (stable; `None` values always last), `filter(text)` (rows where any **visible** column contains the text, ignoring case; `""` clears it), `show_columns(names)`, `go_to(page)` (clamped)',
      '`view()` returns the current page as dictionaries with only the visible columns; `total_pages` is at least 1; sorting or filtering goes back to page 1',
    ],
    example: py`table = DataTable(people, page_size=2)
table.sort_by("age", descending=True)
table.show_columns(["name", "age"])
print(table.view())   # the two oldest, with name and age only`,
    starter: py`class DataTable:
    def __init__(self, rows, page_size=10):
        self.rows = rows
        self.page_size = page_size

    def view(self):
        return self.rows`,
    solution: py`class DataTable:
    def __init__(self, rows, page_size=10):
        self._rows = list(rows)
        self.page_size = page_size
        self.columns = list(rows[0].keys()) if rows else []
        self._sort = None
        self._filter = ""
        self.page = 1

    def sort_by(self, column, descending=False):
        self._sort = (column, descending)
        self.page = 1

    def filter(self, text):
        self._filter = text.lower()
        self.page = 1

    def show_columns(self, names):
        self.columns = list(names)

    def _matching(self):
        rows = self._rows
        if self._filter:
            rows = [r for r in rows if any(self._filter in str(r.get(c, "")).lower() for c in self.columns)]
        if self._sort:
            column, descending = self._sort
            present = [r for r in rows if r.get(column) is not None]
            missing = [r for r in rows if r.get(column) is None]
            rows = sorted(present, key=lambda r: r[column], reverse=descending) + missing
        return rows

    @property
    def total_pages(self):
        return max(1, -(-len(self._matching()) // self.page_size))

    def go_to(self, page):
        self.page = min(max(1, page), self.total_pages)

    def view(self):
        rows = self._matching()
        start = (self.page - 1) * self.page_size
        return [{c: r.get(c) for c in self.columns} for r in rows[start:start + self.page_size]]`,
    tests: [
      test('Sorts and pages', py`rows = [{'name': n, 'age': a} for n, a in (('Ana', 31), ('Ben', 25), ('Cy', 40), ('Di', 25), ('Ed', None))]
t = DataTable(rows, page_size=2)
t.sort_by('age')
_eq([r['name'] for r in t.view()], ['Ben', 'Di'], 'page 1 (stable for equal ages)')
t.go_to(3)
_eq([r['name'] for r in t.view()], ['Ed'], 'page 3: None last')
_eq(t.total_pages, 3, 'total_pages')
t.sort_by('age', descending=True)
_eq((t.page, [r['name'] for r in t.view()]), (1, ['Cy', 'Ana']), 'descending, back to page 1')`),
      test('Filters on visible columns', py`rows = [{'name': 'Ana', 'city': 'Denver'}, {'name': 'Ben', 'city': 'Austin'}, {'name': 'Den', 'city': 'Boston'}]
t = DataTable(rows)
t.filter('DEN')
_eq([r['name'] for r in t.view()], ['Ana', 'Den'], 'matches name or city')
t.show_columns(['name'])
_eq([r['name'] for r in t.view()], ['Den'], 'only visible columns are searched')
t.filter('')
_eq(len(t.view()), 3, 'filter cleared')`),
      test('Column selection and empty tables', py`t = DataTable([{'a': 1, 'b': 2, 'c': 3}])
t.show_columns(['c', 'a'])
_eq(t.view(), [{'c': 3, 'a': 1}], 'selected columns in order')
e = DataTable([])
_eq((e.view(), e.total_pages), ([], 1), 'empty table')
e.go_to(5)
_eq(e.page, 1, 'go_to on an empty table')`),
    ],
    hints: ['Compute the visible rows in one place: filter, then sort; `view()` and `total_pages` both use it.', 'Sort the rows that have a value, then append the ones with `None`.'],
  }),
  q({
    n: 44, title: 'Tree view', slug: 'tree-view', topic: 'ui-logic', minutes: 30,
    summary: 'Nested data with expand, collapse and selection, rendered as an outline.',
    question: 'Build a tree-view program that supports nested data, expand/collapse, and selecting nodes.',
    details: [
      '`TreeView(nodes)`: each node is `{"id", "label", "children": [...]}` (children optional); everything starts collapsed',
      '`expand(id)`, `collapse(id)`, `toggle(id)`, `expand_all()`, `collapse_all()`; `select(id)` selects a node and expands its ancestors so it\'s visible; unknown ids raise `KeyError`',
      '`render()` returns the visible lines: two spaces per depth, then `▸ ` (collapsed parent), `▾ ` (expanded parent) or two spaces (leaf), then the label, with ` *` after the selected node',
    ],
    example: py`tree = TreeView([{"id": "src", "label": "src", "children": [{"id": "app", "label": "app.py"}]}])
tree.expand("src")
print("\n".join(tree.render()))
# ▾ src
#     app.py`,
    starter: py`class TreeView:
    def __init__(self, nodes):
        self.nodes = nodes

    def render(self):
        return [node["label"] for node in self.nodes]`,
    solution: py`class TreeView:
    def __init__(self, nodes):
        self.nodes = nodes
        self.expanded = set()
        self.selected = None
        self._by_id = {}
        self._parent = {}

        def index(items, parent):
            for node in items:
                self._by_id[node["id"]] = node
                self._parent[node["id"]] = parent
                index(node.get("children", []), node["id"])

        index(nodes, None)

    def _node(self, node_id):
        if node_id not in self._by_id:
            raise KeyError(node_id)
        return self._by_id[node_id]

    def expand(self, node_id):
        self._node(node_id)
        self.expanded.add(node_id)

    def collapse(self, node_id):
        self._node(node_id)
        self.expanded.discard(node_id)

    def toggle(self, node_id):
        if node_id in self.expanded:
            self.collapse(node_id)
        else:
            self.expand(node_id)

    def expand_all(self):
        self.expanded = {i for i, n in self._by_id.items() if n.get("children")}

    def collapse_all(self):
        self.expanded.clear()

    def select(self, node_id):
        self._node(node_id)
        self.selected = node_id
        parent = self._parent[node_id]
        while parent is not None:
            self.expanded.add(parent)
            parent = self._parent[parent]

    def render(self):
        lines = []

        def walk(items, depth):
            for node in items:
                children = node.get("children", [])
                if children:
                    marker = "▾ " if node["id"] in self.expanded else "▸ "
                else:
                    marker = "  "
                star = " *" if node["id"] == self.selected else ""
                lines.append("  " * depth + marker + node["label"] + star)
                if children and node["id"] in self.expanded:
                    walk(children, depth + 1)

        walk(self.nodes, 0)
        return lines`,
    tests: [
      test('Starts collapsed and expands', py`data = [{'id': 'src', 'label': 'src', 'children': [{'id': 'app', 'label': 'app.py'}, {'id': 'lib', 'label': 'lib', 'children': [{'id': 'u', 'label': 'util.py'}]}]}, {'id': 'readme', 'label': 'README'}]
t = TreeView(data)
_eq(t.render(), ['▸ src', '  README'], 'collapsed')
t.expand('src')
_eq(t.render(), ['▾ src', '    app.py', '  ▸ lib', '  README'], 'src expanded')
t.toggle('lib')
_eq(t.render()[3], '      util.py', 'lib expanded')
t.toggle('src')
_eq(t.render(), ['▸ src', '  README'], 'src collapsed again')`),
      test('Selecting reveals the node', py`data = [{'id': 'a', 'label': 'A', 'children': [{'id': 'b', 'label': 'B', 'children': [{'id': 'c', 'label': 'C'}]}]}]
t = TreeView(data)
t.select('c')
_eq(t.render(), ['▾ A', '  ▾ B', '      C *'], 'after select("c")')`),
      test('Expand all, collapse all, unknown ids', py`data = [{'id': 'a', 'label': 'A', 'children': [{'id': 'b', 'label': 'B', 'children': [{'id': 'c', 'label': 'C'}]}]}]
t = TreeView(data)
t.expand_all()
_eq(len(t.render()), 3, 'all visible')
t.collapse_all()
_eq(t.render(), ['▸ A'], 'all collapsed')
try:
    t.expand('zzz')
except KeyError:
    pass
else:
    raise AssertionError('expand("zzz") should raise KeyError')`),
    ],
    hints: ['Index every node by id once, remembering each node\'s parent; that makes `select` and error checks easy.', 'Keep a set of expanded ids, and render recursively, only descending into expanded nodes.'],
  }),
  q({
    n: 45, title: 'Modal manager', slug: 'modal-manager', topic: 'ui-logic', minutes: 30,
    summary: 'Stack dialogs, trap and restore keyboard focus, and close with Escape.',
    question: 'Build a modal manager for a GUI application that supports focus handling and keyboard dismissal.',
    details: [
      'The logic works with any GUI toolkit, so elements are just names. `ModalManager(focus)`: `focus` is the name of the element focused now',
      '`open(name, focusables, dismissible=True)` remembers the current focus and moves focus to the modal\'s first focusable; `close()` closes the top modal and restores the focus from before it opened',
      '`handle_key(key)`: `"Escape"` closes the top modal if it\'s dismissible; `"Tab"` / `"Shift+Tab"` move focus forward/back **within** the top modal, wrapping around (focus trap)',
      'Modals can be nested; `top` is the open modal\'s name or `None`',
    ],
    example: py`ui = ModalManager(focus="save-button")
ui.open("confirm", ["yes", "no"])
ui.handle_key("Tab")      # focus: no
ui.handle_key("Escape")   # closed, focus back on save-button`,
    starter: py`class ModalManager:
    def __init__(self, focus):
        self.focus = focus
        self.stack = []

    def open(self, name, focusables, dismissible=True):
        self.stack.append(name)

    def close(self):
        self.stack.pop()

    @property
    def top(self):
        return self.stack[-1] if self.stack else None`,
    solution: py`class ModalManager:
    def __init__(self, focus):
        self.focus = focus
        self._stack = []

    @property
    def top(self):
        return self._stack[-1]["name"] if self._stack else None

    def open(self, name, focusables, dismissible=True):
        self._stack.append({
            "name": name,
            "focusables": list(focusables),
            "dismissible": dismissible,
            "return_focus": self.focus,
        })
        if focusables:
            self.focus = focusables[0]

    def close(self):
        if not self._stack:
            return False
        modal = self._stack.pop()
        self.focus = modal["return_focus"]
        return True

    def handle_key(self, key):
        if not self._stack:
            return
        modal = self._stack[-1]
        if key == "Escape" and modal["dismissible"]:
            self.close()
        elif key in ("Tab", "Shift+Tab") and modal["focusables"]:
            items = modal["focusables"]
            step = 1 if key == "Tab" else -1
            i = items.index(self.focus) if self.focus in items else -step
            self.focus = items[(i + step) % len(items)]`,
    tests: [
      test('Opening moves focus in, closing restores it', py`m = ModalManager(focus='save')
m.open('confirm', ['yes', 'no'])
_eq((m.top, m.focus), ('confirm', 'yes'), 'after open')
m.close()
_eq((m.top, m.focus), (None, 'save'), 'after close')`),
      test('Tab is trapped inside the modal', py`m = ModalManager(focus='page')
m.open('form', ['name', 'email', 'submit'])
seen = []
for _ in range(4):
    m.handle_key('Tab')
    seen.append(m.focus)
_eq(seen, ['email', 'submit', 'name', 'email'], 'Tab order')
m.handle_key('Shift+Tab'); m.handle_key('Shift+Tab')
_eq(m.focus, 'submit', 'Shift+Tab wraps backwards')`),
      test('Escape and nested modals', py`m = ModalManager(focus='page')
m.open('settings', ['close', 'theme'])
m.handle_key('Tab')
m.open('confirm', ['ok'], dismissible=False)
m.handle_key('Escape')
_eq(m.top, 'confirm', 'a non-dismissible modal ignores Escape')
m.close()
_eq((m.top, m.focus), ('settings', 'theme'), 'focus returns to where it was in settings')
m.handle_key('Escape')
_eq((m.top, m.focus), (None, 'page'), 'Escape closes settings')`),
    ],
    hints: ['Keep a stack of modals, each remembering its focusables, whether it\'s dismissible, and the focus to return to.', 'For Tab, find the current focus in the top modal\'s list and step with `% len(items)` to wrap.'],
  }),
  q({
    n: 46, title: 'Reusable widget', slug: 'reusable-widget', topic: 'ui-logic', minutes: 30,
    summary: 'A self-contained number-spinner widget: state, limits, keyboard and change events.',
    question: 'Build a reusable GUI widget using Python\'s tkinter library.',
    details: [
      '**In the browser:** tkinter needs a desktop window, which a browser can\'t open, so build the widget\'s logic as a plain class (the part you would wire to tkinter buttons and key bindings on your computer)',
      '`Spinbox(value=0, minimum=0, maximum=10, step=1, on_change=None)`: setting `value` clamps it into range; `increment()` / `decrement()` move by `step`',
      '`handle_key(key)`: `"Up"`/`"Down"` (one step), `"PageUp"`/`"PageDown"` (ten steps), `"Home"`/`"End"` (minimum/maximum); `on_change(new, old)` is called only when the value really changes',
      '`render()` returns `"[-] 5 [+]"`, with a space instead of `-` or `+` when that button is disabled at a limit',
    ],
    example: py`volume = Spinbox(value=9, maximum=10, on_change=lambda new, old: print(old, "->", new))
volume.increment()          # 9 -> 10
print(volume.render())      # [-] 10 [ ]`,
    starter: py`class Spinbox:
    def __init__(self, value=0, minimum=0, maximum=10, step=1, on_change=None):
        self.value = value

    def increment(self):
        self.value += 1

    def render(self):
        return str(self.value)`,
    solution: py`class Spinbox:
    def __init__(self, value=0, minimum=0, maximum=10, step=1, on_change=None):
        if minimum > maximum:
            raise ValueError("minimum must not be above maximum")
        self.minimum = minimum
        self.maximum = maximum
        self.step = step
        self.on_change = on_change
        self._value = min(max(value, minimum), maximum)

    @property
    def value(self):
        return self._value

    @value.setter
    def value(self, new):
        new = min(max(new, self.minimum), self.maximum)
        old = self._value
        if new != old:
            self._value = new
            if self.on_change:
                self.on_change(new, old)

    def increment(self):
        self.value = self._value + self.step

    def decrement(self):
        self.value = self._value - self.step

    def handle_key(self, key):
        moves = {"Up": self.step, "Down": -self.step, "PageUp": self.step * 10, "PageDown": -self.step * 10}
        if key in moves:
            self.value = self._value + moves[key]
        elif key == "Home":
            self.value = self.minimum
        elif key == "End":
            self.value = self.maximum

    def render(self):
        minus = "-" if self._value > self.minimum else " "
        plus = "+" if self._value < self.maximum else " "
        return f"[{minus}] {self._value} [{plus}]"`,
    tests: [
      test('Steps and clamps', py`s = Spinbox(value=5, minimum=0, maximum=10, step=2)
s.increment(); s.increment(); s.increment()
_eq(s.value, 10, 'clamped at the maximum')
s.value = -50
_eq(s.value, 0, 'clamped at the minimum')
_eq(Spinbox(value=99).value, 10, 'a starting value above the maximum')`),
      test('Keyboard', py`s = Spinbox(value=50, maximum=100)
s.handle_key('PageUp')
_eq(s.value, 60, 'PageUp')
s.handle_key('Down')
_eq(s.value, 59, 'Down')
s.handle_key('End')
_eq(s.value, 100, 'End')
s.handle_key('Home')
_eq(s.value, 0, 'Home')`),
      test('on_change fires only for real changes', py`log = []
s = Spinbox(value=9, maximum=10, on_change=lambda new, old: log.append((old, new)))
s.increment(); s.increment()
s.value = 10
_eq(log, [(9, 10)], 'changes reported')`),
      test('render() shows disabled buttons', py`_eq(Spinbox(value=5).render(), '[-] 5 [+]', 'middle')
_eq(Spinbox(value=0).render(), '[ ] 0 [+]', 'at the minimum')
_eq(Spinbox(value=10).render(), '[-] 10 [ ]', 'at the maximum')
a, b = Spinbox(), Spinbox()
a.increment()
_eq(b.value, 0, 'two widgets are independent')`),
    ],
    hints: ['A `@property` with a setter lets every change (from code, buttons or keys) go through one place that clamps and fires `on_change`.', 'On your computer, wire `increment`/`decrement` to `tkinter.Button(command=...)` and `handle_key` to `widget.bind("<Key>", ...)`.'],
  }),
  q({
    n: 47, title: 'Parallel task runner', slug: 'parallel-runner', topic: 'concurrency', minutes: 30,
    summary: 'Split CPU-heavy work into chunks and send them to a pool of worker processes.',
    question: 'Implement a worker-based task runner that distributes CPU-heavy work across processes.',
    details: [
      '**In the browser:** a page can\'t start processes, so the runner takes the pool as a parameter: `executor` is anything with `submit(fn, *args)` returning a future, exactly like `concurrent.futures.ProcessPoolExecutor`. The tests pass a stand-in; on your computer, pass a real `ProcessPoolExecutor(max_workers=4)`',
      '`run_parallel(fn, items, executor, workers=4)` splits `items` into at most `workers` contiguous chunks whose sizes differ by at most 1, submits one job per chunk, and returns all results in the original order',
      'Submit a **module-level** function (processes can only run functions they can import, not lambdas or inner functions); errors from any chunk are raised; no items means no jobs',
    ],
    example: py`from concurrent.futures import ProcessPoolExecutor

def slow_square(n):
    return n * n

with ProcessPoolExecutor(max_workers=4) as pool:   # on your computer
    print(run_parallel(slow_square, range(10), pool))`,
    starter: py`def run_parallel(fn, items, executor, workers=4):
    return [fn(item) for item in items]`,
    solution: py`def run_chunk(fn, chunk):
    return [fn(item) for item in chunk]


def split_chunks(items, parts):
    items = list(items)
    parts = max(1, min(parts, len(items)))
    size, extra = divmod(len(items), parts)
    chunks, start = [], 0
    for i in range(parts):
        end = start + size + (1 if i < extra else 0)
        chunks.append(items[start:end])
        start = end
    return chunks


def run_parallel(fn, items, executor, workers=4):
    items = list(items)
    if not items:
        return []
    futures = [executor.submit(run_chunk, fn, chunk) for chunk in split_chunks(items, workers)]
    results = []
    for future in futures:
        results.extend(future.result())
    return results`,
    tests: [
      test('Splits work into balanced chunks', py`from concurrent.futures import Future
class FakePool:
    def __init__(self):
        self.jobs = []
    def submit(self, fn, *args):
        self.jobs.append(args)
        f = Future()
        try:
            f.set_result(fn(*args))
        except Exception as e:
            f.set_exception(e)
        return f
pool = FakePool()
def square(n):
    return n * n
_eq(run_parallel(square, range(10), pool, workers=4), [n * n for n in range(10)], 'results in order')
sizes = [len(args[-1]) for args in pool.jobs]
_eq(sorted(sizes, reverse=True), [3, 3, 2, 2], 'chunk sizes')`),
      test('Fewer items than workers, and no items', py`from concurrent.futures import Future
class FakePool:
    def __init__(self):
        self.jobs = 0
    def submit(self, fn, *args):
        self.jobs += 1
        f = Future()
        f.set_result(fn(*args))
        return f
pool = FakePool()
_eq(run_parallel(str, [1, 2], pool, workers=8), ['1', '2'], 'results')
_eq(pool.jobs, 2, 'jobs for 2 items')
_eq(run_parallel(str, [], pool), [], 'no items')
_eq(pool.jobs, 2, 'no new jobs for no items')`),
      test('Errors are raised and the job function is importable', py`from concurrent.futures import Future
submitted = []
class FakePool:
    def submit(self, fn, *args):
        submitted.append(fn)
        f = Future()
        try:
            f.set_result(fn(*args))
        except Exception as e:
            f.set_exception(e)
        return f
def explode(n):
    raise ValueError('bad item ' + str(n))
try:
    run_parallel(explode, [1, 2, 3], FakePool(), workers=2)
except ValueError:
    pass
else:
    raise AssertionError('an error in a chunk should be raised')
job = submitted[0]
assert job.__name__ != '<lambda>' and '<locals>' not in job.__qualname__, 'submit a module-level function, not a lambda or an inner function (processes must be able to import it)'`),
    ],
    hints: ['`divmod(len(items), parts)` gives the base chunk size and how many chunks get one extra item.', 'Submit a top-level helper like `run_chunk(fn, chunk)`; collect `future.result()` in submission order.'],
  }),
  q({
    n: 48, title: 'File uploader', slug: 'file-uploader', topic: 'async-services', minutes: 35,
    summary: 'Upload in chunks with progress, retries, a size limit and cancellation.',
    question: 'Implement a file uploader with progress reporting, cancellation, retry, and file-size validation.',
    details: [
      '`Uploader(send_chunk, chunk_size=1024, max_size=1_000_000, retries=2, on_progress=None)`; `send_chunk(index, data)` is async and may raise `ConnectionError`',
      '`async def upload(data)` (bytes) raises `ValueError` before sending anything if `data` is empty or larger than `max_size`; it sends the chunks in order and calls `on_progress(percent)` (a whole number, ending at 100) after each one',
      'A failing chunk is retried up to `retries` more times, then the error is raised and `status` is `"failed"`; `cancel()` stops before the next chunk and `upload` returns `"cancelled"`; success returns `"done"`',
    ],
    example: py`uploader = Uploader(send_chunk, chunk_size=4, on_progress=print)
print(await uploader.upload(b"hello world!"))   # 33, 66, 100, then done`,
    starter: py`class Uploader:
    def __init__(self, send_chunk, chunk_size=1024, max_size=1_000_000, retries=2, on_progress=None):
        self.send_chunk = send_chunk
        self.chunk_size = chunk_size

    async def upload(self, data):
        await self.send_chunk(0, data)
        return "done"`,
    solution: py`class Uploader:
    def __init__(self, send_chunk, chunk_size=1024, max_size=1_000_000, retries=2, on_progress=None):
        self._send_chunk = send_chunk
        self.chunk_size = chunk_size
        self.max_size = max_size
        self.retries = retries
        self.on_progress = on_progress
        self.status = "idle"
        self._cancelled = False

    def cancel(self):
        self._cancelled = True

    async def upload(self, data):
        if not data:
            raise ValueError("Nothing to upload")
        if len(data) > self.max_size:
            raise ValueError(f"File is too large ({len(data)} bytes, max {self.max_size})")
        self.status = "uploading"
        self._cancelled = False
        chunks = [data[i:i + self.chunk_size] for i in range(0, len(data), self.chunk_size)]
        for index, chunk in enumerate(chunks):
            if self._cancelled:
                self.status = "cancelled"
                return "cancelled"
            for attempt in range(self.retries + 1):
                try:
                    await self._send_chunk(index, chunk)
                    break
                except ConnectionError:
                    if attempt == self.retries:
                        self.status = "failed"
                        raise
            if self.on_progress:
                self.on_progress((index + 1) * 100 // len(chunks))
        self.status = "done"
        return "done"`,
    tests: [
      test('Sends chunks in order with progress', py`sent, progress = [], []
async def send(i, data):
    sent.append((i, data))
u = Uploader(send, chunk_size=4, on_progress=progress.append)
_eq(await u.upload(b'hello world!'), 'done', 'result')
_eq(sent, [(0, b'hell'), (1, b'o wo'), (2, b'rld!')], 'chunks sent')
_eq(progress, [33, 66, 100], 'progress')
_eq(u.status, 'done', 'status')`),
      test('Validates the size first', py`sent = []
async def send(i, data):
    sent.append(i)
u = Uploader(send, max_size=10)
for bad in (b'', b'x' * 11):
    try:
        await u.upload(bad)
    except ValueError:
        continue
    raise AssertionError('upload(' + str(len(bad)) + ' bytes) should raise ValueError')
_eq(sent, [], 'nothing sent for invalid files')`),
      test('Retries a failing chunk, then gives up', py`attempts = []
async def flaky(i, data):
    attempts.append(i)
    if i == 1 and attempts.count(1) < 3:
        raise ConnectionError('blip')
u = Uploader(flaky, chunk_size=1, retries=2)
_eq(await u.upload(b'abc'), 'done', 'two failures then success')
_eq(attempts, [0, 1, 1, 1, 2], 'attempts per chunk')
async def dead(i, data):
    raise ConnectionError('down')
u2 = Uploader(dead, retries=1)
try:
    await u2.upload(b'x')
except ConnectionError:
    pass
else:
    raise AssertionError('should raise after the retries run out')
_eq(u2.status, 'failed', 'status')`),
      test('Can be cancelled', py`import asyncio
sent = []
u = None
async def send(i, data):
    sent.append(i)
    if i == 1:
        u.cancel()
    await asyncio.sleep(0)
u = Uploader(send, chunk_size=1)
_eq(await u.upload(b'abcdef'), 'cancelled', 'result')
_eq((sent, u.status), ([0, 1], 'cancelled'), '(chunks sent, status)')`),
    ],
    hints: ['Check the size before sending anything.', 'Wrap each chunk in a retry loop: `for attempt in range(retries + 1)`; `break` on success, re-raise on the last attempt.', 'Check a "cancelled" flag before each chunk.'],
  }),
  q({
    n: 49, title: 'Module loader', slug: 'module-loader', topic: 'patterns', minutes: 30,
    summary: 'Resolve dependencies, build each module once, and catch import cycles.',
    question: 'Implement a small Python module loader that resolves dependencies and detects circular imports.',
    details: [
      '`ModuleLoader(definitions)`: each definition is `name: (dependencies, factory)`; `factory` receives the loaded dependencies as arguments, in order, and returns the module',
      '`load(name)` loads dependencies first, runs each factory **once** (later loads reuse it) and returns the module; an unknown name raises `ModuleNotFoundError`',
      'A cycle raises `ImportError` whose message shows the chain, such as `"a -> b -> a"`; `load_order(name)` returns the names in the order they would be built',
    ],
    example: py`loader = ModuleLoader({
    "config": ([], lambda: {"debug": True}),
    "db": (["config"], lambda config: f"db(debug={config['debug']})"),
    "app": (["db", "config"], lambda db, config: f"app using {db}"),
})
print(loader.load("app"))         # app using db(debug=True)
print(loader.load_order("app"))   # ['config', 'db', 'app']`,
    starter: py`class ModuleLoader:
    def __init__(self, definitions):
        self.definitions = definitions

    def load(self, name):
        deps, factory = self.definitions[name]
        return factory(*[self.load(d) for d in deps])`,
    solution: py`class ModuleLoader:
    def __init__(self, definitions):
        self._definitions = definitions
        self._modules = {}

    def _visit(self, name, chain, order):
        if name in chain:
            cycle = chain[chain.index(name):] + [name]
            raise ImportError("Circular import: " + " -> ".join(cycle))
        if name in order:
            return
        if name not in self._definitions:
            raise ModuleNotFoundError(f"No module named '{name}'")
        deps, _ = self._definitions[name]
        for dep in deps:
            self._visit(dep, chain + [name], order)
        order.append(name)

    def load_order(self, name):
        order = []
        self._visit(name, [], order)
        return order

    def load(self, name):
        for module_name in self.load_order(name):
            if module_name not in self._modules:
                deps, factory = self._definitions[module_name]
                self._modules[module_name] = factory(*[self._modules[d] for d in deps])
        return self._modules[name]`,
    tests: [
      test('Loads dependencies first', py`defs = {
    'config': ([], lambda: {'debug': True}),
    'db': (['config'], lambda config: 'db(debug=' + str(config['debug']) + ')'),
    'app': (['db', 'config'], lambda db, config: 'app using ' + db),
}
l = ModuleLoader(defs)
_eq(l.load('app'), 'app using db(debug=True)', 'load("app")')
_eq(l.load_order('app'), ['config', 'db', 'app'], 'load_order("app")')`),
      test('Each factory runs once', py`runs = []
def make(name):
    def factory(*deps):
        runs.append(name)
        return name
    return factory
l = ModuleLoader({'shared': ([], make('shared')), 'a': (['shared'], make('a')), 'b': (['shared', 'a'], make('b'))})
l.load('b'); l.load('a'); l.load('b')
_eq(runs, ['shared', 'a', 'b'], 'factory runs')`),
      test('Unknown modules and cycles', py`l = ModuleLoader({'a': (['b'], lambda b: 1), 'b': (['c'], lambda c: 2), 'c': (['a'], lambda a: 3), 'x': (['missing'], lambda m: 0)})
try:
    l.load('a')
except ImportError as e:
    assert 'a -> b -> c -> a' in str(e), 'the message should show the cycle "a -> b -> c -> a", got: ' + str(e)
else:
    raise AssertionError('a cycle should raise ImportError')
try:
    l.load('x')
except ModuleNotFoundError:
    pass
else:
    raise AssertionError('a missing dependency should raise ModuleNotFoundError')`),
    ],
    hints: ['Walk dependencies depth-first, carrying the chain of names you\'re inside; meeting a name already in the chain is a cycle.', 'Note: `ModuleNotFoundError` is a subclass of `ImportError`, so check the missing-module case carefully.'],
  }),
  q({
    n: 50, title: 'Real-time chat client', slug: 'chat-client', topic: 'async-services', minutes: 45,
    summary: 'A WebSocket chat client with reconnection, message status and duplicate handling.',
    question: 'Build a real-time chat application using WebSockets, including reconnection, message status, and duplicate-message handling.',
    details: [
      '**In the browser tests** the WebSocket is passed in: `connect()` is async and returns a socket with async `send(dict)` and async `receive()` (a dict, or `None` when the server closes); either can raise `ConnectionError`. On your computer, `connect` would open a real WebSocket (for example with the `websockets` library)',
      '`ChatClient(connect, sleep=asyncio.sleep, max_retries=5)`: `async def start()` connects, retrying with delays 0.1, 0.2, 0.4… (via `sleep`) and raising `ConnectionError` after `max_retries` failures',
      '`async def send(text)` creates `{"id": <unique>, "text": text, "status": "sending"}`, keeps it in `outbox`, and sends it; on success status is `"sent"`; if sending fails, it reconnects and sends again; an `{"type": "ack", "id": ...}` from the server sets that message to `"delivered"`',
      '`async def listen()` receives until `None`: `{"type": "message", "id", "text"}` events go into `messages` **once per id** (duplicates are ignored); a `ConnectionError` while receiving reconnects, re-sends every message still `"sending"`, and keeps listening',
    ],
    example: py`chat = ChatClient(open_websocket)
await chat.start()
msg = await chat.send("Hi!")
print(msg["status"])   # sent  (later "delivered" once the server acks it)`,
    starter: py`import asyncio


class ChatClient:
    def __init__(self, connect, sleep=asyncio.sleep, max_retries=5):
        self.connect = connect
        self.messages = []
        self.outbox = []

    async def start(self):
        self.socket = await self.connect()

    async def send(self, text):
        message = {"id": len(self.outbox) + 1, "text": text, "status": "sending"}
        self.outbox.append(message)
        await self.socket.send(message)
        return message

    async def listen(self):
        while True:
            event = await self.socket.receive()
            if event is None:
                return
            self.messages.append(event)`,
    solution: py`import asyncio
import itertools


class ChatClient:
    def __init__(self, connect, sleep=asyncio.sleep, max_retries=5):
        self._connect = connect
        self._sleep = sleep
        self._max_retries = max_retries
        self._ids = itertools.count(1)
        self._seen = set()
        self.socket = None
        self.messages = []
        self.outbox = []

    async def start(self):
        for attempt in range(self._max_retries):
            try:
                self.socket = await self._connect()
                return
            except ConnectionError:
                if attempt == self._max_retries - 1:
                    raise
                await self._sleep(0.1 * 2 ** attempt)

    async def _deliver(self, message):
        payload = {"id": message["id"], "text": message["text"]}
        while True:
            try:
                await self.socket.send(payload)
                message["status"] = "sent"
                return
            except ConnectionError:
                await self.start()

    async def send(self, text):
        message = {"id": next(self._ids), "text": text, "status": "sending"}
        self.outbox.append(message)
        await self._deliver(message)
        return message

    def _handle(self, event):
        if event.get("type") == "ack":
            for message in self.outbox:
                if message["id"] == event["id"]:
                    message["status"] = "delivered"
        elif event.get("type") == "message" and event["id"] not in self._seen:
            self._seen.add(event["id"])
            self.messages.append({"id": event["id"], "text": event["text"]})

    async def listen(self):
        while True:
            try:
                event = await self.socket.receive()
            except ConnectionError:
                await self.start()
                for message in self.outbox:
                    if message["status"] == "sending":
                        await self._deliver(message)
                continue
            if event is None:
                return
            self._handle(event)`,
    tests: [
      test('Sends messages and marks them sent, then delivered', py`class Socket:
    def __init__(self, events):
        self.sent, self.events = [], list(events)
    async def send(self, msg):
        self.sent.append(msg)
    async def receive(self):
        return self.events.pop(0) if self.events else None
sock = Socket([])
async def connect():
    return sock
c = ChatClient(connect)
await c.start()
m1 = await c.send('Hi!')
m2 = await c.send('How are you?')
assert m1['id'] != m2['id'], 'messages need unique ids'
_eq((m1['status'], m2['status']), ('sent', 'sent'), 'statuses after sending')
_eq([s['text'] for s in sock.sent], ['Hi!', 'How are you?'], 'texts sent')
sock.events = [{'type': 'ack', 'id': m1['id']}]
await c.listen()
_eq((m1['status'], m2['status']), ('delivered', 'sent'), 'statuses after an ack')`),
      test('Ignores duplicate incoming messages', py`class Socket:
    def __init__(self, events): self.events = list(events)
    async def send(self, msg): pass
    async def receive(self): return self.events.pop(0) if self.events else None
events = [{'type': 'message', 'id': 'a', 'text': 'hello'}, {'type': 'message', 'id': 'b', 'text': 'there'}, {'type': 'message', 'id': 'a', 'text': 'hello'}]
async def connect():
    return Socket(events)
c = ChatClient(connect)
await c.start()
await c.listen()
_eq([m['text'] for m in c.messages], ['hello', 'there'], 'messages')`),
      test('Connects with backoff, gives up after max_retries', py`delays = []
async def fake_sleep(d):
    delays.append(round(d, 3))
tries = []
async def connect():
    tries.append(1)
    if len(tries) < 3:
        raise ConnectionError('refused')
    return object()
c = ChatClient(connect, sleep=fake_sleep)
await c.start()
_eq(delays, [0.1, 0.2], 'delays before connecting')
async def never():
    raise ConnectionError('down')
c2 = ChatClient(never, sleep=fake_sleep, max_retries=3)
try:
    await c2.start()
except ConnectionError:
    pass
else:
    raise AssertionError('start() should raise after max_retries failures')`),
      test('Reconnects when the connection drops', py`async def fake_sleep(d):
    pass
sockets = []
class Socket:
    def __init__(self, n):
        self.n, self.sent = n, []
        self.events = [{'type': 'message', 'id': 'x', 'text': 'welcome back'}]
    async def send(self, msg):
        if self.n == 1:
            raise ConnectionError('dropped')
        self.sent.append(msg['text'])
    async def receive(self):
        if self.n == 1:
            raise ConnectionError('dropped')
        return self.events.pop(0) if self.events else None
async def connect():
    s = Socket(len(sockets) + 1)
    sockets.append(s)
    return s
c = ChatClient(connect, sleep=fake_sleep)
await c.start()
m = await c.send('lost')
_eq((m['status'], len(sockets), sockets[1].sent), ('sent', 2, ['lost']), 'a failed send reconnects and sends again')
sockets.clear()
c2 = ChatClient(connect, sleep=fake_sleep)
await c2.start()
await c2.listen()
_eq(len(sockets), 2, 'connections (listen reconnected after the drop)')
_eq([x['text'] for x in c2.messages], ['welcome back'], 'messages after reconnecting')`),
    ],
    hints: ['Keep each message dictionary in `outbox` and change its `status` in place, so callers holding it see updates.', 'Write one `_deliver(message)` that loops: try to send; on `ConnectionError`, `await self.start()` and try again.', 'A set of seen ids makes duplicate detection a single check.'],
  }),
];
