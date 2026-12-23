import { CdkDrag, CdkDragDrop, CdkDragPreview, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { MarketingApi } from '../../../core/marketing-api';
import { NodeType, Workflow, WorkflowEdge, WorkflowNode } from '../../../core/models';
import { PresenterService } from '../../../core/presenter.service';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { streamText } from '../../../shared/dialogs';
import { AppDatePipe } from '../../../shared/format';
import { PageHeader, Skeleton } from '../../../shared/ui';
import { pageLoading } from '../../../shared/util';
import {
  AI_RECIPES, AiRecipe, CONDITIONS, EVENTS, FILTER_FIELDS, GRID, Issue, NODE_DEFS, NODE_H, NODE_W, NodeDef, PEOPLE, STAGE_OPTIONS,
  autoLayout, defOf, makesCycle, matchRecipe, validate,
} from './workflow-defs';

type Sel = { kind: 'node' | 'edge'; id: string } | null;
interface Link { from: string; branch?: 'yes' | 'no'; x1: number; y1: number; x2: number; y2: number }

const blank = (): Workflow => ({ id: `wf-${Date.now().toString(36)}`, name: 'Untitled workflow', description: '', isTemplate: false, nodes: [], edges: [] });
const edgeId = (e: WorkflowEdge) => `${e.from}>${e.to}`;

@Component({
  selector: 'app-workflow-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CdkDrag, CdkDragPreview, CdkDropList, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule, PageHeader, Skeleton, AppDatePipe],
  templateUrl: './workflow-builder.html',
  styleUrl: './workflow-builder.scss',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class WorkflowBuilder {
  protected readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  protected readonly presenter = inject(PresenterService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly loading = pageLoading();
  /** ?id=wf-… opens a saved workflow (bound from the query string). */
  readonly id = input<string>();

  protected readonly W = NODE_W;
  protected readonly H = NODE_H;
  protected readonly events = EVENTS;
  protected readonly conditions = CONDITIONS;
  protected readonly fields = FILTER_FIELDS;
  protected readonly stages = STAGE_OPTIONS;
  protected readonly people = PEOPLE;
  protected readonly recipes = AI_RECIPES;
  protected readonly defOf = defOf;

  protected readonly wf = signal<Workflow>(blank());
  protected readonly dirty = signal(false);
  protected readonly sel = signal<Sel>(null);
  protected readonly zoom = signal(1);
  protected readonly pan = signal({ x: 0, y: 0 });
  protected readonly link = signal<Link | null>(null);
  protected readonly running = signal<string | null>(null);
  protected readonly showIssues = signal(false);
  protected readonly paletteQuery = signal('');
  protected readonly aiText = signal('');
  protected readonly aiBusy = signal(false);
  protected readonly aiNote = signal('');

  private readonly canvas = viewChild<ElementRef<HTMLElement>>('canvas');
  private timers: ReturnType<typeof setTimeout>[] = [];
  private initialised = false;

  protected readonly palette = computed(() => {
    const q = this.paletteQuery().toLowerCase().trim();
    return NODE_DEFS.filter((d) => !q || `${d.label} ${d.hint}`.toLowerCase().includes(q));
  });
  protected readonly templates = computed(() => this.api.state().automation.workflows.filter((w) => w.isTemplate));
  protected readonly saved = computed(() => this.api.state().automation.workflows.filter((w) => !w.isTemplate));
  protected readonly msgTemplates = computed(() => this.api.state().automation.templates);
  protected readonly waTemplates = computed(() => this.msgTemplates().filter((t) => t.channel === 'whatsapp'));
  protected readonly emailTemplates = computed(() => this.msgTemplates().filter((t) => t.channel === 'email'));
  private readonly paused = computed(() => this.msgTemplates().filter((t) => t.status.startsWith('Paused')).map((t) => t.name));

  protected readonly issues = computed(() => validate(this.wf(), this.paused()));
  protected readonly issueNodes = computed(() => new Set(this.issues().map((i) => i.nodeId).filter(Boolean) as string[]));
  protected readonly linkedAutomation = computed(() => this.api.state().automation.automations.find((a) => a.workflowId === this.wf().id) ?? null);

  protected readonly selNode = computed(() => {
    const s = this.sel();
    return s?.kind === 'node' ? this.wf().nodes.find((n) => n.id === s.id) ?? null : null;
  });
  protected readonly selEdge = computed(() => {
    const s = this.sel();
    return s?.kind === 'edge' ? this.wf().edges.find((e) => edgeId(e) === s.id) ?? null : null;
  });

  protected readonly paths = computed(() => {
    const nodes = new Map(this.wf().nodes.map((n) => [n.id, n]));
    return this.wf().edges.flatMap((e) => {
      const a = nodes.get(e.from), b = nodes.get(e.to);
      if (!a || !b) return [];
      const p1 = this.outPort(a, e.branch), p2 = this.inPort(b);
      return [{ id: edgeId(e), edge: e, d: this.curve(p1.x, p1.y, p2.x, p2.y), lx: p1.x + 14, ly: p1.y + (e.branch === 'no' ? 16 : -8), mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 }];
    });
  });
  protected readonly linkPath = computed(() => {
    const l = this.link();
    return l ? this.curve(l.x1, l.y1, l.x2, l.y2) : '';
  });

  constructor() {
    effect(() => {
      if (this.loading() || this.initialised) return;
      this.initialised = true;
      untracked(() => {
        const wf = this.api.state().automation.workflows.find((w) => w.id === this.id());
        if (wf) this.open(wf); else setTimeout(() => this.fit());
      });
    });
    inject(DestroyRef).onDestroy(() => this.cancelTimers());
  }

  // ---------- geometry ----------
  private curve(x1: number, y1: number, x2: number, y2: number) {
    const dx = Math.max(40, Math.abs(x2 - x1) / 2);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  }
  private outPort(n: WorkflowNode, branch?: 'yes' | 'no') {
    return { x: n.x + NODE_W, y: n.y + (branch === 'yes' ? NODE_H * 0.3 : branch === 'no' ? NODE_H * 0.72 : NODE_H / 2) };
  }
  private inPort(n: WorkflowNode) {
    return { x: n.x, y: n.y + NODE_H / 2 };
  }
  private toWorld(clientX: number, clientY: number) {
    const r = this.canvas()!.nativeElement.getBoundingClientRect();
    const z = this.zoom(), p = this.pan();
    return { x: (clientX - r.left - p.x) / z, y: (clientY - r.top - p.y) / z };
  }
  private snap(v: number) {
    return Math.round(v / GRID) * GRID;
  }
  private drag(onMove: (ev: PointerEvent) => void, onUp?: (ev: PointerEvent) => void) {
    const move = (ev: PointerEvent) => onMove(ev);
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      onUp?.(ev);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // ---------- state helpers ----------
  private edit(fn: (wf: Workflow) => Workflow) {
    this.wf.update(fn);
    this.dirty.set(true);
  }
  label(n: WorkflowNode) {
    return String(n.config['label'] ?? defOf(n.type).label);
  }
  nodeName(id: string) {
    const n = this.wf().nodes.find((x) => x.id === id);
    return n ? this.label(n) : '–';
  }
  private nextId() {
    const max = Math.max(0, ...this.wf().nodes.map((n) => Number(n.id.replace(/\D/g, '')) || 0));
    return `n${max + 1}`;
  }
  private addNode(type: NodeType, x: number, y: number) {
    if (type === 'trigger' && this.wf().nodes.some((n) => n.type === 'trigger')) {
      this.toast.show('A workflow can have only one Trigger', { kind: 'warn' });
      return;
    }
    const node: WorkflowNode = { id: this.nextId(), type, x: this.snap(Math.max(0, x)), y: this.snap(Math.max(0, y)), config: { ...defOf(type).defaults } };
    this.edit((w) => ({ ...w, nodes: [...w.nodes, node] }));
    this.sel.set({ kind: 'node', id: node.id });
    return node;
  }

  // ---------- palette ----------
  noEnter = () => false;
  onDrop(e: CdkDragDrop<unknown>) {
    if (e.previousContainer === e.container) return;
    const p = this.toWorld(e.dropPoint.x, e.dropPoint.y);
    this.addNode(e.item.data as NodeType, p.x - NODE_W / 2, p.y - NODE_H / 2);
  }
  /** Click / Enter on a palette item: place it after the last node and connect it. */
  addFromPalette(def: NodeDef) {
    const nodes = this.wf().nodes;
    const last = this.selNode() ?? nodes[nodes.length - 1];
    const n = this.addNode(def.type, last ? last.x + 230 : 60, last ? last.y : 160);
    if (n && last && last.type !== 'branch' && n.type !== 'trigger' && !this.wf().edges.some((e) => e.from === last.id)) this.connect(last.id, n.id);
  }

  // ---------- node move / connect / pan ----------
  startMove(ev: PointerEvent, n: WorkflowNode) {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    this.sel.set({ kind: 'node', id: n.id });
    const z = this.zoom(), sx = ev.clientX, sy = ev.clientY, nx = n.x, ny = n.y;
    this.drag((m) => {
      const x = this.snap(Math.max(0, nx + (m.clientX - sx) / z)), y = this.snap(Math.max(0, ny + (m.clientY - sy) / z));
      const cur = this.wf().nodes.find((k) => k.id === n.id);
      if (cur && (cur.x !== x || cur.y !== y)) this.edit((w) => ({ ...w, nodes: w.nodes.map((k) => (k.id === n.id ? { ...k, x, y } : k)) }));
    });
  }
  startLink(ev: PointerEvent, n: WorkflowNode, branch?: 'yes' | 'no') {
    ev.stopPropagation();
    ev.preventDefault();
    const p = this.outPort(n, branch);
    this.link.set({ from: n.id, branch, x1: p.x, y1: p.y, x2: p.x, y2: p.y });
    this.drag(
      (m) => { const w = this.toWorld(m.clientX, m.clientY); this.link.update((l) => (l ? { ...l, x2: w.x, y2: w.y } : l)); },
      (u) => {
        const target = (document.elementFromPoint(u.clientX, u.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-node]')?.dataset['node'];
        this.link.set(null);
        if (target && target !== n.id) this.connect(n.id, target, branch);
      },
    );
  }
  connect(from: string, to: string, branch?: 'yes' | 'no') {
    const w = this.wf();
    const target = w.nodes.find((n) => n.id === to);
    if (!target || from === to) return;
    if (target.type === 'trigger') return this.toast.show('Nothing can lead into the Trigger', { kind: 'warn' });
    const others = w.edges.filter((e) => !(e.from === from && (e.branch ?? null) === (branch ?? null)) && !(e.from === from && e.to === to));
    if (makesCycle(others, from, to)) return this.toast.show('That connection would create a loop', { kind: 'warn' });
    this.edit((x) => ({ ...x, edges: [...others, { from, to, ...(branch ? { branch } : {}) }] }));
  }
  startPan(ev: PointerEvent) {
    if (ev.button !== 0 || (ev.target as HTMLElement).closest('.wnode, .edge, .canvas__hud, .canvas__empty')) return;
    this.sel.set(null);
    const sx = ev.clientX, sy = ev.clientY, p0 = this.pan();
    this.drag((m) => this.pan.set({ x: p0.x + m.clientX - sx, y: p0.y + m.clientY - sy }));
  }
  onWheel(ev: WheelEvent) {
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) {
      this.zoomAt(this.zoom() * (ev.deltaY < 0 ? 1.1 : 0.9), ev.clientX, ev.clientY);
    } else {
      this.pan.update((p) => ({ x: p.x - ev.deltaX, y: p.y - ev.deltaY }));
    }
  }
  zoomAt(z: number, clientX?: number, clientY?: number) {
    const el = this.canvas()?.nativeElement;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = (clientX ?? r.left + r.width / 2) - r.left, cy = (clientY ?? r.top + r.height / 2) - r.top;
    const nz = Math.min(1.6, Math.max(0.4, z)), oz = this.zoom(), p = this.pan();
    this.pan.set({ x: cx - ((cx - p.x) * nz) / oz, y: cy - ((cy - p.y) * nz) / oz });
    this.zoom.set(nz);
  }
  fit() {
    const el = this.canvas()?.nativeElement;
    const nodes = this.wf().nodes;
    if (!el) return;
    if (!nodes.length) { this.zoom.set(1); this.pan.set({ x: 0, y: 0 }); return; }
    const minX = Math.min(...nodes.map((n) => n.x)), minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + NODE_W)), maxY = Math.max(...nodes.map((n) => n.y + NODE_H));
    const z = Math.min(1.1, Math.max(0.55, Math.min((el.clientWidth - 80) / (maxX - minX), (el.clientHeight - 100) / (maxY - minY))));
    this.zoom.set(z);
    this.pan.set({ x: (el.clientWidth - (maxX - minX) * z) / 2 - minX * z, y: (el.clientHeight - (maxY - minY) * z) / 2 - minY * z + 10 });
  }
  layout() {
    this.edit((w) => ({ ...w, nodes: autoLayout(w.nodes, w.edges) }));
    setTimeout(() => this.fit());
  }

  // ---------- keyboard ----------
  onKey(ev: KeyboardEvent) {
    const t = ev.target as HTMLElement;
    if (t.closest('input, textarea, mat-select, .mat-mdc-select-panel, [contenteditable]')) return;
    const s = this.sel();
    if (!s) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); this.deleteSelected(); return; }
    const n = this.selNode();
    const moves: Record<string, [number, number]> = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] };
    if (n && moves[ev.key] && t.closest('.wnode')) {
      ev.preventDefault();
      const [dx, dy] = moves[ev.key];
      this.edit((w) => ({ ...w, nodes: w.nodes.map((k) => (k.id === n.id ? { ...k, x: Math.max(0, k.x + dx), y: Math.max(0, k.y + dy) } : k)) }));
    }
    if (ev.key === 'Escape') this.sel.set(null);
  }
  deleteSelected() {
    const s = this.sel();
    if (!s) return;
    if (s.kind === 'node') this.edit((w) => ({ ...w, nodes: w.nodes.filter((n) => n.id !== s.id), edges: w.edges.filter((e) => e.from !== s.id && e.to !== s.id) }));
    else this.edit((w) => ({ ...w, edges: w.edges.filter((e) => edgeId(e) !== s.id) }));
    this.sel.set(null);
  }
  selectEdge(ev: Event, id: string) {
    ev.stopPropagation();
    this.sel.set({ kind: 'edge', id });
  }

  // ---------- config panel ----------
  setConfig(key: string, value: string | number) {
    const n = this.selNode();
    if (!n) return;
    const patch: Record<string, string | number> = { [key]: value };
    if (key === 'event') patch['label'] = EVENTS.find((e) => e.v === value)?.l ?? value;
    if (key === 'condition') patch['label'] = CONDITIONS.find((c) => c.v === value)?.l ?? value;
    if ((key === 'amount' || key === 'unit') && n.type === 'wait') {
      const amount = Number(key === 'amount' ? value : n.config['amount']), unit = String(key === 'unit' ? value : n.config['unit']);
      patch['label'] = `Wait ${amount} ${amount === 1 ? unit.replace(/s$/, '') : unit}`;
    }
    if (key === 'stage' && n.type === 'crm') patch['label'] = `Move to ${STAGE_OPTIONS.find((s) => s.v === value)?.l ?? value}`;
    if (key === 'to' && n.type === 'notify') patch['label'] = `Notify ${String(value).toLowerCase() === 'lead owner' ? 'lead owner' : value}`;
    this.edit((w) => ({ ...w, nodes: w.nodes.map((k) => (k.id === n.id ? { ...k, config: { ...k.config, ...patch } } : k)) }));
  }
  next(n: WorkflowNode, branch?: 'yes' | 'no') {
    return this.wf().edges.find((e) => e.from === n.id && (e.branch ?? null) === (branch ?? null))?.to ?? '';
  }
  setNext(n: WorkflowNode, to: string, branch?: 'yes' | 'no') {
    if (!to) { this.edit((w) => ({ ...w, edges: w.edges.filter((e) => !(e.from === n.id && (e.branch ?? null) === (branch ?? null))) })); return; }
    this.connect(n.id, to, branch);
  }
  targets(n: WorkflowNode) {
    return this.wf().nodes.filter((k) => k.id !== n.id && k.type !== 'trigger');
  }
  rename(name: string) {
    this.edit((w) => ({ ...w, name }));
  }

  // ---------- open / templates ----------
  open(wf: Workflow) {
    this.cancelTimers();
    this.wf.set(structuredClone(wf));
    this.dirty.set(false);
    this.sel.set(null);
    this.aiNote.set('');
    setTimeout(() => this.fit());
  }
  useTemplate(t: Workflow) {
    this.open({ ...structuredClone(t), id: `wf-${Date.now().toString(36)}`, name: `${t.name} (copy)`, isTemplate: false });
    this.dirty.set(true);
    this.toast.show(`Loaded template “${t.name}” as a new workflow`);
  }
  newBlank() {
    this.open(blank());
  }
  openSaved(w: Workflow) {
    this.open(w);
    this.router.navigate([], { queryParams: { id: w.id }, replaceUrl: true });
  }

  // ---------- save / activate / test ----------
  save() {
    if (!this.wf().name.trim()) return this.toast.show('Give the workflow a name first', { kind: 'warn' });
    this.api.saveWorkflow(this.wf());
    this.dirty.set(false);
    this.toast.show(`Saved “${this.wf().name}”`);
  }
  saveAsTemplate() {
    const w = this.wf();
    if (!w.nodes.length) return this.toast.show('Add some steps before saving a template', { kind: 'warn' });
    this.api.saveWorkflow({ ...structuredClone(w), id: `wf-t${Date.now().toString(36)}`, name: `${w.name} (template)`, isTemplate: true });
    this.toast.show(`Saved as template – it now appears under Templates`);
  }
  activate() {
    if (!this.session.canApprove()) return;
    this.showIssues.set(true);
    if (this.issues().length) return this.toast.show(`Fix ${this.issues().length} issue${this.issues().length > 1 ? 's' : ''} before activating`, { kind: 'warn' });
    const a = this.api.activateWorkflow(this.wf());
    this.dirty.set(false);
    this.toast.show(`“${a.name}” is live in WhatsApp & Email Automation`, { action: 'View', link: '/marketing/automation' });
  }
  testRun() {
    this.showIssues.set(true);
    if (this.issues().length) return this.toast.show('Fix the highlighted issues before a test run', { kind: 'warn' });
    this.cancelTimers();
    const w = this.wf();
    const path: string[] = [];
    let cur = w.nodes.find((n) => n.type === 'trigger')?.id;
    while (cur && !path.includes(cur)) {
      path.push(cur);
      const outs = w.edges.filter((e) => e.from === cur);
      cur = (outs.find((e) => e.branch === 'yes') ?? outs[0])?.to;
    }
    path.forEach((id, i) => this.timers.push(setTimeout(() => this.running.set(id), i * 550)));
    this.timers.push(setTimeout(() => {
      this.running.set(null);
      this.toast.show(`Test run complete – ${path.length} steps for sample lead “Rahul, Sapphire Textile Mills”. Nothing was sent.`);
    }, path.length * 550 + 200));
  }
  private stopStream: () => void = () => undefined;
  private cancelTimers() {
    this.stopStream();
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.running.set(null);
    this.aiBusy.set(false);
  }

  // ---------- “Describe your workflow” (scripted Demo AI) ----------
  async describe(recipe?: AiRecipe) {
    const text = recipe?.prompt ?? this.aiText().trim();
    if (!text || this.aiBusy()) return;
    const { recipe: r, exact } = recipe ? { recipe, exact: true } : matchRecipe(text);
    this.cancelTimers();
    this.aiText.set(text);
    this.aiBusy.set(true);
    this.aiNote.set('');
    const ids = new Map(r.steps.map((s, i) => [s.k, `n${i + 1}`]));
    const nodes: WorkflowNode[] = r.steps.map((s) => ({ id: ids.get(s.k)!, type: s.type, x: 0, y: 0, config: { ...s.config } }));
    const edges: WorkflowEdge[] = r.edges.map(([a, b, br]) => ({ from: ids.get(a)!, to: ids.get(b)!, ...(br ? { branch: br } : {}) }));
    const laid = autoLayout(nodes, edges);
    this.wf.set({ id: `wf-${Date.now().toString(36)}`, name: r.name, description: r.description, isTemplate: false, nodes: [], edges: [] });
    this.sel.set(null);
    this.dirty.set(true);
    // fit to the final shape first, then reveal the steps one by one
    this.wf.update((w) => ({ ...w, nodes: laid }));
    this.fit();
    this.wf.update((w) => ({ ...w, nodes: [] }));
    const fast = this.presenter.safeMode();
    laid.forEach((n, i) => this.timers.push(setTimeout(() => {
      this.wf.update((w) => ({ ...w, nodes: [...w.nodes, n], edges: edges.filter((e) => [...w.nodes, n].some((k) => k.id === e.to) && [...w.nodes, n].some((k) => k.id === e.from)) }));
    }, (fast ? 120 : 320) * (i + 1))));
    this.timers.push(setTimeout(() => {
      const note = exact
        ? `Built ${laid.length} steps from your description. Review the templates and timings, then Activate.`
        : `Demo mode: I matched your request to the closest scripted workflow (“${r.name}”). Edit any step to fit.`;
      this.stopStream = streamText([note], (p) => this.aiNote.set(p[0] ?? ''), () => this.aiBusy.set(false), fast ? 1 : 22);
    }, (fast ? 120 : 320) * (laid.length + 1)));
  }
}
