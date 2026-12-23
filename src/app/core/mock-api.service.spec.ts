import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { addDays } from './dates';
import { byChannel, campaignHealth, campaignTotals, totalsFor } from './metrics';
import { APPROVAL_THRESHOLD, MockApiService } from './mock-api.service';
import { SessionService } from './session.service';
import { SEED_TODAY, testSeed } from './testing/seed';

describe('MockApiService', () => {
  let api: MockApiService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    api = TestBed.inject(MockApiService);
    TestBed.inject(SessionService).setRole('founder');
    api.init(testSeed(), SEED_TODAY);
  });

  it('loads the seed bundle', () => {
    const s = api.state();
    expect(s.campaigns.length).toBe(21);
    expect(s.leads.length).toBeGreaterThanOrEqual(40);
    expect(s.approvals.filter((a) => a.status === 'pending').length).toBe(3);
    expect(s.meta.company).toBe('Autrix Demo Industries');
  });

  it('contains the demo stories', () => {
    const s = api.state();
    const c01 = s.campaigns.find((c) => c.id === 'c01')!;
    const c03 = s.campaigns.find((c) => c.id === 'c03')!;
    expect(campaignTotals(c01).roas).toBeGreaterThan(5);
    expect(campaignHealth(c03, SEED_TODAY)).toBe('red');
    const overdue = s.leads.filter((l) => l.nextFollowUp && l.nextFollowUp < SEED_TODAY && !['won', 'lost'].includes(l.stage));
    expect(overdue.length).toBe(5);
  });

  it('reconciles channel totals with the overall totals', () => {
    const { campaigns } = api.state();
    const from = addDays(SEED_TODAY, -29);
    const all = totalsFor(campaigns, from, SEED_TODAY);
    const channels = Object.values(byChannel(campaigns, from, SEED_TODAY));
    const sumOf = (k: 'spend' | 'leads' | 'revenue') => channels.reduce((s, t) => s + t[k], 0);
    expect(sumOf('spend')).toBeCloseTo(all.spend, 0);
    expect(sumOf('leads')).toBe(all.leads);
    expect(sumOf('revenue')).toBeCloseTo(all.revenue, 0);
  });

  it('shifts every date when the demo is opened on a later day', () => {
    const base = api.state().campaigns.find((c) => c.id === 'c01')!.endDate;
    api.init(testSeed(), addDays(SEED_TODAY, 10));
    expect(api.state().campaigns.find((c) => c.id === 'c01')!.endDate).toBe(addDays(base, 10));
    expect(api.today()).toBe(addDays(SEED_TODAY, 10));
  });

  it('sends campaigns above ₹2L for approval', () => {
    const pendingBefore = api.state().approvals.filter((a) => a.status === 'pending').length;
    const input = { name: 'Test big', channel: 'google' as const, objective: 'Lead generation', audience: 'Plant heads', startDate: SEED_TODAY, endDate: addDays(SEED_TODAY, 30), headline: 'h', creatives: 3 };
    const big = api.createCampaign({ ...input, budget: APPROVAL_THRESHOLD + 50_000 });
    expect(big.approval?.status).toBe('pending');
    expect(big.campaign.status).toBe('scheduled');
    expect(big.campaign.approval).toBe('pending');
    expect(api.state().approvals.filter((a) => a.status === 'pending').length).toBe(pendingBefore + 1);
    expect(api.state().notifications[0].type).toBe('approval');

    const small = api.createCampaign({ ...input, name: 'Test small', budget: 150_000 });
    expect(small.approval).toBeNull();
    expect(small.campaign.status).toBe('active');
  });

  it('hands a lead off to Sales with a traceable record', () => {
    const lead = api.state().leads.find((l) => l.stage === 'qualified')!;
    api.handOffToSales(lead.id, 'Budget confirmed');
    const s = api.state();
    const after = s.leads.find((l) => l.id === lead.id)!;
    expect(after.handedOff).toBe(true);
    expect(after.timeline.at(-1)?.type).toBe('handoff');
    expect(s.salesQueue[0]).toMatchObject({ leadId: lead.id, note: 'Budget confirmed', by: 'u-founder' });
  });

  it('moves budget without changing the total', () => {
    const total = () => api.state().campaigns.reduce((s, c) => s + c.budget, 0);
    const before = total();
    api.moveBudget('c03', 'c01', 15_000);
    expect(total()).toBe(before);
    expect(api.state().campaigns.find((c) => c.id === 'c01')!.budget).toBe(testSeed().campaigns.find((c) => c.id === 'c01')!.budget + 15_000);
  });

  it('activating a workflow creates a live automation', () => {
    const wf = structuredClone(api.state().automation.workflows[0]);
    wf.id = 'wf-test';
    wf.name = 'Test journey';
    const a = api.activateWorkflow(wf);
    expect(a.status).toBe('on');
    expect(api.state().automation.automations[0].workflowId).toBe('wf-test');
    expect(api.state().automation.workflows.some((w) => w.id === 'wf-test')).toBe(true);
  });

  it('persists to localStorage and resets to the seed', async () => {
    vi.useFakeTimers();
    const lead = api.state().leads[0];
    api.moveLead(lead.id, 'lost');
    vi.advanceTimersByTime(200);
    vi.useRealTimers();
    expect(localStorage.getItem('autrix-demo-state-v1')).toContain(lead.id);
    expect(api.state().leads[0].stage).toBe('lost');
    await api.reset();
    expect(api.state().leads.find((l) => l.id === lead.id)!.stage).toBe(lead.stage);
  });
});
