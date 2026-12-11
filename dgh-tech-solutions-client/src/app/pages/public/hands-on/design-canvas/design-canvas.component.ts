/**
 * The design canvas: draw a system (blocks + connections), change each block's settings and see the
 * live analysis on every block. Used by design exercises and the design playground.
 *
 * The app owns the diagram (a DesignDoc); @foblex/flow only renders it and reports gestures
 * (move, connect, select, delete), which are turned into pure edits from runtime/design/editor.ts.
 * Every edit emits a new document (docChange) and goes on this component's undo history.
 *
 * Keyboard: Tab to the canvas, arrows move between blocks, Space grabs a block to move it with the
 * arrows, C starts a connection, Delete removes, Ctrl/Cmd+Z undoes. Every action is also available
 * as a button in the details panel ("Connect to…"), so touch and keyboard users never need to drag.
 *
 * Load this component with @defer: the canvas library is only downloaded on design pages.
 */
import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, ViewEncapsulation, computed, effect, inject,
  input, output, signal, untracked, viewChild,
} from '@angular/core';
import {
  FCanvasChangeEvent, FCanvasComponent, FConnectionMarkerArrow, FCreateConnectionEvent, FCreateNodeEvent, FExternalItem, FFlowComponent,
  FFlowModule, FMoveNodesEvent, FSelectionChangeEvent, FZoomDirective, provideFFlow, withA11y, withConnectionFlow,
} from '@foblex/flow';
import { BLOCK_TYPES, BlockSpec, BlockType, CATALOG, COMMON_PROPS, EDGE_PROPS, PropSpec, PropValue, edgePropOf, propOf } from '../runtime/design/catalog';
import { DesignAnalysis, DesignDoc, DesignEdge, DesignNode, EdgeKind, Requirements } from '../runtime/design/model';
import { fmt, pct, requirementLines, summaryLines } from '../runtime/design/summary';
import {
  MAX_BLOCKS, MAX_LABEL, addBlock, addConnection, clampSetting, connectProblem, duplicateBlock, moveBlocks,
  removeBlocks, removeConnection, setBlockLabel, setBlockProp, setConnectionProp,
} from '../runtime/design/editor';

type Selection = { kind: 'node' | 'edge'; id: string } | null;
const HISTORY = 100;
const MIN_FIT_SCALE = 0.75;
const GROUPS: BlockSpec['group'][] = ['Users', 'Traffic', 'Compute', 'Data', 'Messaging', 'Operations'];

const KIND_TEXT: Record<EdgeKind, string> = {
  request: 'A request: the caller waits for the answer.',
  async: 'Into a queue: the sender doesn\'t wait. Carries writes (one message per write) unless you change "Carries".',
  consume: 'Workers take messages from the queue and process them.',
  replication: 'Replication: every write to the first store is copied to the second.',
  feed: 'A change feed: every write to the store is sent on (change data capture).',
  telemetry: 'Telemetry: metrics, logs and traces. Not user traffic.',
  config: 'Configuration: the block fetches secrets at start-up. Not user traffic.',
};


@Component({
  selector: 'app-design-canvas',
  standalone: true,
  imports: [FFlowModule, FConnectionMarkerArrow, FExternalItem],
  providers: [provideFFlow(withA11y({ messages: { flow: 'design canvas', node: 'block' } as any }), withConnectionFlow('click'))],
  templateUrl: './design-canvas.component.html',
  styleUrl: './design-canvas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The canvas library renders its own elements (paths, markers); every rule is scoped under .dc.
  encapsulation: ViewEncapsulation.None,
})
export class DesignCanvasComponent implements OnInit {
  readonly doc = input.required<DesignDoc>();
  readonly analysis = input<DesignAnalysis | null>(null);
  /** The question's requirements (read-only card). Null in the playground. */
  readonly requirements = input<Requirements | null>(null);
  readonly readonly = input(false);
  /** Playground: the learner sets their own targets (the requirements block of design.json). */
  readonly editRequirements = input(false);
  readonly docChange = output<DesignDoc>();

  private host = inject(ElementRef<HTMLElement>);
  private flow = viewChild(FFlowComponent);
  private canvas = viewChild(FCanvasComponent);
  private zoom = viewChild(FZoomDirective);

  readonly catalog = CATALOG;
  readonly groups = GROUPS.map(g => ({ name: g, blocks: BLOCK_TYPES.filter(t => CATALOG[t].group === g).map(t => CATALOG[t]) }));
  readonly commonProps = COMMON_PROPS;
  readonly edgeProps = EDGE_PROPS;
  readonly maxLabel = MAX_LABEL;
  readonly maxBlocks = MAX_BLOCKS;
  readonly fmt = fmt;
  readonly pct = pct;

  readonly selected = signal<Selection>(null);
  readonly message = signal('');
  /** Ids for "Connect to…" in the details panel. */
  readonly connectTarget = signal('');
  readonly paletteOpen = signal(false);
  /** The requirements & estimate card (shown while nothing is selected); collapsible to give the canvas room. */
  readonly targetsOpen = signal(true);
  readonly reqFields: { key: keyof Requirements; label: string; step: number; max: number; placeholder: string }[] = [
    { key: 'readRps', label: 'Reads /s', step: 1, max: 10_000_000, placeholder: 'e.g. 5000' },
    { key: 'writeRps', label: 'Writes /s', step: 1, max: 10_000_000, placeholder: 'e.g. 500' },
    { key: 'staticRps', label: 'Static files /s', step: 1, max: 10_000_000, placeholder: '0' },
    { key: 'jobsRps', label: 'Scheduled jobs /s', step: 1, max: 1_000_000, placeholder: '0' },
    { key: 'p99Ms', label: 'p99 latency (ms)', step: 1, max: 60_000, placeholder: 'e.g. 200' },
    { key: 'availability', label: 'Availability (%)', step: 0.01, max: 99.999, placeholder: 'e.g. 99.9' },
  ];

  private undoStack: DesignDoc[] = [];
  private redoStack: DesignDoc[] = [];
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  /** The last document this component emitted; anything else arriving is an outside change (reset, solution…). */
  private lastEmitted: DesignDoc | null = null;
  private fitted = false;
  private flooring = false;

  readonly nodes = computed(() => this.doc().nodes);
  readonly edges = computed(() => this.doc().edges);
  readonly selectedNode = computed(() => { const s = this.selected(); return s?.kind === 'node' ? this.doc().nodes.find(n => n.id === s.id) ?? null : null; });
  readonly selectedEdge = computed(() => { const s = this.selected(); return s?.kind === 'edge' ? this.doc().edges.find(e => e.id === s.id) ?? null : null; });
  readonly reqLines = computed(() => requirementLines(this.requirements() ?? this.doc().requirements ?? {}));
  readonly summary = computed(() => summaryLines(this.analysis()));
  readonly problemCount = computed(() => this.summary().filter(l => l.ok === false).length);

  ngOnInit(): void {
    // Exercises list the requirements in the brief, so the card starts folded away; in the playground
    // you set your own targets, so it starts open.
    this.targetsOpen.set(this.editRequirements());
  }

  constructor() {
    // A document from outside (load, reset, the solution) starts a new history and a new view.
    effect(() => {
      const d = this.doc();
      untracked(() => {
        if (d === this.lastEmitted) return;
        this.undoStack = []; this.redoStack = []; this.syncHistory();
        const s = this.selected();
        if (s && !(s.kind === 'node' ? d.nodes : d.edges).some(x => x.id === s.id)) this.selected.set(null);
        this.fitted = false;
      });
    });
  }

  // ── Labels ────────────────────────────────────────────────────────────────
  label(n: DesignNode): string { return n.label || CATALOG[n.type].label; }
  labelOf(id: string): string { const n = this.doc().nodes.find(x => x.id === id); return n ? this.label(n) : id; }
  nodeInfo(n: DesignNode) { return this.analysis()?.nodes[n.id] ?? null; }
  edgeInfo(e: DesignEdge) { return this.analysis()?.edges[e.id] ?? null; }
  isSpof(n: DesignNode): boolean { return !!this.analysis()?.spof.includes(n.id); }
  isLonely(n: DesignNode): boolean { return !!this.analysis()?.disconnected.includes(n.id); }

  /** "3 instances", "2 nodes", "1 + 2 replicas": how many copies the block runs, when it scales. */
  copiesText(n: DesignNode): string {
    const info = this.nodeInfo(n);
    if (n.type === 'sqlDatabase') {
      const r = Number(propOf(n.type, n.props, 'replicas') ?? 0), s = Number(propOf(n.type, n.props, 'shards') ?? 1);
      return [s > 1 ? `${s} shards` : '', r ? `${r} replica${r === 1 ? '' : 's'}` : '', propOf(n.type, n.props, 'failover') ? 'failover' : ''].filter(Boolean).join(' · ');
    }
    const scale = CATALOG[n.type].scaleProp;
    if (!scale) return '';
    const c = info?.copies ?? Number(propOf(n.type, n.props, scale) ?? 1);
    return `${c} ${scale === 'nodes' ? 'node' : 'instance'}${c === 1 ? '' : 's'}`;
  }

  /** The status line on a block: load and a word, so state is never shown by colour alone. */
  statusText(n: DesignNode): string {
    const info = this.nodeInfo(n);
    if (!info) return '';
    if (this.isLonely(n)) return 'Not connected';
    if (n.type === 'queue' && info.backlogGrowing) return 'Backlog grows';
    if (!info.capacity) return '';
    const word = info.status === 'overloaded' ? 'overloaded' : info.status === 'busy' ? 'busy' : info.status === 'idle' ? 'idle' : 'ok';
    return info.status === 'idle' ? 'No traffic' : `${pct(info.utilisation)} · ${word}`;
  }
  nodeAria(n: DesignNode): string {
    return [this.label(n), this.copiesText(n), this.statusText(n), this.isSpof(n) ? 'single point of failure' : ''].filter(Boolean).join(', ');
  }
  edgeClass(e: DesignEdge): string {
    const info = this.edgeInfo(e);
    const traffic = String(edgePropOf(e.props, 'traffic'));
    return ['dc-edge', `dc-edge--${info?.kind ?? 'request'}`, traffic !== 'all' ? `dc-edge--only-${traffic}` : ''].join(' ');
  }
  edgeAria(e: DesignEdge): string { return `${this.labelOf(e.from)} to ${this.labelOf(e.to)}`; }
  kindText(e: DesignEdge): string { return KIND_TEXT[this.edgeInfo(e)?.kind ?? 'request']; }

  outgoing(id: string) { return this.doc().edges.filter(e => e.from === id); }
  incoming(id: string) { return this.doc().edges.filter(e => e.to === id); }
  /** Blocks the selected block can connect to (for the "Connect to…" menu). */
  targets(id: string) { return this.doc().nodes.filter(n => !connectProblem(this.doc(), id, n.id)); }

  propsOf(n: DesignNode): PropSpec[] { return [...CATALOG[n.type].props, ...COMMON_PROPS]; }
  valueOf(n: DesignNode, p: PropSpec): PropValue { return propOf(n.type, n.props, p.key) ?? p.default; }
  edgeValue(e: DesignEdge, p: PropSpec): PropValue { return edgePropOf(e.props, p.key) ?? p.default; }

  // ── Editing ───────────────────────────────────────────────────────────────
  private commit(next: DesignDoc, note = ''): void {
    if (this.readonly() || next === this.doc()) return;
    this.undoStack.push(this.doc());
    if (this.undoStack.length > HISTORY) this.undoStack.shift();
    this.redoStack = [];
    this.syncHistory();
    this.emit(next);
    if (note) this.say(note);
  }
  private emit(d: DesignDoc): void { this.lastEmitted = d; this.docChange.emit(d); }
  private syncHistory(): void { this.canUndo.set(this.undoStack.length > 0); this.canRedo.set(this.redoStack.length > 0); }
  private say(text: string): void { this.message.set(''); queueMicrotask(() => this.message.set(text)); }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev || this.readonly()) return;
    this.redoStack.push(this.doc());
    this.syncHistory();
    this.emit(prev);
    this.say('Undone.');
  }
  redo(): void {
    const next = this.redoStack.pop();
    if (!next || this.readonly()) return;
    this.undoStack.push(this.doc());
    this.syncHistory();
    this.emit(next);
    this.say('Redone.');
  }

  /** Palette button: add the block in the middle of what's visible, then select it. */
  addAtCentre(type: BlockType): void {
    const el = this.host.nativeElement.querySelector('f-flow') as HTMLElement | null;
    const r = el?.getBoundingClientRect();
    const p = r && this.flow() ? this.flow()!.getPositionInFlow({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 200, y: 160 };
    // Nudge each new block a little so several adds don't stack exactly on top of each other.
    const n = this.doc().nodes.length % 5;
    this.add(type, p.x - 70 + n * 16, p.y - 28 + n * 16);
    this.paletteOpen.set(false);
  }
  onCreateNode(e: FCreateNodeEvent<BlockType>): void {
    const at = e.dropPosition ?? e.rect;
    this.add(e.data, at.x, at.y);
  }
  private add(type: BlockType, x: number, y: number): void {
    if (this.readonly()) return;
    if (this.doc().nodes.length >= MAX_BLOCKS) { this.say(`A design can have at most ${MAX_BLOCKS} blocks.`); return; }
    const r = addBlock(this.doc(), type, x, y);
    if (!r.id) return;
    this.commit(r.doc, `${CATALOG[type].label} added.`);
    this.select({ kind: 'node', id: r.id });
  }

  onMoveNodes(e: FMoveNodesEvent): void {
    this.commit(moveBlocks(this.doc(), e.nodes.map(m => ({ id: m.id, x: m.position.x, y: m.position.y }))));
  }

  onCreateConnection(e: FCreateConnectionEvent): void {
    if (!e.targetId) return;
    this.connect(e.sourceId.replace(/-out$/, ''), e.targetId.replace(/-in$/, ''));
  }
  connect(from: string, to: string): void {
    if (this.readonly()) return;
    const problem = connectProblem(this.doc(), from, to);
    if (problem) { this.say(problem); return; }
    const r = addConnection(this.doc(), from, to);
    if (!r.id) return;
    this.commit(r.doc, `Connected ${this.labelOf(from)} to ${this.labelOf(to)}.`);
    this.connectTarget.set('');
  }
  connectSelected(): void {
    const n = this.selectedNode(), to = this.connectTarget();
    if (n && to) this.connect(n.id, to);
  }

  onSelectionChange(e: FSelectionChangeEvent): void {
    const node = e.nodeIds[0], edge = e.connectionIds[0];
    this.selected.set(node ? { kind: 'node', id: node } : edge ? { kind: 'edge', id: edge } : null);
    this.connectTarget.set('');
  }
  /** Select from a button (details panel, palette) and mirror it on the canvas. */
  select(s: Selection): void {
    this.selected.set(s);
    this.connectTarget.set('');
    queueMicrotask(() => {
      const f = this.flow();
      if (!f) return;
      if (!s) f.clearSelection();
      else f.select(s.kind === 'node' ? [s.id] : [], s.kind === 'edge' ? [s.id] : [], false);
    });
  }

  onDeleteSelected(): void { this.deleteSelected(); }
  deleteSelected(): void {
    const s = this.selected();
    if (!s || this.readonly()) return;
    if (s.kind === 'node') this.commit(removeBlocks(this.doc(), [s.id]), `${this.labelOf(s.id)} deleted.`);
    else this.commit(removeConnection(this.doc(), s.id), 'Connection deleted.');
    this.select(null);
  }
  deleteEdge(id: string): void { this.commit(removeConnection(this.doc(), id), 'Connection deleted.'); }
  duplicate(): void {
    const n = this.selectedNode();
    if (!n) return;
    const r = duplicateBlock(this.doc(), n.id);
    if (!r.id) { this.say(`A design can have at most ${MAX_BLOCKS} blocks.`); return; }
    this.commit(r.doc, `${this.label(n)} duplicated.`);
    this.select({ kind: 'node', id: r.id });
  }

  setLabel(n: DesignNode, value: string): void { this.commit(setBlockLabel(this.doc(), n.id, value)); }
  setProp(n: DesignNode, p: PropSpec, raw: string | boolean): void {
    this.commit(setBlockProp(this.doc(), n.id, p.key, this.coerce(p, raw)));
  }
  setEdgeProp(e: DesignEdge, p: PropSpec, raw: string | boolean): void {
    this.commit(setConnectionProp(this.doc(), e.id, p.key, this.coerce(p, raw)));
  }
  private coerce(p: PropSpec, raw: string | boolean): PropValue {
    if (p.kind === 'boolean') return !!raw;
    if (p.kind === 'number') return clampSetting(parseFloat(String(raw)), p.min, p.max, p.step);
    return String(raw).slice(0, 60);
  }

  reqValue(key: keyof Requirements): number | '' { return this.doc().requirements?.[key] ?? ''; }
  setRequirement(key: keyof Requirements, raw: string): void {
    const f = this.reqFields.find(x => x.key === key)!;
    const v = parseFloat(raw);
    const req: Requirements = { ...(this.doc().requirements ?? {}) };
    if (!isFinite(v) || v <= 0) delete req[key];
    else req[key] = key === 'availability' ? Math.min(f.max, Math.round(v * 1000) / 1000) : clampSetting(v, 0, f.max, f.step);
    this.commit({ ...this.doc(), requirements: req }, 'Targets updated.');
  }

  // ── View ──────────────────────────────────────────────────────────────────
  onRendered(): void {
    if (this.fitted) return;
    this.fitted = true;
    this.fit();
  }
  /** Show the whole diagram, but never so small that blocks can't be read (on a phone you pan instead). */
  fit(): void {
    this.flooring = true;
    // The library fits after its next render and then reports the new scale (onCanvasChange).
    this.canvas()?.fitToScreen({ x: 48, y: 48 }, false, true, 1);
  }
  onCanvasChange(e: FCanvasChangeEvent): void {
    if (!this.flooring) return;
    this.flooring = false;
    const c = this.canvas();
    if (!c || e.scale >= MIN_FIT_SCALE) return;
    // Zoom in around the left edge, where diagrams start (the client); the rest is a pan away.
    const r = (this.host.nativeElement.querySelector('f-flow') as HTMLElement | null)?.getBoundingClientRect();
    c.setScale(MIN_FIT_SCALE, { x: 0, y: (r?.height ?? 0) / 2 });
    c.redraw();
  }
  zoomIn(): void { this.zoom()?.zoomIn(); }
  zoomOut(): void { this.zoom()?.zoomOut(); }

  @HostListener('keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
    else if (e.key === 'Escape' && this.paletteOpen()) this.paletteOpen.set(false);
  }
}
