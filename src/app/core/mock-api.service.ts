import { HttpClient } from '@angular/common/http';
import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { addDays, atIST, diffDays, nowIST, shiftDates, todayIST } from './dates';
import { MarketingApi } from './marketing-api';
import { CHANNELS } from './metrics';
import {
  Approval, AppNotification, Automation, Campaign, CampaignStatus, ContentItem, ContentStatus, DemoState, DemoTask,
  ISODate, ISODateTime, Lead, LeadStage, NewCampaignInput, SeedBundle, Workflow,
} from './models';
import { SessionService } from './session.service';

const STORAGE_KEY = 'autrix-demo-state-v1';
const SEED_FILES = ['meta', 'users', 'campaigns', 'leads', 'content', 'comments', 'approvals', 'seo', 'partners', 'automations', 'competitors', 'analytics', 'notifications'] as const;
export const APPROVAL_THRESHOLD = 200_000;

let idCounter = 0;
const uid = (prefix: string) => `${prefix}${Date.now().toString(36).slice(-5)}${(idCounter++).toString(36)}`.toUpperCase();

/** Turns raw seed files into a DemoState whose history ends today (IST). */
export function buildState(seed: SeedBundle, today: ISODate = todayIST()): DemoState {
  const shifted = shiftDates(seed, diffDays(seed.meta.anchorDate, today));
  return { ...shifted, anchorDate: today, salesQueue: [], tasks: [] };
}

/** Re-anchor a persisted state when the demo is opened on a later day. */
export function reanchor(state: DemoState, today: ISODate = todayIST()): DemoState {
  const days = diffDays(state.anchorDate, today);
  return days === 0 ? state : { ...shiftDates(state, days), anchorDate: today };
}

@Injectable({ providedIn: 'root' })
export class MockApiService extends MarketingApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly _state = signal<DemoState | null>(null);
  private readonly _slow = signal(false);
  private seedCache: SeedBundle | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  override readonly state: Signal<DemoState> = computed(() => {
    const s = this._state();
    if (!s) throw new Error('Demo state not loaded');
    return s;
  });
  override readonly today = computed(() => this.state().anchorDate);
  override readonly slowNetwork = this._slow.asReadonly();
  readonly ready = computed(() => this._state() !== null);

  // ---------- lifecycle ----------
  /** Called once at app start: restores the saved demo or loads the seed files. */
  async load(): Promise<void> {
    const saved = this.readSaved();
    if (saved) {
      this._state.set(reanchor(saved));
      return;
    }
    this.init(await this.fetchSeed());
  }

  /** Initialise from an in-memory seed bundle (used by load(), reset() and unit tests). */
  init(seed: SeedBundle, today?: ISODate) {
    this.seedCache = seed;
    this._state.set(buildState(seed, today));
    // Nothing to save yet: the untouched seed is re-fetched on reload; the first change persists.
  }

  override async reset(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ }
    const seed = this.seedCache ?? (await this.fetchSeed());
    this.init(seed);
  }

  override latency(): Promise<void> {
    const ms = this._slow() ? 1500 + Math.random() * 1000 : 200 + Math.random() * 300;
    return new Promise((r) => setTimeout(r, ms));
  }
  override setSlowNetwork(on: boolean) {
    this._slow.set(on);
  }

  private async fetchSeed(): Promise<SeedBundle> {
    const parts = await Promise.all(SEED_FILES.map((f) => firstValueFrom(this.http.get<unknown>(`assets/seed/${f}.json`))));
    const get = <T>(name: (typeof SEED_FILES)[number]) => parts[SEED_FILES.indexOf(name)] as T;
    return {
      meta: get('meta'), users: get('users'), campaigns: get('campaigns'), leads: get('leads'), content: get('content'),
      comments: get('comments'), approvals: get('approvals'), seo: get('seo'), partners: get('partners'),
      automation: get('automations'), competitors: get('competitors'), analytics: get('analytics'), notifications: get('notifications'),
    };
  }

  private readSaved(): DemoState | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as DemoState) : null;
    } catch {
      return null;
    }
  }

  private persist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this._state())); } catch { /* quota / private mode */ }
    }, 150);
  }

  /** Apply a mutation to a structural copy of the state and publish it. */
  private mutate<R>(fn: (s: DemoState) => R): R {
    const draft = structuredClone(this.state());
    const result = fn(draft);
    this._state.set(draft);
    this.persist();
    return result;
  }

  private userName(id: string) {
    return this.state().users.find((u) => u.id === id)?.name ?? 'Someone';
  }

  // ---------- notifications ----------
  override notify(n: Omit<AppNotification, 'id' | 'at' | 'read'> & Partial<Pick<AppNotification, 'at'>>) {
    this.mutate((s) => s.notifications.unshift(this.makeNotification(n)));
  }
  private makeNotification(n: Omit<AppNotification, 'id' | 'at' | 'read'> & Partial<Pick<AppNotification, 'at'>>): AppNotification {
    return { id: uid('N'), at: n.at ?? nowIST(), read: false, ...n };
  }
  override markRead(id: string) {
    this.mutate((s) => { const n = s.notifications.find((x) => x.id === id); if (n) n.read = true; });
  }
  override markAllRead() {
    const role = this.session.role();
    this.mutate((s) => s.notifications.forEach((n) => { if (n.roles.includes(role)) n.read = true; }));
  }

  // ---------- approvals ----------
  override decide(approvalId: string, decision: 'approved' | 'rejected', comment: string): Approval {
    if (!this.session.canApprove()) throw new Error('Not allowed');
    return this.mutate((s) => {
      const a = s.approvals.find((x) => x.id === approvalId);
      if (!a) throw new Error('Approval not found');
      a.status = decision;
      a.decidedBy = this.session.userId();
      a.comment = comment || (decision === 'approved' ? 'Approved' : 'Rejected');
      a.decidedAt = nowIST();
      if (a.type === 'content') {
        const c = s.content.find((x) => x.id === a.refId);
        if (c) {
          c.status = decision === 'approved' ? (c.scheduledAt ? 'scheduled' : 'approved') : 'draft';
          c.rejectionNote = decision === 'rejected' ? a.comment : null;
        }
      } else {
        const c = s.campaigns.find((x) => x.id === a.refId);
        if (c) c.approval = decision;
      }
      s.notifications.unshift(this.makeNotification({
        type: 'decision',
        title: `${decision === 'approved' ? 'Approved' : 'Rejected'}: ${a.title}`,
        body: `${this.userName(a.decidedBy)} ${decision} your request${comment ? ` – “${comment}”` : '.'}`,
        link: a.type === 'content' ? '/marketing/content' : `/marketing/campaigns/${a.refId}`,
        roles: ['founder', 'head', 'executive'],
      }));
      return { ...a };
    });
  }

  private newApproval(s: DemoState, a: Omit<Approval, 'id' | 'requestedAt' | 'dueAt' | 'status' | 'decidedBy' | 'comment'>): Approval {
    const approval: Approval = {
      ...a, id: `AP-${1045 + s.approvals.length}`, requestedAt: nowIST(), dueAt: atIST(addDays(s.anchorDate, 1), 18),
      status: 'pending', decidedBy: null, comment: null,
    };
    s.approvals.unshift(approval);
    s.notifications.unshift(this.makeNotification({
      type: 'approval', title: `Approval needed: ${a.title}`,
      body: `${this.userName(a.requester)} requested ${a.type === 'content' ? 'content approval' : `a budget of ₹${(a.amount! / 100000).toFixed(1)}L`}.`,
      link: '/approvals', roles: ['founder', 'head'],
    }));
    return approval;
  }

  // ---------- content ----------
  override createContent(item: Partial<ContentItem> & Pick<ContentItem, 'title' | 'body' | 'platform'>): ContentItem {
    return this.mutate((s) => {
      const c: ContentItem = {
        id: uid('CT'), kind: 'Post', language: 'en', hashtags: [], imagePrompt: '', status: 'draft',
        author: this.session.userId(), createdAt: s.anchorDate, scheduledAt: null, publishedAt: null, metrics: null, ...item,
      };
      s.content.push(c);
      return c;
    });
  }
  override updateContent(id: string, patch: Partial<ContentItem>) {
    this.mutate((s) => Object.assign(s.content.find((c) => c.id === id)!, patch));
  }
  override submitForApproval(contentId: string): Approval {
    return this.mutate((s) => {
      const c = s.content.find((x) => x.id === contentId)!;
      c.status = 'review';
      c.rejectionNote = null;
      const a = this.newApproval(s, { type: 'content', refId: c.id, title: c.title, amount: null, requester: this.session.userId() });
      c.approvalId = a.id;
      return a;
    });
  }
  override moveContent(id: string, to: ContentStatus): { ok: boolean; message: string } {
    const c = this.state().content.find((x) => x.id === id);
    if (!c || c.status === to) return { ok: false, message: '' };
    const order: ContentStatus[] = ['draft', 'review', 'approved', 'scheduled', 'published'];
    if (to === 'review') {
      this.submitForApproval(id);
      return { ok: true, message: 'Submitted for approval' };
    }
    if (to === 'approved' || (order.indexOf(to) > order.indexOf('review') && order.indexOf(c.status) < 2)) {
      if (!this.session.canApprove()) return { ok: false, message: 'Needs approval from the Marketing Head or Founder' };
      const pending = this.state().approvals.find((a) => a.refId === id && a.status === 'pending');
      if (pending) this.decide(pending.id, 'approved', 'Approved from content board');
    }
    this.mutate((s) => {
      const item = s.content.find((x) => x.id === id)!;
      item.status = to;
      if (to === 'scheduled' && !item.scheduledAt) item.scheduledAt = atIST(addDays(s.anchorDate, 1), 10);
      if (to === 'published') {
        item.publishedAt = nowIST();
        item.metrics = item.metrics ?? { impressions: 0, reach: 0, likes: 0, comments: 0, shares: 0 };
      }
      if (to === 'draft') item.scheduledAt = null;
    });
    const labels: Record<ContentStatus, string> = { draft: 'Moved to Draft', review: 'In review', approved: 'Approved', scheduled: 'Scheduled', published: 'Published' };
    return { ok: true, message: labels[to] };
  }
  override scheduleContent(id: string, at: ISODateTime) {
    this.mutate((s) => {
      const c = s.content.find((x) => x.id === id)!;
      c.scheduledAt = at;
      if (c.status === 'approved' || c.status === 'draft') c.status = c.status === 'approved' ? 'scheduled' : c.status;
    });
  }
  override replyComment(id: string, text: string) {
    this.mutate((s) => { const c = s.comments.find((x) => x.id === id)!; c.replied = true; c.reply = text; });
  }

  // ---------- leads ----------
  override moveLead(id: string, stage: LeadStage) {
    this.mutate((s) => {
      const l = s.leads.find((x) => x.id === id)!;
      if (l.stage === stage) return;
      const label = stage[0].toUpperCase() + stage.slice(1);
      l.timeline.push({ date: nowIST(), type: stage === 'won' ? 'won' : stage === 'lost' ? 'lost' : 'stage', text: `Stage changed to ${label} by ${this.userName(this.session.userId())}` });
      l.stage = stage;
      l.score = Math.min(99, Math.max(10, l.score + ({ new: 0, contacted: 4, qualified: 10, proposal: 8, won: 15, lost: -25 } as const)[stage]));
      if (stage === 'won' || stage === 'lost') { l.nextFollowUp = null; l.tasks.forEach((t) => (t.done = true)); }
      else if (l.nextFollowUp && l.nextFollowUp < s.anchorDate) l.nextFollowUp = addDays(s.anchorDate, 2);
    });
  }
  override addLeadNote(id: string, text: string) {
    this.mutate((s) => {
      const l = s.leads.find((x) => x.id === id)!;
      l.notes.unshift({ date: nowIST(), author: this.session.userId(), text });
      l.timeline.push({ date: nowIST(), type: 'note', text: `Note added: ${text.slice(0, 60)}` });
    });
  }
  override addLeadTask(id: string, title: string, due: ISODate) {
    this.mutate((s) => {
      const l = s.leads.find((x) => x.id === id)!;
      l.tasks.push({ id: uid('T'), title, due, done: false });
      if (!l.nextFollowUp || l.nextFollowUp < s.anchorDate || due < l.nextFollowUp) l.nextFollowUp = due;
    });
  }
  override toggleLeadTask(id: string, taskId: string) {
    this.mutate((s) => {
      const l = s.leads.find((x) => x.id === id)!;
      const t = l.tasks.find((x) => x.id === taskId)!;
      t.done = !t.done;
      const open = l.tasks.filter((x) => !x.done && x.due).map((x) => x.due!).sort();
      if (!['won', 'lost'].includes(l.stage)) l.nextFollowUp = open[0] ?? addDays(s.anchorDate, 3);
    });
  }
  override handOffToSales(id: string, note: string) {
    this.mutate((s) => {
      const l = s.leads.find((x) => x.id === id)!;
      l.handedOff = true;
      l.timeline.push({ date: nowIST(), type: 'handoff', text: `Handed off to Sales (Sameer Joshi)${note ? ` – ${note}` : ''}` });
      s.salesQueue.unshift({ leadId: id, at: nowIST(), by: this.session.userId(), note });
      s.notifications.unshift(this.makeNotification({
        type: 'handoff', title: `Lead handed off to Sales: ${l.company}`,
        body: `₹${(l.value / 100000).toFixed(1)}L ${l.product.toLowerCase()} opportunity is now in the Sales queue (Sameer Joshi).`,
        link: `/marketing/leads?lead=${l.id}`, roles: ['founder', 'head', 'executive'],
      }));
    });
  }
  override simulateNewLead(): Lead {
    return this.mutate((s) => {
      const n = s.leads.length;
      const companies = ['Brahmaputra Tea Estates', 'Coromandel Agro Foods', 'Sundarban Aqua Farms', 'Thar Solar Parks', 'Konkan Cashew Processors', 'Western Ghats Spices'];
      const people = ['Ritika Bose', 'Aditya Verma', 'Sana Qureshi', 'Mohan Das', 'Kiran Shetty', 'Vikas Yadav'];
      const i = n % companies.length;
      const lead: Lead = {
        id: `L${1001 + n}`, company: `${companies[i]} Pvt Ltd`, contact: people[i], title: 'Plant Head',
        email: `${people[i].split(' ')[0].toLowerCase()}@example.com`, phone: `+91 55500 ${String(20000 + n * 91).slice(0, 5)}`,
        city: ['Guwahati', 'Chennai', 'Kolkata', 'Jodhpur', 'Ratnagiri', 'Kochi'][i], industry: 'Food & Agro', size: 'Mid-market (200–1000)',
        product: 'Solar submersible pumps', campaignId: 'c01', channel: 'google', value: 1450000 + i * 85000, owner: 'u-exec', stage: 'new', score: 74,
        createdAt: s.anchorDate, nextFollowUp: addDays(s.anchorDate, 1), lostReason: null,
        timeline: [{ date: nowIST(), type: 'created', text: 'Lead captured from Google Search – Industrial Pumps (form: “Get a quote”)' }],
        notes: [], tasks: [{ id: uid('T'), title: 'First call within 2 hours', due: s.anchorDate, done: false }], handedOff: false,
      };
      s.leads.push(lead);
      const c = s.campaigns.find((x) => x.id === 'c01');
      if (c && c.daily.length) c.daily[c.daily.length - 1][3] += 1;
      s.notifications.unshift(this.makeNotification({
        type: 'lead', title: `New lead: ${lead.company}`, body: `${lead.contact} asked for a quote on solar submersible pumps (₹${(lead.value / 100000).toFixed(1)}L). Assigned to Arjun Desai.`,
        link: `/marketing/leads?lead=${lead.id}`, roles: ['founder', 'head', 'executive'],
      }));
      return lead;
    });
  }

  // ---------- campaigns ----------
  override createCampaign(input: NewCampaignInput): { campaign: Campaign; approval: Approval | null } {
    return this.mutate((s) => {
      const needsApproval = input.budget > APPROVAL_THRESHOLD;
      const startsNow = input.startDate <= s.anchorDate;
      const campaign: Campaign = {
        id: uid('C'), name: input.name, channel: input.channel, objective: input.objective, audience: input.audience,
        status: startsNow && !needsApproval ? 'active' : 'scheduled', startDate: input.startDate, endDate: input.endDate,
        budget: input.budget, owner: this.session.userId(), creatives: input.creatives, approval: needsApproval ? 'pending' : 'approved',
        daily: [], headline: input.headline, createdBy: this.session.userId(),
      };
      s.campaigns.unshift(campaign);
      const approval = needsApproval
        ? this.newApproval(s, { type: 'campaign-budget', refId: campaign.id, title: campaign.name, amount: input.budget, requester: this.session.userId() })
        : null;
      return { campaign, approval };
    });
  }
  override setCampaignStatus(id: string, status: CampaignStatus) {
    this.mutate((s) => { const c = s.campaigns.find((x) => x.id === id)!; c.status = status; });
  }
  override duplicateCampaign(id: string): Campaign {
    return this.mutate((s) => {
      const src = s.campaigns.find((x) => x.id === id)!;
      const len = Math.max(14, diffDays(src.startDate, src.endDate));
      const copy: Campaign = {
        ...structuredClone(src), id: uid('C'), name: `${src.name} (copy)`, status: 'scheduled', daily: [],
        startDate: addDays(s.anchorDate, 7), endDate: addDays(s.anchorDate, 7 + len), approval: src.budget > APPROVAL_THRESHOLD ? 'pending' : 'approved',
        owner: this.session.userId(),
      };
      s.campaigns.unshift(copy);
      if (copy.approval === 'pending') this.newApproval(s, { type: 'campaign-budget', refId: copy.id, title: copy.name, amount: copy.budget, requester: this.session.userId() });
      return copy;
    });
  }
  override moveBudget(fromId: string, toId: string, amount: number) {
    this.mutate((s) => {
      const from = s.campaigns.find((x) => x.id === fromId)!;
      const to = s.campaigns.find((x) => x.id === toId)!;
      from.budget -= amount;
      to.budget += amount;
      s.notifications.unshift(this.makeNotification({
        type: 'insight', title: `Budget moved: ₹${(amount / 1000).toFixed(0)}k`, body: `From “${from.name}” to “${to.name}”.`,
        link: `/marketing/campaigns/${to.id}`, roles: ['founder', 'head'],
      }));
    });
  }

  // ---------- SEO / partners / competitors ----------
  override toggleTrackKeyword(id: string) {
    this.mutate((s) => { const k = s.seo.keywords.find((x) => x.id === id)!; k.tracked = !k.tracked; });
  }
  override addKeyword(keyword: string) {
    this.mutate((s) => {
      const seed = [...keyword].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      const pos = 8 + (seed % 30);
      const history = Array.from({ length: 12 }, (_, i) => +(pos + (11 - i) * 0.6 + ((seed * (i + 1)) % 5) / 5).toFixed(1));
      history[11] = pos;
      s.seo.keywords.unshift({
        id: uid('K'), keyword, position: pos, change: +(history[10] - pos).toFixed(1), volume: 200 + (seed % 40) * 110,
        difficulty: 15 + (seed % 60), ctr: +(32 / Math.pow(pos, 0.9)).toFixed(1), url: '/', tracked: true, history,
      });
    });
  }
  override fixTechCheck(id: string) {
    this.mutate((s) => { const t = s.seo.techChecks.find((x) => x.id === id)!; t.fixed = true; });
  }
  override requestIntro(prospectId: string): DemoTask {
    return this.mutate((s) => {
      const p = s.partners.hotProspects.find((x) => x.id === prospectId)!;
      const partner = s.partners.partners.find((x) => x.id === p.partnerId)!;
      p.introRequested = true;
      const row = s.partners.accountMap.find((r) => r.account === p.company);
      if (row) row.status = 'Intro requested';
      else s.partners.accountMap.unshift({ id: uid('AM'), partnerId: partner.id, account: p.company, owner: this.session.userId(), status: 'Intro requested' });
      const task: DemoTask = {
        id: uid('TK'), title: `Warm intro: ${p.company} via ${partner.name}`, detail: p.reason, owner: this.session.userId(),
        due: addDays(s.anchorDate, 3), source: 'Partner marketing', done: false,
      };
      s.tasks.unshift(task);
      s.notifications.unshift(this.makeNotification({
        type: 'task', title: `Warm intro requested: ${p.company}`, body: `Task created – ${partner.name} will be asked to introduce you (due ${task.due}).`,
        link: '/marketing/partners', roles: ['founder', 'head', 'executive'],
      }));
      return task;
    });
  }
  override addCompetitor(name: string) {
    this.mutate((s) => {
      const seed = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      const pos = 35 + (seed % 25);
      const neg = 10 + (seed % 18);
      const id = uid('K');
      const palette = ['#e11d48', '#84cc16', '#f97316', '#14b8a6', '#6366f1'];
      s.competitors.competitors.push({
        id, name, color: palette[seed % palette.length], shareOfVoice: 3 + (seed % 6), sentiment: { positive: pos, neutral: 100 - pos - neg, negative: neg },
        postsPerWeek: 2 + (seed % 5), activeAds: 3 + (seed % 9), priceChanges: seed % 3, hindiContent: seed % 2 === 0, rating: 3.5 + (seed % 9) / 10, tracked: true,
        keywords: s.seo.keywords.filter((_, i) => (i + seed) % 5 === 0).map((k) => k.keyword),
      });
      const base = s.competitors.activity[0].months;
      s.competitors.activity.push({ competitorId: id, months: base.map((m, i) => ({ month: m.month, posts: 6 + ((seed + i * 7) % 14), ads: 2 + ((seed + i * 3) % 9), priceChanges: (seed + i) % 2 })) });
    });
  }
  override removeCompetitor(id: string) {
    this.mutate((s) => {
      s.competitors.competitors = s.competitors.competitors.filter((c) => c.id !== id);
      s.competitors.activity = s.competitors.activity.filter((a) => a.competitorId !== id);
    });
  }
  override markOpportunity(id: string) {
    this.mutate((s) => { const o = s.competitors.opportunities.find((x) => x.id === id); if (o) o.actioned = true; });
  }
  override createTask(task: Omit<DemoTask, 'id' | 'done'>): DemoTask {
    return this.mutate((s) => {
      const t: DemoTask = { ...task, id: uid('TK'), done: false };
      s.tasks.unshift(t);
      s.notifications.unshift(this.makeNotification({ type: 'task', title: `Task created: ${t.title}`, body: `Assigned to ${this.userName(t.owner)} · due ${t.due}`, link: '/marketing/command-centre', roles: ['founder', 'head', 'executive'] }));
      return t;
    });
  }

  // ---------- automation & workflows ----------
  override toggleAutomation(id: string) {
    this.mutate((s) => { const a = s.automation.automations.find((x) => x.id === id)!; a.status = a.status === 'on' ? 'off' : 'on'; });
  }
  override updateAutomation(id: string, patch: Partial<Automation>) {
    this.mutate((s) => {
      const a = s.automation.automations.find((x) => x.id === id)!;
      Object.assign(a, patch);
      if (patch.templateId) a.failing = false;
    });
  }
  override logTestSend(automationId: string, recipient: string) {
    this.mutate((s) => {
      s.automation.runs.unshift({ id: uid('R'), automationId, at: nowIST(), recipients: 1, status: 'test', detail: `Test message delivered to ${recipient} (simulated – nothing was sent)` });
    });
  }
  override saveWorkflow(wf: Workflow): Workflow {
    return this.mutate((s) => {
      const copy = { ...structuredClone(wf), updatedAt: nowIST() };
      const i = s.automation.workflows.findIndex((w) => w.id === wf.id);
      if (i >= 0) s.automation.workflows[i] = copy; else s.automation.workflows.push(copy);
      return copy;
    });
  }
  override activateWorkflow(wf: Workflow): Automation {
    this.saveWorkflow(wf);
    return this.mutate((s) => {
      const trigger = wf.nodes.find((n) => n.type === 'trigger');
      const filter = wf.nodes.find((n) => n.type === 'filter');
      const hasWa = wf.nodes.some((n) => n.type === 'whatsapp');
      const hasEmail = wf.nodes.some((n) => n.type === 'email');
      const existing = s.automation.automations.find((a) => a.workflowId === wf.id);
      if (existing) { existing.status = 'on'; existing.name = wf.name; return { ...existing }; }
      const a: Automation = {
        id: uid('A'), name: wf.name, channel: hasWa && hasEmail ? 'both' : hasWa ? 'whatsapp' : 'email',
        trigger: String(trigger?.config['label'] ?? 'Manual'), filter: String(filter?.config['label'] ?? 'All contacts'), status: 'on',
        audience: 320 + wf.nodes.length * 41, sent: 0, delivered: 0, opened: 0, replied: 0, lastRun: nowIST(), workflowId: wf.id,
      };
      s.automation.automations.unshift(a);
      s.notifications.unshift(this.makeNotification({ type: 'automation', title: `Workflow activated: ${wf.name}`, body: 'It now appears in WhatsApp & Email Automation and will run on its next trigger.', link: '/marketing/automation', roles: ['founder', 'head', 'executive'] }));
      return a;
    });
  }

  // ---------- helpers used by several screens ----------
  channelLabel(id: string) {
    return CHANNELS.find((c) => c.id === id)?.label ?? id;
  }
}
