import { NodeType, Workflow, WorkflowEdge, WorkflowNode } from '../../../core/models';

export const NODE_W = 200;
export const NODE_H = 64;
export const GRID = 20;

export interface NodeDef {
  type: NodeType; label: string; icon: string; color: string; group: 'Start' | 'Logic' | 'Actions'; hint: string;
  defaults: Record<string, string | number>;
}

export const NODE_DEFS: NodeDef[] = [
  { type: 'trigger', label: 'Trigger', icon: 'bolt', color: '#4f46e5', group: 'Start', hint: 'What starts the workflow', defaults: { label: 'New lead created', event: 'lead.created' } },
  { type: 'filter', label: 'Filter', icon: 'filter_alt', color: '#0284c7', group: 'Logic', hint: 'Continue only for matching leads', defaults: { label: 'Source is paid campaign', field: 'source', op: 'is', value: 'Paid campaign' } },
  { type: 'branch', label: 'Branch', icon: 'call_split', color: '#7c3aed', group: 'Logic', hint: 'Split into Yes / No paths', defaults: { label: 'Replied on WhatsApp?', condition: 'whatsapp.replied' } },
  { type: 'wait', label: 'Wait', icon: 'hourglass_empty', color: '#d97706', group: 'Logic', hint: 'Pause before the next step', defaults: { label: 'Wait 1 day', amount: 1, unit: 'days' } },
  { type: 'whatsapp', label: 'WhatsApp', icon: 'chat', color: '#16a34a', group: 'Actions', hint: 'Send an approved template', defaults: { label: 'Send WhatsApp', template: 'welcome_new_lead' } },
  { type: 'email', label: 'Email', icon: 'mail', color: '#0d9488', group: 'Actions', hint: 'Send an email template', defaults: { label: 'Send email', template: 'Welcome – new enquiry' } },
  { type: 'crm', label: 'Update CRM', icon: 'contacts', color: '#db2777', group: 'Actions', hint: 'Move the lead to a stage', defaults: { label: 'Move to Contacted', stage: 'contacted' } },
  { type: 'task', label: 'Create task', icon: 'task_alt', color: '#ea580c', group: 'Actions', hint: 'Assign a follow-up task', defaults: { label: 'Create call task', assignee: 'Lead owner', due: '1 day' } },
  { type: 'notify', label: 'Notify', icon: 'notifications_active', color: '#475569', group: 'Actions', hint: 'Alert a teammate in-app', defaults: { label: 'Notify lead owner', to: 'Lead owner' } },
];
export const defOf = (t: NodeType) => NODE_DEFS.find((d) => d.type === t)!;

export const EVENTS = [
  { v: 'lead.created', l: 'New lead created' }, { v: 'lead.inactive', l: 'No activity for 30 days' }, { v: 'stage.proposal', l: 'Stage changed to Proposal' },
  { v: 'form.webinar', l: 'Form submitted: Webinar' }, { v: 'schedule.monday', l: 'Every Monday 10:00' }, { v: 'amc.expiry', l: '30 days before AMC expiry' }, { v: 'score.75', l: 'Lead score above 75' },
];
export const CONDITIONS = [
  { v: 'whatsapp.replied', l: 'Replied on WhatsApp?' }, { v: 'email.opened', l: 'Opened email?' }, { v: 'proposal.replied', l: 'Replied to proposal?' },
  { v: 'score.75', l: 'Lead score above 75?' }, { v: 'value.5l', l: 'Deal value above ₹5L?' },
];
export const FILTER_FIELDS = [
  { v: 'source', l: 'Source' }, { v: 'industry', l: 'Industry' }, { v: 'city', l: 'City' }, { v: 'stage', l: 'Stage' }, { v: 'value', l: 'Deal value (₹)' }, { v: 'score', l: 'Lead score' },
];
export const STAGE_OPTIONS = [
  { v: 'new', l: 'New' }, { v: 'contacted', l: 'Contacted' }, { v: 'qualified', l: 'Qualified' }, { v: 'proposal', l: 'Proposal' }, { v: 'won', l: 'Won' }, { v: 'lost', l: 'Lost' },
];
export const PEOPLE = ['Lead owner', 'Marketing Head', 'Founder', 'Sales team'];

/** Layered layout: x by longest path from the trigger, y follows the parent; branch Yes goes up, No goes down. */
export function autoLayout(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[] {
  const incoming = new Map<string, WorkflowEdge[]>();
  edges.forEach((e) => incoming.set(e.to, [...(incoming.get(e.to) ?? []), e]));
  const depth = new Map<string, number>();
  const order: string[] = [];
  const roots = nodes.filter((n) => !incoming.has(n.id)).sort((a, b) => (a.type === 'trigger' ? -1 : b.type === 'trigger' ? 1 : 0));
  const visit = (id: string, d: number, seen: Set<string>) => {
    if (seen.has(id)) return;
    if ((depth.get(id) ?? -1) < d) depth.set(id, d);
    if (!order.includes(id)) order.push(id);
    const next = new Set(seen).add(id);
    edges.filter((e) => e.from === id).forEach((e) => visit(e.to, d + 1, next));
  };
  roots.forEach((r) => visit(r.id, 0, new Set()));
  nodes.forEach((n) => { if (!depth.has(n.id)) { depth.set(n.id, 0); order.push(n.id); } });
  const y = new Map<string, number>();
  let orphanY = 0;
  const byDepth = [...order].sort((a, b) => depth.get(a)! - depth.get(b)!);
  for (const id of byDepth) {
    const ins = incoming.get(id) ?? [];
    if (!ins.length) { y.set(id, orphanY); orphanY += 140; continue; }
    const ys = ins.map((e) => (y.get(e.from) ?? 0) + (e.branch === 'yes' ? -100 : e.branch === 'no' ? 100 : 0));
    y.set(id, ys.reduce((s, v) => s + v, 0) / ys.length);
  }
  const minY = Math.min(...[...y.values()]);
  return nodes.map((n) => ({ ...n, x: 60 + depth.get(n.id)! * 230, y: Math.round((y.get(n.id)! - minY + 60) / GRID) * GRID }));
}

/** Returns true when adding from→to would create a cycle. */
export function makesCycle(edges: WorkflowEdge[], from: string, to: string) {
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    edges.filter((e) => e.from === id).forEach((e) => stack.push(e.to));
  }
  return false;
}

export interface Issue { nodeId?: string; text: string }
export function validate(wf: Workflow, pausedTemplates: string[]): Issue[] {
  const issues: Issue[] = [];
  const triggers = wf.nodes.filter((n) => n.type === 'trigger');
  if (!wf.nodes.length) return [{ text: 'The canvas is empty. Add a Trigger to start.' }];
  if (!triggers.length) issues.push({ text: 'Add a Trigger – every workflow needs one starting point.' });
  if (triggers.length > 1) triggers.slice(1).forEach((t) => issues.push({ nodeId: t.id, text: 'Only one Trigger is allowed per workflow.' }));
  for (const n of wf.nodes) {
    const label = String(n.config['label'] ?? defOf(n.type).label);
    const ins = wf.edges.filter((e) => e.to === n.id).length;
    const outs = wf.edges.filter((e) => e.from === n.id);
    if (n.type !== 'trigger' && !ins) issues.push({ nodeId: n.id, text: `“${label}” is not connected – nothing leads into it.` });
    if (n.type === 'trigger' && wf.nodes.length > 1 && !outs.length) issues.push({ nodeId: n.id, text: 'The Trigger is not connected to any step.' });
    if (n.type === 'branch' && (!outs.some((e) => e.branch === 'yes') || !outs.some((e) => e.branch === 'no'))) issues.push({ nodeId: n.id, text: `“${label}” needs both a Yes and a No path.` });
    if (n.type === 'whatsapp' && pausedTemplates.includes(String(n.config['template']))) issues.push({ nodeId: n.id, text: `“${label}” uses a template paused by Meta.` });
    if ((n.type === 'filter' || n.type === 'wait') && ins && !outs.length) issues.push({ nodeId: n.id, text: `“${label}” is a dead end – connect it to a next step.` });
  }
  if (!wf.name.trim()) issues.push({ text: 'Give the workflow a name.' });
  return issues;
}

// ---------- scripted “Describe your workflow” (Demo AI) ----------
type Step = { k: string; type: NodeType; config: Record<string, string | number> };
export interface AiRecipe { id: string; prompt: string; name: string; description: string; steps: Step[]; edges: [string, string, ('yes' | 'no')?][] }

export const AI_RECIPES: AiRecipe[] = [
  {
    id: 'webinar', name: 'Webinar follow-up', description: 'Confirm webinar registrations, send the recording and call engaged attendees.',
    prompt: 'When someone registers for the webinar, confirm on WhatsApp, email the recording a day later and create a call task if they open it',
    steps: [
      { k: 'a', type: 'trigger', config: { label: 'Form submitted: Webinar', event: 'form.webinar' } },
      { k: 'b', type: 'whatsapp', config: { label: 'Confirm registration', template: 'welcome_new_lead' } },
      { k: 'c', type: 'wait', config: { label: 'Wait 1 day', amount: 1, unit: 'days' } },
      { k: 'd', type: 'email', config: { label: 'Email the recording', template: 'Monthly nurture – December' } },
      { k: 'e', type: 'branch', config: { label: 'Opened email?', condition: 'email.opened' } },
      { k: 'f', type: 'task', config: { label: 'Call attendee', assignee: 'Lead owner', due: '1 day' } },
      { k: 'g', type: 'crm', config: { label: 'Keep in nurture (Contacted)', stage: 'contacted' } },
    ],
    edges: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f', 'yes'], ['e', 'g', 'no']],
  },
  {
    id: 'proposal', name: 'Proposal chaser', description: 'Chase proposals with no reply and escalate to the Marketing Head.',
    prompt: 'If a proposal gets no reply in 3 days, send a follow-up email, then alert the Marketing Head if there is still no reply',
    steps: [
      { k: 'a', type: 'trigger', config: { label: 'Stage changed to Proposal', event: 'stage.proposal' } },
      { k: 'b', type: 'wait', config: { label: 'Wait 3 days', amount: 3, unit: 'days' } },
      { k: 'c', type: 'branch', config: { label: 'Replied to proposal?', condition: 'proposal.replied' } },
      { k: 'd', type: 'task', config: { label: 'Book review call', assignee: 'Lead owner', due: '1 day' } },
      { k: 'e', type: 'email', config: { label: 'Send proposal follow-up', template: 'Proposal follow-up' } },
      { k: 'f', type: 'wait', config: { label: 'Wait 2 days', amount: 2, unit: 'days' } },
      { k: 'g', type: 'notify', config: { label: 'Alert Marketing Head', to: 'Marketing Head' } },
    ],
    edges: [['a', 'b'], ['b', 'c'], ['c', 'd', 'yes'], ['c', 'e', 'no'], ['e', 'f'], ['f', 'g']],
  },
  {
    id: 'amc', name: 'AMC renewal (Hindi)', description: 'Remind AMC customers in Hindi and route interested replies to Proposal.',
    prompt: '30 days before an AMC expires, send a Hindi WhatsApp reminder to contracts above ₹1L and move anyone who replies to Proposal',
    steps: [
      { k: 'a', type: 'trigger', config: { label: '30 days before AMC expiry', event: 'amc.expiry' } },
      { k: 'b', type: 'filter', config: { label: 'Contract value above ₹1L', field: 'value', op: '>', value: '100000' } },
      { k: 'c', type: 'whatsapp', config: { label: 'Hindi renewal reminder', template: 'amc_renewal_hi' } },
      { k: 'd', type: 'wait', config: { label: 'Wait 2 days', amount: 2, unit: 'days' } },
      { k: 'e', type: 'branch', config: { label: 'Replied on WhatsApp?', condition: 'whatsapp.replied' } },
      { k: 'f', type: 'crm', config: { label: 'Move to Proposal', stage: 'proposal' } },
      { k: 'g', type: 'task', config: { label: 'Call for renewal', assignee: 'Lead owner', due: '2 days' } },
    ],
    edges: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f', 'yes'], ['e', 'g', 'no']],
  },
];

export function matchRecipe(text: string): { recipe: AiRecipe; exact: boolean } {
  const t = text.toLowerCase();
  const score = (keys: string[]) => keys.filter((k) => t.includes(k)).length;
  const scores = [
    score(['webinar', 'register', 'recording', 'event', 'seminar']),
    score(['proposal', 'quote', 'no reply', 'chase', 'escalat', 'follow-up', 'follow up']),
    score(['amc', 'renew', 'expir', 'hindi', 'contract', 'service']),
  ];
  const best = Math.max(...scores);
  return { recipe: AI_RECIPES[best ? scores.indexOf(best) : 0], exact: best > 0 };
}
