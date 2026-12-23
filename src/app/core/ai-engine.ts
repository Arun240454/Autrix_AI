// Scripted "AI" for the demo. Answers are templates filled with numbers computed
// from the live mock state, so they always agree with the screens.
import type { Series, ValueFormat } from '../shared/chart';
import { formatDate, formatInr, formatNum } from '../shared/format';
import { addDays, diffDays } from './dates';
import { MarketingApi } from './marketing-api';
import { CHANNELS, byChannel, campaignTotals, channelMeta, dailySeries, bucket, flightProgress, pctChange, totalsFor } from './metrics';
import { ChannelId, DemoState } from './models';

export interface AiMetric { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'neutral' }
export interface AiChart { title: string; type: 'bar' | 'line'; labels: string[]; series: Series[]; yFormat?: ValueFormat; y1Format?: ValueFormat; horizontal?: boolean; stacked?: boolean }
export interface AiSource { label: string; link: string; icon: string }
export interface AiAction { id: string; label: string; description: string; confirm: string; disabled?: string }
export interface AiAnswer {
  promptId: string;
  paragraphs: string[];
  metrics?: AiMetric[];
  chart?: AiChart;
  table?: { title: string; columns: string[]; rows: string[][] };
  sources: AiSource[];
  assumptions: string[];
  action?: AiAction;
}
export interface ScriptedPrompt { id: string; text: string; icon: string; keywords: string[] }

export const PROMPTS: ScriptedPrompt[] = [
  { id: 'cheapest', text: 'Which channel gave the cheapest qualified lead last month?', icon: 'savings', keywords: ['cheap', 'cheapest', 'qualified', 'cost', 'cpl', 'channel', 'best channel', 'efficient'] },
  { id: 'linkedin', text: 'Why did LinkedIn leads drop?', icon: 'trending_down', keywords: ['linkedin', 'drop', 'down', 'decline', 'fell', 'why'] },
  { id: 'google-meta', text: 'Compare Google Ads vs Meta this quarter', icon: 'compare_arrows', keywords: ['compare', 'google', 'meta', 'facebook', 'quarter', 'vs', 'versus'] },
  { id: 'festive', text: 'Draft a plan for the festive campaign', icon: 'celebration', keywords: ['festive', 'festival', 'plan', 'sankranti', 'pongal', 'diwali', 'holi', 'draft', 'launch'] },
  { id: 'overspend', text: 'Which campaigns are at risk of overspending?', icon: 'warning', keywords: ['overspend', 'risk', 'budget', 'pacing', 'spend', 'burn'] },
  { id: 'more-leads', text: 'What should we do this week to get more leads?', icon: 'rocket_launch', keywords: ['more leads', 'grow', 'improve', 'this week', 'recommend', 'should', 'increase'] },
  { id: 'pipeline', text: 'Summarise the pipeline and overdue follow-ups', icon: 'view_kanban', keywords: ['pipeline', 'overdue', 'follow', 'crm', 'deals', 'summary', 'summarise', 'summarize'] },
  { id: 'seo', text: 'How is our SEO trending vs competitors?', icon: 'travel_explore', keywords: ['seo', 'organic', 'ranking', 'keyword', 'competitor', 'google search', 'website'] },
];

const QUAL_RATE: Record<ChannelId, number> = { google: 0.36, meta: 0.18, linkedin: 0.52, email: 0.41, whatsapp: 0.33, seo: 0.38 };

export function matchPrompt(text: string): { prompt: ScriptedPrompt; exact: boolean } {
  const t = text.trim().toLowerCase();
  const exact = PROMPTS.find((p) => p.text.toLowerCase() === t);
  if (exact) return { prompt: exact, exact: true };
  let best = PROMPTS[5];
  let score = 0;
  for (const p of PROMPTS) {
    const s = p.keywords.reduce((acc, k) => acc + (t.includes(k) ? k.length : 0), 0);
    if (s > score) { score = s; best = p; }
  }
  return { prompt: best, exact: false };
}

export function answer(promptId: string, s: DemoState): AiAnswer {
  switch (promptId) {
    case 'cheapest': return cheapest(s);
    case 'linkedin': return linkedin(s);
    case 'google-meta': return googleVsMeta(s);
    case 'festive': return festive(s);
    case 'overspend': return overspend(s);
    case 'pipeline': return pipeline(s);
    case 'seo': return seo(s);
    default: return moreLeads(s);
  }
}

const yesterday = (s: DemoState) => addDays(s.anchorDate, -1);
const last30 = (s: DemoState) => ({ from: addDays(s.anchorDate, -30), to: yesterday(s) });

function cheapest(s: DemoState): AiAnswer {
  const { from, to } = last30(s);
  const ch = byChannel(s.campaigns, from, to);
  const rows = CHANNELS.map((c) => {
    const t = ch[c.id];
    const q = Math.round(t.leads * QUAL_RATE[c.id]);
    return { c, t, q, cpq: q ? t.spend / q : 0 };
  }).filter((r) => r.q > 0).sort((a, b) => a.cpq - b.cpq);
  const scaled = rows.filter((r) => r.q >= 40);
  const cheapestAll = rows[0];
  const atScale = scaled[0] ?? rows[0];
  const worst = rows[rows.length - 1];
  const totalQ = rows.reduce((a, r) => a + r.q, 0);
  const c03 = s.campaigns.find((c) => c.id === 'c03');
  return {
    promptId: 'cheapest',
    paragraphs: [
      `Over the last 30 days (${formatDate(from)} – ${formatDate(to)}) the cheapest qualified lead came from ${cheapestAll.c.label} at ${formatInr(cheapestAll.cpq)} per qualified lead — but it produced only ${cheapestAll.q} of them.`,
      `At real scale, ${atScale.c.label} is the winner: ${atScale.q} qualified leads at ${formatInr(atScale.cpq)} each, driven by “Google Search – Industrial Pumps”. ${worst.c.label} is the most expensive at ${formatInr(worst.cpq)} per qualified lead, mostly because “Meta – Year-End Clearance” attracts dealers looking for discounts rather than plant buyers.`,
      `Recommendation: move part of the Meta clearance budget into Google Search, where every extra rupee is currently buying qualified demand ${Math.round(worst.cpq / atScale.cpq)}× more cheaply.`,
    ],
    metrics: [
      { label: `Cheapest: ${cheapestAll.c.short}`, value: formatInr(cheapestAll.cpq), sub: `${cheapestAll.q} qualified leads`, tone: 'good' },
      { label: `Best at scale: ${atScale.c.short}`, value: formatInr(atScale.cpq), sub: `${atScale.q} qualified leads`, tone: 'good' },
      { label: `Most expensive: ${worst.c.short}`, value: formatInr(worst.cpq), sub: `${worst.q} qualified leads`, tone: 'bad' },
      { label: 'Qualified leads (30 days)', value: formatNum(totalQ), sub: 'all channels', tone: 'neutral' },
    ],
    chart: { title: 'Cost per qualified lead by channel (last 30 days)', type: 'bar', horizontal: true, labels: rows.map((r) => r.c.label), series: [{ label: 'Cost per qualified lead', data: rows.map((r) => Math.round(r.cpq)), color: '#4f46e5' }], yFormat: 'inr' },
    table: {
      title: 'Channel comparison', columns: ['Channel', 'Spend', 'Leads', 'Qualified', 'Cost / lead', 'Cost / qualified lead'],
      rows: rows.map((r) => [r.c.label, formatInr(r.t.spend), formatNum(r.t.leads), String(r.q), formatInr(r.t.cpl), formatInr(r.cpq)]),
    },
    sources: [
      { label: 'Campaign: Google Search – Industrial Pumps', link: '/marketing/campaigns/c01', icon: 'campaign' },
      { label: 'Campaign: Meta – Year-End Clearance', link: '/marketing/campaigns/c03', icon: 'campaign' },
      { label: 'Analytics: revenue by channel', link: '/marketing/analytics', icon: 'insights' },
      { label: 'Lead CRM: qualified stage', link: '/marketing/leads', icon: 'view_kanban' },
    ],
    assumptions: [
      '“Qualified” uses each channel’s historical lead-to-qualified rate from the CRM (e.g. LinkedIn 52%, Google 36%, Meta 18%).',
      'Spend is media spend only; agency and content costs are excluded.',
      '“Last month” means the last 30 complete days in IST.',
    ],
    action: {
      id: 'move-budget', label: 'Move ₹15,000 from Meta – Year-End Clearance to Google Search – Industrial Pumps',
      description: `Reduces the Meta clearance budget from ${formatInr(c03?.budget ?? 0)} to ${formatInr((c03?.budget ?? 0) - 15000)} and adds ₹15k to Google Search. Both campaign pages update immediately.`,
      confirm: 'Move budget',
    },
  };
}

function linkedin(s: DemoState): AiAnswer {
  const c = s.campaigns.find((x) => x.id === 'c02')!;
  const to = yesterday(s);
  const now = campaignTotals(c, addDays(to, -20), to);
  const prev = campaignTotals(c, addDays(to, -41), addDays(to, -21));
  const weeks = bucket(dailySeries([c], addDays(to, -55), to), 7);
  const change = pctChange(now.leads, prev.leads);
  const cvrNow = now.clicks ? (now.leads / now.clicks) * 100 : 0;
  const cvrPrev = prev.clicks ? (prev.leads / prev.clicks) * 100 : 0;
  const formDate = formatDate(addDays(s.anchorDate, -21), 'short');
  return {
    promptId: 'linkedin',
    paragraphs: [
      `LinkedIn leads fell ${Math.abs(change).toFixed(0)}% in the last 3 weeks (${now.leads} vs ${prev.leads} in the 3 weeks before). Spend and reach did not drop — CTR is steady at ${now.ctr.toFixed(2)}% vs ${prev.ctr.toFixed(2)}%.`,
      `The leak is after the click: landing-page conversion went from ${cvrPrev.toFixed(1)}% to ${cvrNow.toFixed(1)}%. That lines up with the lead-form change on ${formDate}, when the form grew from 3 to 7 fields (GST number, plant size, budget…). Plant heads on mobile abandon long forms.`,
      `Fix: restore the 3-field form for LinkedIn traffic and ask the extra questions on the first sales call. If conversion returns to ${cvrPrev.toFixed(1)}%, that is roughly ${Math.max(1, Math.round(prev.leads - now.leads))} more leads every 3 weeks at no extra spend.`,
    ],
    metrics: [
      { label: 'Leads (last 3 weeks)', value: String(now.leads), sub: `${change.toFixed(0)}% vs previous`, tone: 'bad' },
      { label: 'Click-through rate', value: `${now.ctr.toFixed(2)}%`, sub: `was ${prev.ctr.toFixed(2)}%`, tone: 'neutral' },
      { label: 'Click → lead conversion', value: `${cvrNow.toFixed(1)}%`, sub: `was ${cvrPrev.toFixed(1)}%`, tone: 'bad' },
      { label: 'Cost per lead', value: formatInr(now.cpl), sub: `was ${formatInr(prev.cpl)}`, tone: 'bad' },
    ],
    chart: {
      title: 'LinkedIn – weekly leads and spend', type: 'bar', labels: weeks.map((w) => formatDate(w.date, 'short')),
      series: [{ label: 'Leads', data: weeks.map((w) => w.t.leads), color: '#0d9488' }, { label: 'Spend', data: weeks.map((w) => w.t.spend), color: '#4f46e5', type: 'line', axis: 'y1' }],
      y1Format: 'inr',
    },
    sources: [
      { label: 'Campaign: LinkedIn – Decision Makers ABM', link: '/marketing/campaigns/c02', icon: 'campaign' },
      { label: 'Notification: LinkedIn leads down', link: '/marketing/analytics', icon: 'insights' },
      { label: 'Lead CRM: LinkedIn-sourced leads', link: '/marketing/leads', icon: 'view_kanban' },
    ],
    assumptions: ['Form-change date comes from the website change log (sample).', 'Seasonality checked against the same weeks last year: no comparable dip.'],
    action: { id: 'linkedin-task', label: 'Create a task for Priya: restore the 3-field LinkedIn form and A/B test it', description: 'Adds a task due in 2 days, notifies the owner and shows it in notifications.', confirm: 'Create task' },
  };
}

function quarterStart(today: string) {
  const [y, m] = today.split('-').map(Number);
  const qm = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(qm).padStart(2, '0')}-01`;
}

function googleVsMeta(s: DemoState): AiAnswer {
  const from = quarterStart(s.anchorDate);
  const to = yesterday(s);
  const g = totalsFor(s.campaigns.filter((c) => c.channel === 'google'), from, to);
  const m = totalsFor(s.campaigns.filter((c) => c.channel === 'meta'), from, to);
  const c03 = s.campaigns.find((c) => c.id === 'c03')!;
  const c03t = campaignTotals(c03);
  const row = (label: string, a: string, b: string) => [label, a, b];
  return {
    promptId: 'google-meta',
    paragraphs: [
      `This quarter (${formatDate(from)} – ${formatDate(to)}) Google Ads delivered ${formatNum(g.leads)} leads at ${formatInr(g.cpl)} each and a ${g.roas.toFixed(1)}× ROAS. Meta delivered ${formatNum(m.leads)} leads at ${formatInr(m.cpl)} each with a ${m.roas.toFixed(1)}× ROAS.`,
      `Meta is cheaper per click (${formatInr(m.cpc)} vs ${formatInr(g.cpc)}) and great for reach, but Google buyers convert because they are actively searching for pumps and motors. For every ₹1 spent, Google returned ${formatInr(g.roas)} in revenue vs ${formatInr(m.roas)} on Meta.`,
      `“Meta – Year-End Clearance” is the weak spot: ROAS ${c03t.roas.toFixed(1)}× and pacing to overspend. Pausing it would protect about ${formatInr(Math.max(0, c03.budget - c03t.spend))} of remaining budget.`,
    ],
    metrics: [
      { label: 'Google ROAS', value: `${g.roas.toFixed(1)}×`, sub: `${formatInr(g.spend)} spend`, tone: 'good' },
      { label: 'Meta ROAS', value: `${m.roas.toFixed(1)}×`, sub: `${formatInr(m.spend)} spend`, tone: 'bad' },
      { label: 'Google cost / lead', value: formatInr(g.cpl), tone: 'good' },
      { label: 'Meta cost / lead', value: formatInr(m.cpl), tone: 'neutral' },
    ],
    chart: {
      title: 'Google Ads vs Meta – this quarter', type: 'bar', labels: ['Spend', 'Revenue'],
      series: [{ label: 'Google Ads', data: [g.spend, g.revenue], color: '#4f46e5' }, { label: 'Meta Ads', data: [m.spend, m.revenue], color: '#0ea5e9' }], yFormat: 'inr',
    },
    table: {
      title: 'Side-by-side', columns: ['Metric', 'Google Ads', 'Meta Ads'],
      rows: [
        row('Spend', formatInr(g.spend), formatInr(m.spend)), row('Impressions', formatNum(g.impressions), formatNum(m.impressions)),
        row('Clicks', formatNum(g.clicks), formatNum(m.clicks)), row('CTR', `${g.ctr.toFixed(2)}%`, `${m.ctr.toFixed(2)}%`),
        row('Cost per click', formatInr(g.cpc), formatInr(m.cpc)), row('Leads', formatNum(g.leads), formatNum(m.leads)),
        row('Cost per lead', formatInr(g.cpl), formatInr(m.cpl)), row('Revenue', formatInr(g.revenue), formatInr(m.revenue)), row('ROAS', `${g.roas.toFixed(1)}×`, `${m.roas.toFixed(1)}×`),
      ],
    },
    sources: [
      { label: 'Campaigns filtered: Google Ads', link: '/marketing/campaigns', icon: 'campaign' },
      { label: 'Campaign: Meta – Year-End Clearance', link: '/marketing/campaigns/c03', icon: 'campaign' },
      { label: 'Analytics: ROAS by channel', link: '/marketing/analytics', icon: 'insights' },
    ],
    assumptions: ['Quarter = calendar quarter to date.', 'Revenue is last-touch attributed won-deal value.', 'Google includes Search and Display.'],
    action: c03.status === 'active'
      ? { id: 'pause-c03', label: 'Pause low-ROAS campaign: Meta – Year-End Clearance', description: 'Stops further spend immediately. You can resume it from Campaigns at any time.', confirm: 'Pause campaign' }
      : { id: 'pause-c03', label: 'Meta – Year-End Clearance is already paused', description: '', confirm: '', disabled: 'Already paused' },
  };
}

function festive(s: DemoState): AiAnswer {
  const start = addDays(s.anchorDate, 7);
  const end = addDays(s.anchorDate, 28);
  const budget = 180000;
  return {
    promptId: 'festive',
    paragraphs: [
      `Next up is Makar Sankranti / Pongal / Lohri (mid-January) — the start of the rabi irrigation season and a strong buying moment for pumps across Maharashtra, Gujarat, Punjab and Tamil Nadu.`,
      `Proposed plan: a 3-week “Sankranti & Pongal Festive Offers” push from ${formatDate(start)} to ${formatDate(end)} with a ${formatInr(budget, 'full')} budget, led by Google Search (proven ${campaignTotals(s.campaigns.find((c) => c.id === 'c01')!).roas.toFixed(1)}× ROAS), supported by WhatsApp to dormant dealers and Hindi + Tamil creatives on Meta.`,
      `Keep it under the ₹2L approval threshold so it can start without waiting, and track it daily on the Command Centre.`,
    ],
    metrics: [
      { label: 'Budget', value: formatInr(budget), sub: 'below ₹2L approval limit', tone: 'neutral' },
      { label: 'Expected leads', value: '140–170', sub: 'at current CPL', tone: 'good' },
      { label: 'Expected revenue', value: '₹9–11L', sub: '≈5.5× ROAS', tone: 'good' },
      { label: 'Duration', value: `${diffDays(start, end)} days`, sub: `${formatDate(start, 'short')} – ${formatDate(end, 'short')}`, tone: 'neutral' },
    ],
    chart: {
      title: 'Proposed budget split', type: 'bar', horizontal: true, labels: ['Google Search', 'Meta (Hindi + Tamil)', 'WhatsApp dealers', 'Email nurture'],
      series: [{ label: 'Budget', data: [99000, 54000, 18000, 9000], color: '#0d9488' }], yFormat: 'inr',
    },
    table: {
      title: 'Plan', columns: ['Week', 'Focus', 'Channels', 'Key message'],
      rows: [
        ['Week 1', 'Tease & dealers', 'WhatsApp, Email', 'Pre-book festive prices for the irrigation season'],
        ['Week 2', 'Peak demand', 'Google Search, Meta', 'Up to 15% off solar & submersible pumps + free installation'],
        ['Week 3', 'Close & convert', 'Google Search, WhatsApp', 'Last 5 days – book a free site visit'],
      ],
    },
    sources: [
      { label: 'Past campaign: Monsoon Pump Sale 2026', link: '/marketing/campaigns/c18', icon: 'campaign' },
      { label: 'Top performer: Google Search – Industrial Pumps', link: '/marketing/campaigns/c01', icon: 'campaign' },
      { label: 'Competitor gap: Hindi content', link: '/marketing/competitors', icon: 'radar' },
    ],
    assumptions: ['Lead estimates use the blended CPL of the last 90 days.', 'Festival dates are approximate and should be confirmed by the team.'],
    action: { id: 'create-festive', label: 'Create campaign draft: Sankranti & Pongal Festive Offers (₹1.8L)', description: `Creates a Scheduled campaign from ${formatDate(start)} to ${formatDate(end)} in Campaigns. No approval needed (below ₹2L).`, confirm: 'Create draft' },
  };
}

function overspend(s: DemoState): AiAnswer {
  const active = s.campaigns.filter((c) => c.status === 'active');
  const rows = active.map((c) => {
    const t = campaignTotals(c);
    const time = flightProgress(c, s.anchorDate) * 100;
    const spend = c.budget ? (t.spend / c.budget) * 100 : 0;
    return { c, t, time, spend, pace: time ? spend / time : 0 };
  }).sort((a, b) => b.pace - a.pace);
  const top = rows[0];
  const daysLeft = diffDays(s.anchorDate, top.c.endDate);
  const dailyBurn = top.t.spend / Math.max(1, top.c.daily.length);
  const runsOutIn = Math.max(0, Math.floor((top.c.budget - top.t.spend) / dailyBurn));
  return {
    promptId: 'overspend',
    paragraphs: [
      `One campaign is a real risk: “${top.c.name}” has used ${top.spend.toFixed(0)}% of its ${formatInr(top.c.budget)} budget with only ${top.time.toFixed(0)}% of the flight gone. At ${formatInr(dailyBurn)} a day it runs out in about ${runsOutIn} days — ${daysLeft - runsOutIn} days before it is meant to end.`,
      rows.length > 1 ? `Everything else is pacing within limits; the next closest is “${rows[1].c.name}” at ${rows[1].pace.toFixed(2)}× pace.` : '',
      `Options: pause it now, cap daily spend at ${formatInr(Math.round((top.c.budget - top.t.spend) / Math.max(1, daysLeft)))}, or move budget to Google Search where returns are higher.`,
    ].filter(Boolean),
    metrics: [
      { label: 'At-risk campaigns', value: String(rows.filter((r) => r.pace > 1.4).length), tone: 'bad' },
      { label: `${top.c.name.split('–')[0].trim()} budget used`, value: `${top.spend.toFixed(0)}%`, sub: `${top.time.toFixed(0)}% of time elapsed`, tone: 'bad' },
      { label: 'Runs out in', value: `${runsOutIn} days`, sub: `ends in ${daysLeft} days`, tone: 'bad' },
    ],
    chart: {
      title: 'Budget used vs time elapsed (active campaigns)', type: 'bar', horizontal: true, labels: rows.map((r) => r.c.name),
      series: [{ label: 'Budget used %', data: rows.map((r) => +r.spend.toFixed(0)), color: '#ef4444' }, { label: 'Time elapsed %', data: rows.map((r) => +r.time.toFixed(0)), color: '#94a3b8' }], yFormat: 'pct',
    },
    sources: rows.slice(0, 3).map((r) => ({ label: `Campaign: ${r.c.name}`, link: `/marketing/campaigns/${r.c.id}`, icon: 'campaign' })),
    assumptions: ['Pacing = % budget spent ÷ % of flight elapsed; above 1.4× is flagged Red.', 'Always-on campaigns use their annual budget.'],
    action: top.c.status === 'active'
      ? { id: 'pause-c03', label: `Pause “${top.c.name}”`, description: 'Stops further spend immediately; the campaign turns Paused on every screen.', confirm: 'Pause campaign' }
      : undefined,
  };
}

function moreLeads(s: DemoState): AiAnswer {
  const c12 = s.campaigns.find((c) => c.id === 'c12')!;
  const t12 = campaignTotals(c12);
  const overdue = s.leads.filter((l) => l.nextFollowUp && l.nextFollowUp < s.anchorDate && !['won', 'lost'].includes(l.stage));
  return {
    promptId: 'more-leads',
    paragraphs: [
      `Three moves will add the most leads this week without raising total spend:`,
      `1) Resume “Google Search – Motors & Drives” — it was paused at ${t12.roas.toFixed(1)}× ROAS and ${formatInr(t12.cpl)} per lead, well below the Meta average. 2) Fix the LinkedIn lead form (conversion halved after the change). 3) Call the ${overdue.length} overdue follow-ups — they are worth ${formatInr(overdue.reduce((a, l) => a + l.value, 0))} in pipeline.`,
      `Together these are worth an estimated 35–45 extra leads this week.`,
    ],
    metrics: [
      { label: 'Motors & Drives CPL', value: formatInr(t12.cpl), sub: 'paused – ready to resume', tone: 'good' },
      { label: 'Overdue follow-ups', value: String(overdue.length), sub: formatInr(overdue.reduce((a, l) => a + l.value, 0)) + ' pipeline', tone: 'bad' },
      { label: 'Extra leads (est.)', value: '35–45', sub: 'this week', tone: 'good' },
    ],
    sources: [
      { label: 'Campaign: Google Search – Motors & Drives', link: '/marketing/campaigns/c12', icon: 'campaign' },
      { label: 'Lead CRM: overdue follow-ups', link: '/marketing/leads?filter=overdue', icon: 'view_kanban' },
      { label: 'Campaign: LinkedIn – Decision Makers ABM', link: '/marketing/campaigns/c02', icon: 'campaign' },
    ],
    assumptions: ['Estimates use each channel’s last-30-day conversion rates.'],
    action: c12.status === 'paused'
      ? { id: 'resume-c12', label: 'Resume “Google Search – Motors & Drives”', description: 'Sets the campaign back to Active with its remaining budget.', confirm: 'Resume campaign' }
      : { id: 'resume-c12', label: '“Google Search – Motors & Drives” is already active', description: '', confirm: '', disabled: 'Already active' },
  };
}

function pipeline(s: DemoState): AiAnswer {
  const open = s.leads.filter((l) => !['won', 'lost'].includes(l.stage));
  const overdue = open.filter((l) => l.nextFollowUp && l.nextFollowUp < s.anchorDate).sort((a, b) => a.nextFollowUp!.localeCompare(b.nextFollowUp!));
  const stages = ['new', 'contacted', 'qualified', 'proposal'] as const;
  const won = s.leads.filter((l) => l.stage === 'won');
  const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? '';
  return {
    promptId: 'pipeline',
    paragraphs: [
      `Open pipeline is ${formatInr(open.reduce((a, l) => a + l.value, 0))} across ${open.length} leads. ${won.length} deals worth ${formatInr(won.reduce((a, l) => a + l.value, 0))} were won recently.`,
      `${overdue.length} follow-ups are overdue — the oldest is ${overdue.length ? diffDays(overdue[0].nextFollowUp!, s.anchorDate) : 0} days late (${overdue[0]?.company ?? '—'}). Proposal-stage leads deserve attention first: they convert at about 37%.`,
    ],
    metrics: [
      ...stages.map((st) => {
        const ls = open.filter((l) => l.stage === st);
        return { label: st[0].toUpperCase() + st.slice(1), value: formatInr(ls.reduce((a, l) => a + l.value, 0)), sub: `${ls.length} leads`, tone: 'neutral' as const };
      }),
    ],
    chart: {
      title: 'Open pipeline by stage', type: 'bar', labels: stages.map((s2) => s2[0].toUpperCase() + s2.slice(1)),
      series: [{ label: 'Pipeline value', data: stages.map((st) => open.filter((l) => l.stage === st).reduce((a, l) => a + l.value, 0)), color: '#4f46e5' }], yFormat: 'inr',
    },
    table: {
      title: 'Overdue follow-ups', columns: ['Company', 'Stage', 'Value', 'Owner', 'Was due'],
      rows: overdue.map((l) => [l.company, l.stage, formatInr(l.value), name(l.owner), formatDate(l.nextFollowUp)]),
    },
    sources: [
      { label: 'Lead CRM: overdue filter', link: '/marketing/leads?filter=overdue', icon: 'view_kanban' },
      ...overdue.slice(0, 2).map((l) => ({ label: `Lead: ${l.company}`, link: `/marketing/leads?lead=${l.id}`, icon: 'person' })),
    ],
    assumptions: ['Stage conversion rates use the last 6 months of CRM history.'],
    action: overdue.length
      ? { id: 'remind-owners', label: `Send reminders to the owners of ${overdue.length} overdue leads`, description: 'Creates a call task per lead (due today) and notifies each owner.', confirm: 'Send reminders' }
      : undefined,
  };
}

function seo(s: DemoState): AiAnswer {
  const d = s.seo.daily;
  const sum = (from: number, to: number, i: number) => d.slice(from, to).reduce((a, r) => a + r[i], 0);
  const n = d.length;
  const clicksNow = sum(n - 28, n, 1);
  const clicksPrev = sum(n - 56, n - 28, 1);
  const posNow = sum(n - 28, n, 2) / 28;
  const kw = s.seo.keywords[0];
  const comps = s.competitors.competitors.filter((c) => !c.hindiContent);
  return {
    promptId: 'seo',
    paragraphs: [
      `Organic clicks are up ${pctChange(clicksNow, clicksPrev).toFixed(1)}% over the last 28 days (${formatNum(clicksNow)} clicks) and average position improved to ${posNow.toFixed(1)}. Share of voice is ${s.competitors.us.shareOfVoice}% — the highest in the category.`,
      `One warning: “${kw.keyword}” slipped from #${kw.history[0]} to #${kw.position} in 4 weeks and Vardhan Flowtech now ranks above us. They launched 12 new ads on related terms this week.`,
      `Biggest opening: ${comps.map((c) => c.name).join(', ')} have no Hindi content, while Hindi pump searches are growing. Our Hindi pages already rank top-5 for “पंप की कीमत”.`,
    ],
    metrics: [
      { label: 'Organic clicks (28 days)', value: formatNum(clicksNow), sub: `${pctChange(clicksNow, clicksPrev).toFixed(1)}% vs previous`, tone: 'good' },
      { label: 'Avg. position', value: posNow.toFixed(1), tone: 'good' },
      { label: `“${kw.keyword}”`, value: `#${kw.position}`, sub: `was #${kw.history[0]}`, tone: 'bad' },
      { label: 'Share of voice', value: `${s.competitors.us.shareOfVoice}%`, sub: 'rank 1 of 6', tone: 'good' },
    ],
    chart: {
      title: `Ranking: “${kw.keyword}” (weekly, lower is better)`, type: 'line', labels: kw.history.map((_, i) => `W${i + 1}`),
      series: [{ label: 'Position', data: kw.history, color: '#ef4444' }], yFormat: 'pos',
    },
    sources: [
      { label: 'Website & SEO: keyword table', link: '/marketing/seo', icon: 'travel_explore' },
      { label: 'Competitor: Vardhan Flowtech', link: '/marketing/competitors', icon: 'radar' },
    ],
    assumptions: ['Search data is a 1-day-delayed sample of Search Console metrics.', 'Share of voice blends organic ranking and social mentions.'],
    action: { id: 'hindi-brief', label: 'Create a Hindi content brief in Content Studio', description: 'Adds a Hindi draft (“सोलर पंप से खेती की लागत घटाएँ”) to the content board for the team to refine and submit.', confirm: 'Create draft' },
  };
}

/** Executes the action from an answer against the API. Returns a message and a link to the changed record. */
export function runAction(id: string, api: MarketingApi, userId: string): { message: string; link: string } {
  const s = api.state();
  switch (id) {
    case 'move-budget':
      api.moveBudget('c03', 'c01', 15000);
      return { message: 'Moved ₹15,000 from Meta – Year-End Clearance to Google Search – Industrial Pumps', link: '/marketing/campaigns/c01' };
    case 'pause-c03':
      api.setCampaignStatus('c03', 'paused');
      return { message: 'Paused “Meta – Year-End Clearance”', link: '/marketing/campaigns/c03' };
    case 'resume-c12':
      api.setCampaignStatus('c12', 'active');
      return { message: 'Resumed “Google Search – Motors & Drives”', link: '/marketing/campaigns/c12' };
    case 'linkedin-task':
      api.createTask({ title: 'Restore 3-field LinkedIn lead form and A/B test', detail: 'Conversion halved after the 7-field form went live.', owner: 'u-head', due: addDays(s.anchorDate, 2), source: 'AI Marketing Brain' });
      return { message: 'Task created for Priya Nair (due in 2 days)', link: '/marketing/campaigns/c02' };
    case 'create-festive': {
      const { campaign } = api.createCampaign({
        name: 'Google + Meta – Sankranti & Pongal Festive Offers', channel: 'google', objective: 'Sales', audience: 'Farmers, contractors & dealers in MH, GJ, PB, TN',
        budget: 180000, startDate: addDays(s.anchorDate, 7), endDate: addDays(s.anchorDate, 28), headline: 'Festive pump offers – up to 15% off + free installation', creatives: 6,
      });
      return { message: 'Campaign draft created: Sankranti & Pongal Festive Offers', link: `/marketing/campaigns/${campaign.id}` };
    }
    case 'remind-owners': {
      const overdue = s.leads.filter((l) => l.nextFollowUp && l.nextFollowUp < s.anchorDate && !['won', 'lost'].includes(l.stage));
      overdue.forEach((l) => api.addLeadTask(l.id, 'Call back today (AI reminder)', s.anchorDate));
      api.notify({ type: 'overdue', title: `Reminders sent for ${overdue.length} overdue leads`, body: 'Each owner got a “Call back today” task.', link: '/marketing/leads?filter=overdue', roles: ['founder', 'head', 'executive'] });
      return { message: `Reminders sent – ${overdue.length} call tasks created`, link: '/marketing/leads?filter=overdue' };
    }
    case 'hindi-brief': {
      api.createContent({
        title: 'सोलर पंप से खेती की लागत घटाएँ', platform: 'facebook', language: 'hi', author: userId,
        body: 'सोलर सबमर्सिबल पंप लगाइए और डीज़ल का ख़र्च 70% तक बचाइए। सरकारी सब्सिडी की जानकारी और मुफ़्त साइट विज़िट के लिए आज ही संपर्क करें।',
        hashtags: ['#सोलरपंप', '#किसान', '#AutrixDemo'], imagePrompt: 'Farmer next to a solar panel array powering a submersible pump, warm morning light',
      });
      return { message: 'Hindi draft added to Content Studio', link: '/marketing/content' };
    }
  }
  return { message: 'Done', link: '/marketing/command-centre' };
}

/** "This week's story" for the Command Centre. */
export function weeklyStory(s: DemoState): { bullets: { text: string; tone: 'good' | 'bad' | 'neutral' }[]; sources: AiSource[] } {
  const to = yesterday(s);
  const now = totalsFor(s.campaigns, addDays(to, -6), to);
  const prev = totalsFor(s.campaigns, addDays(to, -13), addDays(to, -7));
  const top = s.campaigns.filter((c) => c.status === 'active').map((c) => ({ c, t: campaignTotals(c, addDays(to, -6), to) })).sort((a, b) => b.t.leads - a.t.leads)[0];
  const c03 = s.campaigns.find((c) => c.id === 'c03')!;
  const c03t = campaignTotals(c03);
  const li = s.campaigns.find((c) => c.id === 'c02')!;
  const liNow = campaignTotals(li, addDays(to, -20), to).leads;
  const liPrev = campaignTotals(li, addDays(to, -41), addDays(to, -21)).leads;
  const ch = pctChange(now.leads, prev.leads);
  return {
    bullets: [
      { text: `Leads ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(0)}% this week (${now.leads} vs ${prev.leads}). “${top.c.name}” delivered the most: ${top.t.leads} leads at ${formatInr(top.t.cpl)} each.`, tone: ch >= 0 ? 'good' : 'bad' },
      c03.status === 'active'
        ? { text: `“${c03.name}” has spent ${((c03t.spend / c03.budget) * 100).toFixed(0)}% of its budget with ${(flightProgress(c03, s.anchorDate) * 100).toFixed(0)}% of the flight gone and a ${c03t.roas.toFixed(1)}× ROAS — pause it or move ₹15k to Google Search.`, tone: 'bad' }
        : { text: `“${c03.name}” is paused, protecting ${formatInr(c03.budget - c03t.spend)} of budget. Google Search is absorbing the demand at a lower CPL.`, tone: 'good' },
      { text: `LinkedIn leads are down ${Math.abs(pctChange(liNow, liPrev)).toFixed(0)}% over 3 weeks (${liNow} vs ${liPrev}) while clicks held steady — the longer lead form is the likely cause.`, tone: 'bad' },
    ],
    sources: [
      { label: top.c.name, link: `/marketing/campaigns/${top.c.id}`, icon: 'campaign' },
      { label: c03.name, link: '/marketing/campaigns/c03', icon: 'campaign' },
      { label: li.name, link: '/marketing/campaigns/c02', icon: 'campaign' },
      { label: 'AI Brain: Why did LinkedIn leads drop?', link: '/marketing/ai-brain?q=linkedin', icon: 'psychology' },
    ],
  };
}

export { channelMeta };
