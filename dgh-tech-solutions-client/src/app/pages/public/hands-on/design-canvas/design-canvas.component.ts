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
 * Coaching: a guide bar (Understand → Draw → Explain → Review), "Your reasoning" on every block and
 * connection, and coach cards that explain each problem and point at the blocks (show()).
 *
 * Drawing: a tool rail (select, rectangle, circle, line, arrow, pen, text, sticky note, icon) draws
 * free shapes into design.json "sketch" (see runtime/design/sketch.ts). They render under the blocks
 * and pan/zoom with them, are on the same undo history, and are never graded.
 *
 * Load this component with @defer: the canvas library is only downloaded on design pages.
 */
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, OnInit, ViewEncapsulation, computed, effect, inject,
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
  MAX_BLOCKS, MAX_LABEL, MAX_NOTE, NoteField, addBlock, addConnection, clampSetting, connectProblem, duplicateBlock, hasNote, moveBlocks,
  removeBlocks, removeConnection, setBlockLabel, setBlockProp, setConnectionProp, setNote,
} from '../runtime/design/editor';
import { CoachFinding, coachFindings } from '../runtime/design/coach';
import {
  MAX_SKETCH_ITEMS, MAX_SKETCH_TEXT, SKETCH_COLORS, SketchColor, SketchItem, SketchKind, SketchSize, addSketchItem, duplicateSketchItem,
  MAX_FONT_PX, MIN_FONT_PX, SKETCH_FONTS, SketchAlign, SketchRoute, SketchSide, attachTarget, anchorAt, bendThrough, connectorGeometry, defaultBend, isConnector, colorHex, fontPx, hasBox, hasText, removeSketchItem, stepFont, textAlign, reorderSketchItem, simplifyStroke, updateSketchItem,
  MAX_WIRE_WIDTH, MIN_WIRE_WIDTH, headsOf, headsValue, reversedWire, wireWidth, viaOf, flatVia, nearestPart, MAX_WIRE_POINTS, anchorPoint,
} from '../runtime/design/sketch';
import { CoachCardsComponent } from './coach-cards.component';
import { SketchHandle, SketchLayerComponent, SketchPointer, TextFormatKey } from './sketch-layer.component';
import { IconNode, SKETCH_ICONS, blockIcon, groupColor, searchIcons, sketchIcon } from './sketch-icons';
import {
  BrandIcon, PROVIDERS, Provider, brandFallbackLabel, brandIcon, brandIconUrl, brandIconsFailed, brandIconsReady, isBrandIconId, loadBrandIcons,
  popularBrandIcons, providerLabel, searchBrandIcons,
} from './arch-icons';
import { SkIconComponent } from './sk-icon.component';
import { NgTemplateOutlet } from '@angular/common';

type Selection = { kind: 'node' | 'edge'; id: string } | null;
type IconTab = 'all' | 'generic' | Provider;
/** One icon in the picker: an official product icon (url) or a generic one (node + colour). */
export interface PickerIcon { id: string; label: string; sub: string; url?: string; node?: IconNode; color?: string; }
interface PickerSection { name: string; icons: PickerIcon[]; total: number; tab?: IconTab; }
const SECTION_CAP = 24;
type Panel = 'none' | 'targets' | 'coach';
/** 'wire' draws an arrow that curves out of the shapes it joins; 'arrow' and 'line' start straight. */
export type DrawTool = 'select' | 'wire' | SketchKind;
const GUIDE_KEY = 'dgh_design_guide';

/** The drawing tools, in rail order, with their keyboard shortcut. */
const TOOLS: { tool: DrawTool; label: string; key: string }[] = [
  { tool: 'select', label: 'Select and move', key: 'V' },
  { tool: 'rect', label: 'Rectangle', key: 'R' },
  { tool: 'ellipse', label: 'Circle', key: 'O' },
  { tool: 'wire', label: 'Wire', key: 'W' },
  { tool: 'arrow', label: 'Arrow', key: 'A' },
  { tool: 'line', label: 'Line', key: 'L' },
  { tool: 'pen', label: 'Pen', key: 'P' },
  { tool: 'text', label: 'Text', key: 'T' },
  { tool: 'note', label: 'Sticky note', key: 'N' },
  { tool: 'icon', label: 'Icons', key: 'I' },
];
const KIND_LABEL: Record<SketchKind, string> = {
  rect: 'Rectangle', ellipse: 'Circle', line: 'Line', arrow: 'Arrow', pen: 'Drawing', text: 'Text', note: 'Sticky note', icon: 'Icon',
};
/** Size of a shape placed with a click instead of a drag. */
const DEFAULT_BOX: Partial<Record<SketchKind, { w: number; h: number }>> = {
  rect: { w: 160, h: 100 }, ellipse: { w: 110, h: 110 }, text: { w: 180, h: 36 }, note: { w: 180, h: 120 }, icon: { w: 48, h: 48 },
};

/** Example reasoning per block type (placeholders), so a beginner sees what a good note looks like. */
const NOTE_EXAMPLES: Partial<Record<BlockType, { why: string; risk: string }>> = {
  client: { why: 'e.g. Browsers and the mobile app', risk: 'e.g. Slow phone networks add time we don\'t control' },
  loadBalancer: { why: 'e.g. Spreads requests over the app servers', risk: 'e.g. Sessions must not live on one server' },
  apiGateway: { why: 'e.g. One front door: auth and rate limits', risk: 'e.g. Adds a few ms to every request' },
  cdn: { why: 'e.g. Serves images close to users', risk: 'e.g. Old files until the cache expires' },
  appServer: { why: 'e.g. Runs our API; stateless so it can scale out', risk: 'e.g. Needs enough copies for peak traffic' },
  cache: { why: 'e.g. Most reads repeat, so a cache answers them in 1 ms', risk: 'e.g. Stale data until the entry expires' },
  sqlDatabase: { why: 'e.g. Orders need transactions and joins', risk: 'e.g. One primary takes every write' },
  nosqlStore: { why: 'e.g. Simple key lookups at huge scale', risk: 'e.g. No joins; reads may be slightly stale' },
  queue: { why: 'e.g. Users don\'t wait for slow work', risk: 'e.g. Work happens later; messages can repeat' },
  worker: { why: 'e.g. Sends the emails from the queue', risk: 'e.g. Must handle the same message twice safely' },
  objectStorage: { why: 'e.g. Stores the uploaded photos', risk: 'e.g. 50 ms per read without a CDN' },
  searchIndex: { why: 'e.g. Full-text search the database can\'t do fast', risk: 'e.g. Results lag a little behind writes' },
  externalService: { why: 'e.g. Card payments', risk: 'e.g. Slow or down, and we can\'t fix it' },
};
const HISTORY = 100;
const MIN_FIT_SCALE = 0.75;
/** A solution is for reading: let it shrink further so the whole design fits. */
const READONLY_MIN_FIT_SCALE = 0.45;
/** Requirements a learner types as numbers (not the traffic labels). */
type NumericRequirement = Exclude<keyof Requirements, 'trafficNames'>;
const GROUPS: BlockSpec['group'][] = ['Users', 'Traffic', 'Compute', 'Data', 'Messaging', 'Operations', 'AI'];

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
  imports: [FFlowModule, FConnectionMarkerArrow, FExternalItem, CoachCardsComponent, NgTemplateOutlet, SketchLayerComponent, SkIconComponent],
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
  /** Show the beginner guide bar (the learner can still hide it). */
  readonly guide = input(true);
  readonly docChange = output<DesignDoc>();

  private host = inject(ElementRef<HTMLElement>);
  private destroyRef = inject(DestroyRef);
  private flow = viewChild(FFlowComponent);
  private canvas = viewChild(FCanvasComponent);
  private zoom = viewChild(FZoomDirective);
  private iconSearch = viewChild<ElementRef<HTMLInputElement>>('iconSearch');

  readonly catalog = CATALOG;
  readonly groups = GROUPS.map(g => ({ name: g, blocks: BLOCK_TYPES.filter(t => CATALOG[t].group === g).map(t => CATALOG[t]) }));
  readonly commonProps = COMMON_PROPS;
  readonly edgeProps = EDGE_PROPS;
  readonly maxLabel = MAX_LABEL;
  readonly maxNote = MAX_NOTE;
  readonly hasNote = hasNote;
  readonly maxBlocks = MAX_BLOCKS;
  readonly fmt = fmt;
  readonly pct = pct;

  readonly selected = signal<Selection>(null);
  readonly message = signal('');
  /** Ids for "Connect to…" in the details panel. */
  readonly connectTarget = signal('');
  readonly paletteOpen = signal(false);
  /** While nothing is selected: the requirements & estimate card, the coach, or neither (more room). */
  readonly panel = signal<Panel>('none');
  /** Blocks and connections briefly highlighted by "Show on diagram". */
  readonly pulse = signal<Set<string>>(new Set());
  private pulseTimer: ReturnType<typeof setTimeout> | null = null;
  readonly zoomPct = signal(100);
  readonly isFullscreen = signal(false);
  readonly guideOpen = signal(readGuideOpen());
  /** The learner has looked at the requirements (guide step 1). */
  readonly understood = signal(false);
  /** The guide step being shown (null = the first one not done yet). */
  readonly pickedStep = signal<number | null>(null);
  readonly reqFields: { key: NumericRequirement; label: string; step: number; max: number; placeholder: string }[] = [
    { key: 'readRps', label: 'Reads /s', step: 1, max: 10_000_000, placeholder: 'e.g. 5000' },
    { key: 'writeRps', label: 'Writes /s', step: 1, max: 10_000_000, placeholder: 'e.g. 500' },
    { key: 'staticRps', label: 'Static files /s', step: 1, max: 10_000_000, placeholder: '0' },
    { key: 'jobsRps', label: 'Scheduled jobs /s', step: 1, max: 1_000_000, placeholder: '0' },
    { key: 'p99Ms', label: 'p99 latency (ms)', step: 1, max: 60_000, placeholder: 'e.g. 200' },
    { key: 'availability', label: 'Availability (%)', step: 0.01, max: 99.999, placeholder: 'e.g. 99.9' },
    { key: 'costPerDay', label: 'Model budget ($/day)', step: 1, max: 10_000_000, placeholder: 'e.g. 400' },
    { key: 'dailyAverageShare', label: 'Day average (share of peak)', step: 0.01, max: 1, placeholder: 'e.g. 0.25' },
  ];

  // ── Drawing state ─────────────────────────────────────────────────────────
  readonly tools = TOOLS;
  readonly sketchColors = SKETCH_COLORS;
  readonly kindLabel = KIND_LABEL;
  readonly maxSketchText = MAX_SKETCH_TEXT;
  readonly tool = signal<DrawTool>('select');
  /** Colour for new drawings (and shown on the selected one). */
  readonly drawColor = signal<SketchColor>('ink');
  readonly sketchSel = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);
  readonly draft = signal<SketchItem | null>(null);
  /** The item being moved or resized, as it looks right now (committed on release). */
  private readonly dragPreview = signal<SketchItem | null>(null);
  /** Shapes a line being drawn or dragged will attach to (highlighted). */
  readonly linkTargets = signal<string[]>([]);
  /** Shapes showing their four side anchors, and the anchor a wire end will snap to. */
  readonly anchorIds = signal<string[]>([]);
  readonly activeAnchor = signal<{ id: string; side: SketchSide } | null>(null);
  /** The path new wires get: the last one picked in the wire bar. */
  readonly wireRoute = signal<SketchRoute>('curve');
  readonly wireColorOpen = signal(false);
  readonly iconPickerOpen = signal(false);
  readonly iconQuery = signal('');
  readonly pendingIcon = signal<string | null>(null);
  private gesture: { mode: 'draw' | 'edit'; start: { x: number; y: number }; id?: string; handle?: SketchHandle; orig?: SketchItem; moved?: boolean; quick?: boolean } | null = null;
  private stopGesture: (() => void) | null = null;

  readonly sketch = computed(() => this.doc().sketch ?? []);
  readonly shownSketch = computed(() => {
    const p = this.dragPreview(), items = this.sketch();
    return p ? items.map(s => (s.id === p.id ? p : s)) : items;
  });
  /** Measured block heights (blocks are 150 px wide; their height depends on what they show). */
  private readonly blockHeights = signal<Record<string, number>>({});
  /** The blocks as boxes wires can attach to (a little larger, so the side dots sit clear of the block). */
  readonly blockBoxes = computed<SketchItem[]>(() => {
    const h = this.blockHeights();
    return this.doc().nodes.map(n => ({ id: '@' + n.id, kind: 'rect' as const, x: n.x - 6, y: n.y - 6, w: 162, h: (h[n.id] ?? 64) + 12 }));
  });
  /** Everything a wire can attach to: drawn shapes, then blocks (on top). */
  readonly wireItems = computed(() => [...this.sketch(), ...this.blockBoxes()]);
  readonly selectedSketch = computed(() => { const id = this.sketchSel(); return id ? this.sketch().find(s => s.id === id) ?? null : null; });
  readonly colorOpen = signal(false);
  readonly sketchFonts = SKETCH_FONTS;
  readonly minFont = MIN_FONT_PX;
  readonly maxFont = MAX_FONT_PX;
  readonly fontPxOf = fontPx;
  readonly alignOf = textAlign;
  readonly aligns: { key: SketchAlign; label: string; path: string }[] = [
    { key: 'left', label: 'Align left', path: 'M4 6h16M4 12h10M4 18h13' },
    { key: 'center', label: 'Align center', path: 'M4 6h16M7 12h10M5.5 18h13' },
    { key: 'right', label: 'Align right', path: 'M4 6h16M10 12h10M7 18h13' },
  ];
  /** The selected drawing when it has text to format (text, note, shape label, icon caption). */
  readonly textItem = computed(() => {
    const s = this.selectedSketch();
    return s && hasText(s.kind) && !this.readonly() && this.tool() === 'select' ? s : null;
  });
  readonly colorHexOf = colorHex;
  /** The selected wire (line or arrow): its bar shows above the canvas. */
  readonly wireItem = computed(() => {
    const s = this.selectedSketch();
    return s && isConnector(s.kind) && !this.readonly() && this.tool() === 'select' ? s : null;
  });
  readonly headsOf = headsOf;
  readonly wireWidthOf = wireWidth;
  readonly minWire = MIN_WIRE_WIDTH;
  readonly maxWire = MAX_WIRE_WIDTH;
  readonly iconTab = signal<IconTab>('all');
  readonly iconTabs: { key: IconTab; label: string }[] = [
    { key: 'all', label: 'All' }, ...PROVIDERS.map(p => ({ key: p.key as IconTab, label: p.label })), { key: 'generic', label: 'Generic' },
  ];
  readonly brandReady = brandIconsReady;
  readonly brandFailed = brandIconsFailed;
  readonly iconSections = computed<PickerSection[]>(() => {
    const q = this.iconQuery().trim(), tab = this.iconTab();
    const brand = (i: BrandIcon): PickerIcon => ({ id: i.id, label: i.label, sub: `${providerLabel(i.provider)} · ${i.group}`, url: brandIconUrl(i.id) });
    const generic = (g: typeof SKETCH_ICONS): PickerIcon[] => g.map(i => ({ id: i.id, label: i.label, sub: `Generic · ${i.group}`, node: i.node, color: groupColor(i.group) }));
    const out: PickerSection[] = [];
    const push = (name: string, icons: PickerIcon[], cap: boolean, t?: IconTab) => {
      if (icons.length) out.push({ name, icons: cap ? icons.slice(0, SECTION_CAP) : icons, total: icons.length, tab: cap && icons.length > SECTION_CAP ? t : undefined });
    };
    const providers = tab === 'all' ? PROVIDERS : PROVIDERS.filter(p => p.key === tab);
    for (const p of providers) {
      if (q) push(p.label, searchBrandIcons(q, p.key).map(brand), tab === 'all', p.key);
      else if (tab === 'all') push(`${p.label}: popular`, popularBrandIcons(p.key).map(brand), true, p.key);
      else {
        const groups = new Map<string, BrandIcon[]>();
        for (const i of searchBrandIcons('', p.key)) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
        for (const [g, icons] of groups) push(g, icons.map(brand), false);
      }
    }
    if (tab === 'all' || tab === 'generic') {
      if (q) push('Generic', generic(searchIcons(q)), tab === 'all', 'generic');
      else {
        const groups = new Map<string, typeof SKETCH_ICONS>();
        for (const i of SKETCH_ICONS) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
        for (const [g, icons] of groups) push(tab === 'all' ? `Generic: ${g}` : g, generic(icons), false);
      }
    }
    // While searching, a section whose best icon is an exact name match comes first ("user" → the generic User).
    if (q) {
      const ql = q.toLowerCase();
      const exact = (sec: PickerSection) => sec.icons.some(i => i.label.toLowerCase() === ql) ? 0 : 1;
      out.sort((a, b) => exact(a) - exact(b));
    }
    return out;
  });
  readonly firstIcon = computed(() => this.iconSections()[0]?.icons[0] ?? null);
  readonly pendingIconInfo = computed(() => { const id = this.pendingIcon(); return id ? { label: this.iconLabel(id) } : null; });
  readonly sketchIcon = sketchIcon;
  readonly isBrandIconId = isBrandIconId;
  readonly blockIcon = blockIcon;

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

  // ── Coach ─────────────────────────────────────────────────────────────────
  readonly findings = computed(() => coachFindings(this.doc(), this.analysis()));
  readonly problems = computed(() => this.findings().filter(f => f.severity === 'problem'));
  /** Cards about the selected block or connection. */
  readonly selectedFindings = computed(() => {
    const s = this.selected();
    return s ? this.findings().filter(f => f.targets.includes(s.id)) : [];
  });
  readonly noteTotal = computed(() => this.doc().nodes.filter(hasNote).length + this.doc().edges.filter(hasNote).length);
  /** Requirements as short phrases, offered for "Requirement it supports". */
  readonly reqChoices = computed(() => [
    ...this.reqLines().map(r => `${r.label} ${r.value}`),
    'Scales with traffic', 'Stays up if a machine fails', 'Keeps data safe', 'Fast responses',
  ]);

  // ── Guide: Understand → Draw → Explain → Review ───────────────────────────
  readonly steps = computed(() => {
    const d = this.doc(), notes = this.noteTotal();
    const hasClient = d.nodes.some(n => n.type === 'client');
    const drawn = hasClient && d.nodes.length >= 3 && reachesStore(d) && !(this.analysis()?.disconnected.length);
    const wanted = Math.min(2, d.nodes.filter(n => n.type !== 'client').length || 2);
    return [
      { key: 'understand', label: 'Understand', done: this.understood() },
      { key: 'draw', label: 'Draw', done: drawn },
      { key: 'explain', label: 'Explain', done: notes >= wanted, count: notes, wanted },
      { key: 'review', label: 'Review', done: drawn && this.problems().length === 0 },
    ];
  });
  readonly currentStep = computed(() => {
    const picked = this.pickedStep();
    if (picked !== null) return picked;
    const i = this.steps().findIndex(s => !s.done);
    return i < 0 ? 4 : i;
  });

  readonly guideInfo = computed(() => {
    const st = this.steps(), p = this.problems().length, own = this.editRequirements();
    switch (this.currentStep()) {
      case 0: return {
        key: 'understand', button: own ? 'Set targets' : 'Show requirements',
        text: `${own ? 'Set your targets' : 'Read the requirements first'}: reads and writes per second, how fast (p99 latency) and how reliable (availability).`,
      };
      case 1: return { key: 'draw', button: 'Add block', text: 'Draw the path of a request: Client → the way in (e.g. a load balancer) → app server → where the data lives. Connect every block.' };
      case 2: return { key: 'explain', button: 'Pick a block', text: `Select a block and fill in "Your reasoning": why it's there and its trade-off (${Math.min(st[2].count ?? 0, st[2].wanted ?? 2)} of ${st[2].wanted} done).` };
      case 3: return p
        ? { key: 'review', button: 'Show the first problem', text: `${p} ${p === 1 ? 'problem' : 'problems'} to fix. Each coach card shows the block and asks a question to point you the right way.` }
        : { key: 'review', button: 'Open the coach', text: `No problems found. ${own ? 'Explain your choices in the write-up.' : 'Press Run tests to check it against the question.'}` };
      default: return { key: 'done', button: '', text: own ? 'All four steps done. Press "+ Notes" in the write-up to copy your reasoning there.' : 'All four steps done. Run the tests, then compare with the solution.' };
    }
  });
  readonly selectedLabel = computed(() => {
    const n = this.selectedNode(), e = this.selectedEdge();
    const k = this.selectedSketch();
    return n ? this.label(n) : e ? `${this.labelOf(e.from)} → ${this.labelOf(e.to)}` : k ? this.sketchLabel(k) : '';
  });
  readonly modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

  ngOnInit(): void {
    // Exercises list the requirements in the brief, so the card starts folded away; in the playground
    // you set your own targets, so it starts open.
    this.panel.set(this.editRequirements() ? 'targets' : 'none');
    const onFs = () => this.isFullscreen.set(!!document.fullscreenElement && document.fullscreenElement.contains(this.host.nativeElement));
    document.addEventListener('fullscreenchange', onFs);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('fullscreenchange', onFs);
      if (this.pulseTimer) clearTimeout(this.pulseTimer);
      this.stopGesture?.();
    });
  }

  /** Whether the last pointer-down was on the diagram itself (not a drawing, panel or toolbar). */
  private downOnCanvas = false;

  constructor() {
    this.host.nativeElement.addEventListener('pointerdown', (ev: PointerEvent) => {
      const t = ev.target as Element;
      this.downOnCanvas = !!t.closest('f-flow') && !t.closest('.dc-sk');
    }, true);
    // Measure the blocks after they render, so wires attach to their real outline.
    effect(() => { this.doc().nodes; untracked(() => setTimeout(() => this.measureBlocks(), 0)); });
    // Focus the icon search as soon as the picker opens.
    effect(() => { const el = this.iconSearch(); if (el) el.nativeElement.focus({ preventScroll: true }); });
    // A document from outside (load, reset, the solution) starts a new history and a new view.
    effect(() => {
      const d = this.doc();
      untracked(() => {
        if (d === this.lastEmitted) return;
        this.undoStack = []; this.redoStack = []; this.syncHistory();
        const s = this.selected();
        if (s && !(s.kind === 'node' ? d.nodes : d.edges).some(x => x.id === s.id)) this.selected.set(null);
        const k = this.sketchSel();
        if (k && !(d.sketch ?? []).some(x => x.id === k)) { this.sketchSel.set(null); this.editingId.set(null); }
        this.fitted = false;
        // Fit the new diagram once it has rendered (a solution opened after the first render, for example).
        setTimeout(() => { if (!this.fitted) { this.fitted = true; this.fit(); } }, 120);
      });
    });
  }

  private measureBlocks(): void {
    const next: Record<string, number> = {};
    for (const el of Array.from(this.host.nativeElement.querySelectorAll('.dc-node[data-id]')) as HTMLElement[]) next[el.dataset['id']!] = el.offsetHeight;
    if (JSON.stringify(next) !== JSON.stringify(this.blockHeights())) this.blockHeights.set(next);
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
    this.understood.set(true);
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
    if (this.readonly()) return;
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
    // The library also reports "nothing selected" after clicks outside the diagram (the text bar, panels).
    // Keep a selected drawing then; only a click on a block, a connection or empty canvas changes it.
    if (!node && !edge && this.sketchSel() && !this.downOnCanvas) return;
    this.sketchSel.set(null);
    this.editingId.set(null);
    this.selected.set(node ? { kind: 'node', id: node } : edge ? { kind: 'edge', id: edge } : null);
    this.connectTarget.set('');
  }
  /** Select from a button (details panel, palette) and mirror it on the canvas. */
  select(s: Selection): void {
    this.selected.set(s);
    if (s) { this.sketchSel.set(null); this.editingId.set(null); }
    this.connectTarget.set('');
    queueMicrotask(() => {
      const f = this.flow();
      if (!f) return;
      if (!s) f.clearSelection();
      else f.select(s.kind === 'node' ? [s.id] : [], s.kind === 'edge' ? [s.id] : [], false);
    });
  }

  onDeleteSelected(): void { if (!this.sketchSel()) this.deleteSelected(); }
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

  // ── Reasoning ─────────────────────────────────────────────────────────────
  noteValue(kind: 'node' | 'edge', id: string, field: NoteField): string {
    const item = (kind === 'node' ? this.doc().nodes : this.doc().edges).find(x => x.id === id);
    return item?.note?.[field] ?? '';
  }
  setNoteField(kind: 'node' | 'edge', id: string, field: NoteField, value: string): void {
    this.commit(setNote(this.doc(), kind, id, field, value), 'Reasoning saved.');
  }
  noteExample(n: DesignNode, field: 'why' | 'risk'): string {
    return NOTE_EXAMPLES[n.type]?.[field] ?? (field === 'why' ? 'e.g. What job does it do in your design?' : 'e.g. What could go wrong, or what does it cost?');
  }

  // ── Coach and highlighting ────────────────────────────────────────────────
  /** Select, centre and briefly highlight blocks (coach cards, guide). */
  show(ids: string[]): void {
    const nodeIds = ids.filter(id => this.doc().nodes.some(n => n.id === id));
    const edgeIds = ids.filter(id => this.doc().edges.some(e => e.id === id));
    if (nodeIds[0]) {
      this.select({ kind: 'node', id: nodeIds[0] });
      queueMicrotask(() => { this.canvas()?.centerGroupOrNode(nodeIds[0], true); });
    } else if (edgeIds[0]) this.select({ kind: 'edge', id: edgeIds[0] });
    this.pulse.set(new Set(ids));
    if (this.pulseTimer) clearTimeout(this.pulseTimer);
    this.pulseTimer = setTimeout(() => this.pulse.set(new Set()), 2600);
  }
  showFinding(f: CoachFinding): void { this.show(f.targets); }

  // ── Guide ─────────────────────────────────────────────────────────────────
  setGuideOpen(open: boolean): void {
    this.guideOpen.set(open);
    try { localStorage.setItem(GUIDE_KEY, open ? '1' : '0'); } catch { /* storage unavailable */ }
  }
  pickStep(i: number): void { this.pickedStep.set(this.currentStep() === i ? null : i); }
  /** The guide step's main button. */
  guideAction(step: string): void {
    this.pickedStep.set(null);
    if (step === 'understand') { this.select(null); this.panel.set('targets'); this.understood.set(true); }
    else if (step === 'draw') this.paletteOpen.set(true);
    else if (step === 'explain') {
      const n = this.doc().nodes.find(x => x.type !== 'client' && !hasNote(x)) ?? this.doc().nodes[0];
      if (n) this.show([n.id]);
    } else if (step === 'review') {
      const f = this.problems()[0];
      if (f?.targets.length) this.show(f.targets);
      else { this.select(null); this.panel.set('coach'); }
    }
  }
  togglePanel(p: Panel): void { this.panel.set(this.panel() === p ? 'none' : p); }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      const root = (this.host.nativeElement.closest('[data-dc-fullscreen]') as HTMLElement | null) ?? this.host.nativeElement;
      await root.requestFullscreen();
    } catch { this.say('Fullscreen isn\'t available here.'); }
  }
  get canFullscreen(): boolean { return typeof document !== 'undefined' && !!document.fullscreenEnabled; }

  reqValue(key: NumericRequirement): number | '' { return this.doc().requirements?.[key] ?? ''; }
  setRequirement(key: NumericRequirement, raw: string): void {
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
    this.zoomPct.set(Math.round(e.scale * 100));
    if (!this.flooring) return;
    this.flooring = false;
    const c = this.canvas();
    // Read-only (a solution): show the whole design, centred, unless it would be unreadably small.
    const floor = this.readonly() ? READONLY_MIN_FIT_SCALE : MIN_FIT_SCALE;
    if (!c || e.scale >= floor) return;
    if (this.readonly()) {
      const r = (this.host.nativeElement.querySelector('f-flow') as HTMLElement | null)?.getBoundingClientRect();
      c.setScale(floor, { x: (r?.width ?? 0) / 2, y: (r?.height ?? 0) / 2 });
      c.redraw();
      return;
    }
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
    const key = e.key.toLowerCase();
    if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    else if (mod && key === 'y') { e.preventDefault(); this.redo(); }
    else if (mod && key === 'd' && this.sketchSel()) { e.preventDefault(); this.duplicateSketch(); }
    else if (mod && (key === 'b' || key === 'i' || key === 'u') && this.textItem()) {
      e.preventDefault(); this.applyFormat(this.textItem()!.id, key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline');
    }
    else if (mod && e.shiftKey && /^[<>,.]$/.test(e.key) && this.textItem()) {
      e.preventDefault(); this.applyFormat(this.textItem()!.id, e.key === '>' || e.key === '.' ? 'bigger' : 'smaller');
    }
    else if (e.key === 'Enter' && this.textItem() && !this.editingId()) { e.preventDefault(); this.startEditText(this.textItem()!.id); }
    else if (e.key === 'Escape') {
      if (this.colorOpen()) this.colorOpen.set(false);
      else if (this.wireColorOpen()) this.wireColorOpen.set(false);
      else if (this.iconPickerOpen()) this.iconPickerOpen.set(false);
      else if (this.paletteOpen()) this.paletteOpen.set(false);
      else if (this.tool() !== 'select') this.setTool('select');
      else if (this.sketchSel()) this.sketchSel.set(null);
    }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && this.sketchSel() && !this.readonly()) { e.preventDefault(); this.deleteSketch(); }
    else if (!mod && !e.altKey && key === 'f') { e.preventDefault(); this.fit(); }
    else if (!mod && !e.altKey && !this.readonly()) {
      const tool = TOOLS.find(x => x.key.toLowerCase() === key);
      if (tool) { e.preventDefault(); this.setTool(tool.tool); }
    }
  }

  // ── Drawing ───────────────────────────────────────────────────────────────
  setTool(tool: DrawTool): void {
    if (this.readonly()) return;
    this.paletteOpen.set(false);
    this.editingId.set(null);
    if (tool === 'icon') {
      // Icons: pick one first, then click or drag on the canvas to place it.
      this.iconPickerOpen.set(!this.iconPickerOpen() || this.tool() !== 'icon');
      if (this.iconPickerOpen()) void loadBrandIcons();
      if (!this.pendingIcon()) { this.tool.set('select'); if (!this.iconPickerOpen()) return; }
      else this.tool.set('icon');
      return;
    }
    this.iconPickerOpen.set(false);
    this.pendingIcon.set(null);
    this.tool.set(tool);
    if (tool !== 'select') { this.sketchSel.set(null); this.select(null); }
  }
  iconLabel(id: string | undefined): string {
    if (isBrandIconId(id)) return brandIcon(id)?.label ?? brandFallbackLabel(id!);
    return sketchIcon(id)?.label ?? 'Icon';
  }
  brandProvider(id: string | undefined): string {
    const p = brandIcon(id)?.provider;
    return p ? (PROVIDERS.find(x => x.key === p)?.label ?? '') : '';
  }
  pickIcon(ic: PickerIcon): void {
    this.pendingIcon.set(ic.id);
    this.iconPickerOpen.set(false);
    this.iconQuery.set('');
    this.tool.set('icon');
    this.sketchSel.set(null);
    this.select(null);
    this.say(`${ic.label}: click or drag on the canvas to place it.`);
  }

  private toCanvas(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const f = this.flow();
    return f ? f.getPositionInFlow({ x: e.clientX, y: e.clientY }) : { x: e.clientX, y: e.clientY };
  }
  private track(onMove: (e: PointerEvent) => void, onUp: (e: PointerEvent) => void): void {
    this.stopGesture?.();
    const move = (e: PointerEvent) => onMove(e);
    const up = (e: PointerEvent) => { this.stopGesture?.(); onUp(e); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.stopGesture = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      this.stopGesture = null;
    };
  }

  /** The draw surface (over the canvas while a drawing tool is active). */
  onDrawDown(e: PointerEvent): void {
    const tool = this.tool();
    if (this.readonly() || tool === 'select' || e.button > 0) return;
    e.preventDefault();
    const start = this.toCanvas(e);
    const kind: SketchKind = tool === 'wire' ? 'arrow' : tool;
    const base: SketchItem = { id: '_draft', kind, x: Math.round(start.x), y: Math.round(start.y), color: this.drawColor() };
    if (hasBox(kind)) Object.assign(base, { w: 1, h: 1 });
    if (isConnector(kind)) {
      base.points = [0, 0, 0, 0];
      if (tool === 'wire' && this.wireRoute() !== 'straight') base.route = this.wireRoute();
      // Starting on a shape attaches the wire to it (it then follows the shape); on a side anchor, to that side.
      const from = attachTarget(this.wireItems(), start);
      if (from) this.startFrom(base, from.id, anchorAt(from, start));
    }
    if (kind === 'pen') base.points = [0, 0];
    // Icons keep their own colours (official icons) or their group colour (generic ones).
    if (kind === 'icon') { base.icon = this.pendingIcon() ?? 'Box'; delete base.color; }
    this.draft.set(base);
    this.gesture = { mode: 'draw', start };
    this.track(ev => this.onDrawMove(ev), () => this.onDrawUp());
  }
  private startFrom(base: SketchItem, id: string, side: SketchSide | null): void {
    base.from = id;
    if (side) base.fromSide = side;
    this.linkTargets.set([id]);
    this.anchorIds.set([id]);
    this.activeAnchor.set(side ? { id, side } : null);
  }
  /** The selected drawn shape or block: it shows quick-connect dots (select tool only). */
  readonly connectFrom = computed<SketchItem | null>(() => {
    if (this.readonly() || this.tool() !== 'select' || this.editingId()) return null;
    const k = this.selectedSketch(), n = this.selectedNode();
    if (k && hasBox(k.kind)) return k;
    return n ? this.blockBoxes().find(b => b.id === '@' + n.id) ?? null : null;
  });
  /** Dragging a quick-connect dot draws a wire from that side, without switching tools. */
  onQuickWire(q: { event: PointerEvent; id: string; side: SketchSide }): void {
    const box = this.wireItems().find(b => b.id === q.id);
    if (!box || this.readonly()) return;
    const start = anchorPoint(box, q.side);
    const base: SketchItem = { id: '_draft', kind: 'arrow', x: Math.round(start.x), y: Math.round(start.y), color: this.drawColor(), points: [0, 0, 0, 0] };
    if (this.wireRoute() !== 'straight') base.route = this.wireRoute();
    this.startFrom(base, q.id, q.side);
    this.draft.set(base);
    this.gesture = { mode: 'draw', start, quick: true };
    this.track(ev => this.onDrawMove(ev), () => this.onDrawUp());
  }
  /** Wire tool: hovering a shape shows its side anchors (start on one to pin that side). */
  onDrawHover(e: PointerEvent): void {
    const tool = this.tool();
    if (this.gesture || !(tool === 'wire' || tool === 'arrow' || tool === 'line')) return;
    const p = this.toCanvas(e), t = attachTarget(this.wireItems(), p), side = t ? anchorAt(t, p) : null;
    const ids = t ? [t.id] : [];
    if (ids.join() !== this.anchorIds().join()) this.anchorIds.set(ids);
    const a = this.activeAnchor();
    if ((a?.id ?? null) !== (side ? t!.id : null) || (a?.side ?? null) !== side) this.activeAnchor.set(t && side ? { id: t.id, side } : null);
  }
  clearHover(): void { if (!this.gesture) { this.anchorIds.set([]); this.activeAnchor.set(null); } }
  private onDrawMove(e: PointerEvent): void {
    const d = this.draft(), g = this.gesture;
    if (!d || !g) return;
    const p = this.toCanvas(e);
    let dx = p.x - g.start.x, dy = p.y - g.start.y;
    if (hasBox(d.kind)) {
      if (e.shiftKey || d.kind === 'icon') { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
      this.draft.set({ ...d, x: Math.round(Math.min(g.start.x, g.start.x + dx)), y: Math.round(Math.min(g.start.y, g.start.y + dy)), w: Math.round(Math.abs(dx)), h: Math.round(Math.abs(dy)) });
    } else if (d.kind === 'pen') {
      const pts = d.points!;
      const lx = pts[pts.length - 2], ly = pts[pts.length - 1];
      if ((dx - lx) ** 2 + (dy - ly) ** 2 >= 4) this.draft.set({ ...d, points: [...pts, Math.round(dx), Math.round(dy)] });
    } else {
      if (e.shiftKey) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); dx = len * Math.cos(a); dy = len * Math.sin(a); }
      const to = attachTarget(this.wireItems(), p, d.from);
      const side = to ? anchorAt(to, p) : null;
      const next: SketchItem = { ...d, points: [0, 0, Math.round(dx), Math.round(dy)] };
      if (to) next.to = to.id; else delete next.to;
      if (side) next.toSide = side; else delete next.toSide;
      this.draft.set(next);
      this.linkTargets.set([d.from, to?.id].filter((x): x is string => !!x));
      this.anchorIds.set([d.from, to?.id].filter((x): x is string => !!x));
      this.activeAnchor.set(to && side ? { id: to.id, side } : null);
    }
  }
  private onDrawUp(): void {
    const d = this.draft(), quick = this.gesture?.quick;
    this.draft.set(null);
    this.gesture = null;
    this.linkTargets.set([]);
    this.anchorIds.set([]);
    this.activeAnchor.set(null);
    if (!d) return;
    // A click on a quick-connect dot without dragging draws nothing.
    if (quick && !d.to && Math.hypot(d.points![2], d.points![3]) < 8) return;
    const item: Omit<SketchItem, 'id'> & { id?: string } = { ...d };
    delete item.id;
    if (hasBox(d.kind) && (d.w ?? 0) < 8 && (d.h ?? 0) < 8) Object.assign(item, DEFAULT_BOX[d.kind]);
    if (isConnector(d.kind)) {
      const joined = !!d.from && !!d.to && d.from !== d.to;
      if (!joined) { delete item.to; delete item.toSide; }
      if (!joined && Math.hypot(d.points![2], d.points![3]) < 8) item.points = [0, 0, 140, 0];
    }
    if (d.kind === 'pen') {
      if (d.points!.length < 4) return;
      item.points = simplifyStroke(d.points!);
    }
    this.addSketch(item as Omit<SketchItem, 'id'>);
  }
  private addSketch(item: Omit<SketchItem, 'id'>): void {
    const r = addSketchItem(this.sketch(), item);
    if (!r.id) {
      this.say(this.sketch().length >= MAX_SKETCH_ITEMS
        ? `A design can have at most ${MAX_SKETCH_ITEMS} drawings.`
        : 'The drawings are too big to save. Remove a few long pen strokes first.');
      return;
    }
    this.commit({ ...this.doc(), sketch: r.items }, `${this.sketchLabel(item as SketchItem)} added.`);
    if (item.kind !== 'pen') {
      this.tool.set('select');
      this.pendingIcon.set(null);
      this.sketchSel.set(r.id);
      if (item.kind === 'text' || item.kind === 'note') this.editingId.set(r.id);
    }
  }

  /** A pointer-down on a drawing or one of its handles (select tool). */
  onSketchPointer(p: SketchPointer): void {
    if (this.readonly()) return;
    const item = this.sketch().find(s => s.id === p.id);
    if (!item) return;
    if (this.selected()) this.select(null);
    this.sketchSel.set(item.id);
    if (this.editingId() && this.editingId() !== item.id) this.editingId.set(null);
    (this.host.nativeElement.querySelector('f-flow') as HTMLElement | null)?.focus({ preventScroll: true });
    this.gesture = { mode: 'edit', start: this.toCanvas(p.event), id: item.id, handle: p.handle, orig: item };
    this.track(ev => this.onEditMove(ev), () => this.onEditUp());
  }
  private onEditMove(e: PointerEvent): void {
    const g = this.gesture;
    if (!g?.orig) return;
    const p = this.toCanvas(e), o = g.orig;
    const dx = Math.round(p.x - g.start.x), dy = Math.round(p.y - g.start.y);
    if (!g.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    g.moved = true;
    let next: SketchItem;
    const items = this.wireItems();
    const h = g.handle ?? 'move', curvy = isConnector(o.kind) && o.route !== 'elbow';
    if (curvy && (/^[va]\d+$/.test(h) || h === 'mid' || (h === 'move' && (o.from || o.to)))) {
      // Bend points: drag one to move it; drag a "+" (or the wire itself) to add one there. The wire passes through them.
      const via = viaOf(o), pt = { x: Math.round(p.x), y: Math.round(p.y) };
      if (h.startsWith('v')) via[+h.slice(1)] = pt;
      else {
        if (via.length >= MAX_WIRE_POINTS) { this.say(`A wire can have at most ${MAX_WIRE_POINTS} bend points.`); this.gesture = null; return; }
        const at = h.startsWith('a') ? +h.slice(1) : nearestPart(connectorGeometry(o, items), g.start);
        via.splice(at, 0, pt);
      }
      next = { ...o, via: flatVia(via), bend: undefined };
    } else if (isConnector(o.kind) && (h === 'mid' || h === 'move') && (o.from || o.to)) {
      // Elbow: the middle part follows the pointer.
      const geo = connectorGeometry(o, items);
      next = { ...o, bend: bendThrough(o, { x: geo.mid.x + dx, y: geo.mid.y + dy }, items) };
    } else if (h === 'move') next = { ...o, x: o.x + dx, y: o.y + dy, ...(o.via ? { via: o.via.map((v, i) => v + (i % 2 ? dy : dx)) } : {}) };
    else if (g.handle === 'p0' || g.handle === 'p1') {
      // Drag an end: it attaches to the shape under the pointer, or comes loose where it is dropped.
      const end = g.handle === 'p0' ? 'from' : 'to', other = g.handle === 'p0' ? o.to : o.from;
      const geo = connectorGeometry(o, items);
      const pts = [geo.p0.x - o.x, geo.p0.y - o.y, geo.p1.x - o.x, geo.p1.y - o.y].map(Math.round);
      const i = g.handle === 'p0' ? 0 : 2;
      pts[i] = Math.round(p.x - o.x); pts[i + 1] = Math.round(p.y - o.y);
      const target = attachTarget(items, p, other);
      const side = target ? anchorAt(target, p) : null, sideKey = end === 'from' ? 'fromSide' : 'toSide';
      next = { ...o, points: pts, [end]: target?.id };
      if (!target) delete next[end];
      if (side) next[sideKey] = side; else delete next[sideKey];
      this.linkTargets.set([other, target?.id].filter((x): x is string => !!x));
      this.anchorIds.set(target ? [target.id] : []);
      this.activeAnchor.set(target && side ? { id: target.id, side } : null);
    } else {
      // Corner resize: the opposite corner stays put.
      const left = g.handle === 'nw' || g.handle === 'sw', top = g.handle === 'nw' || g.handle === 'ne';
      const x1 = left ? o.x + dx : o.x, x2 = left ? o.x + o.w! : o.x + o.w! + dx;
      const y1 = top ? o.y + dy : o.y, y2 = top ? o.y + o.h! : o.y + o.h! + dy;
      let w = Math.max(8, Math.abs(x2 - x1)), h = Math.max(8, Math.abs(y2 - y1));
      if (o.kind === 'icon' || e.shiftKey) { const m = Math.max(w, h); w = m; h = m; }
      next = { ...o, x: Math.min(x1, x2), y: Math.min(y1, y2), w, h };
      if (o.kind === 'icon' || e.shiftKey) { next.x = left ? o.x + o.w! - w : o.x; next.y = top ? o.y + o.h! - h : o.y; }
    }
    this.dragPreview.set(next);
  }
  private onEditUp(): void {
    const g = this.gesture, p = this.dragPreview();
    this.gesture = null;
    this.dragPreview.set(null);
    this.linkTargets.set([]);
    this.anchorIds.set([]);
    this.activeAnchor.set(null);
    if (!g?.moved || !p || !g.id) return;
    const patch: Partial<SketchItem> = { x: p.x, y: p.y, w: p.w, h: p.h, points: p.points };
    if (isConnector(p.kind)) Object.assign(patch, { from: p.from, to: p.to, fromSide: p.fromSide, toSide: p.toSide, route: p.route, bend: p.bend, via: p.via });
    this.commit({ ...this.doc(), sketch: updateSketchItem(this.sketch(), g.id, patch) });
  }

  /** Mouse wheel over the draw surface still zooms the canvas. */
  forwardWheel(e: WheelEvent): void {
    const el = this.host.nativeElement.querySelector('f-flow') as HTMLElement | null;
    if (!el) return;
    e.preventDefault();
    el.dispatchEvent(new WheelEvent('wheel', e));
  }

  startEditText(id: string): void {
    const s = this.sketch().find(x => x.id === id);
    if (!s || this.readonly()) return;
    if (hasText(s.kind) || isConnector(s.kind)) { this.sketchSel.set(id); this.editingId.set(id); }
  }
  /** Bold, italic, underline, bigger, smaller: from the text bar or the keyboard. */
  applyFormat(id: string, key: TextFormatKey): void {
    const s = this.sketch().find(x => x.id === id);
    if (!s || !hasText(s.kind) || this.readonly()) return;
    if (key === 'bigger' || key === 'smaller') this.setSketch(id, { fontSize: stepFont(fontPx(s), key === 'bigger' ? 1 : -1), size: undefined });
    else this.setSketch(id, { [key]: !s[key] || undefined });
  }
  setFontSize(id: string, value: string): void {
    const n = Math.round(Number(value));
    if (!isFinite(n) || n <= 0) return;
    this.setSketch(id, { fontSize: Math.min(MAX_FONT_PX, Math.max(MIN_FONT_PX, n)), size: undefined });
  }
  /** Buttons in the text bar don't take focus, so typing in the text box can continue. */
  keepEditing(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (!/^(INPUT|SELECT|OPTION)$/.test(t.tagName)) e.preventDefault();
  }
  onTextDone(e: { id: string; text: string }): void {
    if (this.editingId() !== e.id) return;
    this.editingId.set(null);
    this.setSketch(e.id, { text: e.text.slice(0, MAX_SKETCH_TEXT) });
  }
  setSketch(id: string, patch: Partial<Omit<SketchItem, 'id' | 'kind'>>): void {
    const next = updateSketchItem(this.sketch(), id, patch);
    if (next === this.sketch() || JSON.stringify(next) === JSON.stringify(this.sketch())) return;
    this.commit({ ...this.doc(), sketch: next });
    if (patch.color) this.drawColor.set(patch.color);
  }
  setSketchColor(c: SketchColor): void {
    this.drawColor.set(c);
    const s = this.selectedSketch();
    if (s) this.setSketch(s.id, { color: c });
  }
  setSketchSize(id: string, size: SketchSize): void { this.setSketch(id, { size }); }
  /** Straight, curved or right-angle (elbow). A new curve gets a gentle default bend. */
  setRoute(id: string, route: SketchRoute): void {
    const s = this.sketch().find(x => x.id === id);
    if (!s) return;
    const bend = route === 'curve' && !s.via ? defaultBend(s, this.wireItems()) : undefined;
    this.wireRoute.set(route);
    this.setSketch(id, { route: route === 'straight' ? undefined : route, bend });
  }
  routeOf(s: SketchItem): SketchRoute { return s.route ?? 'straight'; }
  readonly routes: readonly { key: SketchRoute; label: string; icon: string }[] = [
    { key: 'curve', label: 'Curved', icon: 'M4 19c9 0 7-14 16-14' },
    { key: 'elbow', label: 'Elbow', icon: 'M4 19h8V5h8' },
    { key: 'straight', label: 'Straight', icon: 'M4 19 20 5' },
  ];
  // ── Wire bar ──────────────────────────────────────────────────────────────
  setWireWidth(id: string, dir: 1 | -1): void {
    const s = this.sketch().find(x => x.id === id);
    if (!s) return;
    const w = Math.min(MAX_WIRE_WIDTH, Math.max(MIN_WIRE_WIDTH, wireWidth(s) + dir));
    this.setSketch(id, { width: w === 2 ? undefined : w });
  }
  toggleHead(id: string, end: 'start' | 'end'): void {
    const s = this.sketch().find(x => x.id === id);
    if (!s) return;
    const h = headsOf(s);
    this.setSketch(id, { heads: end === 'start' ? headsValue(!h.start, h.end) : headsValue(h.start, !h.end) });
  }
  reverseWire(id: string): void {
    const s = this.sketch().find(x => x.id === id);
    if (s) { this.setSketch(id, reversedWire(s)); this.say('Direction reversed.'); }
  }
  /** Back to the automatic route: the facing sides, no bend points. */
  tidyWire(id: string): void {
    this.setSketch(id, { bend: undefined, via: undefined, fromSide: undefined, toSide: undefined });
    this.say('Wire tidied.');
  }
  removeVia(e: { id: string; index: number }): void {
    const s = this.sketch().find(x => x.id === e.id);
    if (!s) return;
    const via = viaOf(s);
    via.splice(e.index, 1);
    this.setSketch(e.id, { via: flatVia(via) });
    this.say('Bend point removed.');
  }
  setWireColor(id: string, c: SketchColor): void { this.setSketch(id, { color: c }); this.wireColorOpen.set(false); }
  wireLabelSize(id: string, dir: 1 | -1): void {
    const s = this.sketch().find(x => x.id === id);
    if (s) this.setSketch(id, { fontSize: stepFont(fontPx(s), dir) });
  }

  deleteSketch(): void {
    const id = this.sketchSel();
    if (!id) return;
    const label = KIND_LABEL[this.selectedSketch()?.kind ?? 'rect'];
    this.sketchSel.set(null);
    this.editingId.set(null);
    this.commit({ ...this.doc(), sketch: removeSketchItem(this.sketch(), id) }, `${label} deleted.`);
  }
  duplicateSketch(): void {
    const id = this.sketchSel();
    if (!id) return;
    const r = duplicateSketchItem(this.sketch(), id);
    if (!r.id) { this.say(`A design can have at most ${MAX_SKETCH_ITEMS} drawings.`); return; }
    this.commit({ ...this.doc(), sketch: r.items }, 'Duplicated.');
    this.sketchSel.set(r.id);
  }
  reorderSketch(where: 'front' | 'back'): void {
    const id = this.sketchSel();
    if (id) this.commit({ ...this.doc(), sketch: reorderSketchItem(this.sketch(), id, where) }, where === 'front' ? 'Brought to front.' : 'Sent to back.');
  }
  clearSketch(): void {
    if (!this.sketch().length) return;
    this.sketchSel.set(null);
    this.commit({ ...this.doc(), sketch: [] }, 'All drawings removed. Undo brings them back.');
  }
  sketchLabel(s: SketchItem): string {
    if (s.kind === 'arrow' && s.route && s.route !== 'straight') return 'Wire';
    return s.kind === 'icon' ? this.iconLabel(s.icon) : KIND_LABEL[s.kind];
  }
}

function readGuideOpen(): boolean {
  try { return localStorage.getItem(GUIDE_KEY) !== '0'; } catch { return true; }
}

/** Can a request from a Client reach a data store by following the arrows? */
function reachesStore(d: DesignDoc): boolean {
  const seen = new Set(d.nodes.filter(n => n.type === 'client').map(n => n.id));
  const queue = [...seen];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of d.edges) if (e.from === id && !seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
  }
  return d.nodes.some(n => seen.has(n.id) && (CATALOG[n.type].store || n.type === 'externalService'));
}
