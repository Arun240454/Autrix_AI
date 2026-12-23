// Deterministic seed generator for the Autrix Marketing demo.
// Run: node tools/generate-seed.mjs   (writes src/assets/seed/*.json)
// All data is fictional. Dates are generated relative to ANCHOR; the app shifts
// them at load time so the history always ends "today".
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'seed');
const ANCHOR = '2026-12-23';

// ---------- helpers ----------
let s = 20261223;
function rnd() {
  s |= 0; s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rnd() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const noise = (amp = 0.15) => 1 + (rnd() * 2 - 1) * amp;
const DAY = 86400000;
const d = (iso) => new Date(iso + 'T00:00:00Z');
const iso = (date) => date.toISOString().slice(0, 10);
const addDays = (isoDate, n) => iso(new Date(d(isoDate).getTime() + n * DAY));
const diffDays = (a, b) => Math.round((d(b) - d(a)) / DAY);
const at = (isoDate, hh = 10, mm = 0) => `${isoDate}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`;
const T = ANCHOR;
const HISTORY_START = addDays(T, -547); // ~18 months

function write(name, data) {
  writeFileSync(join(OUT, name + '.json'), JSON.stringify(data));
}

// ---------- users ----------
const users = [
  { id: 'u-founder', name: 'Vikram Rao', title: 'Founder & CEO', role: 'founder', email: 'vikram.rao@example.com', initials: 'VR', color: '#3f37c9' },
  { id: 'u-head', name: 'Priya Nair', title: 'Head of Marketing', role: 'head', email: 'priya.nair@example.com', initials: 'PN', color: '#0f9d8f' },
  { id: 'u-exec', name: 'Arjun Desai', title: 'Marketing Executive', role: 'executive', email: 'arjun.desai@example.com', initials: 'AD', color: '#d97706' },
  { id: 'u-exec2', name: 'Neha Kulkarni', title: 'Marketing Executive', role: 'executive', email: 'neha.kulkarni@example.com', initials: 'NK', color: '#be185d' },
  { id: 'u-sales', name: 'Sameer Joshi', title: 'Sales Manager', role: 'sales', email: 'sameer.joshi@example.com', initials: 'SJ', color: '#2563eb' },
];
const owners = ['u-head', 'u-exec', 'u-exec2'];

// ---------- campaigns ----------
// daily tuple: [spend, impressions, clicks, leads, revenue]
function daily(c, opts) {
  const out = [];
  const last = c.stopDate ?? (c.endDate < T ? c.endDate : addDays(T, -1));
  const n = diffDays(c.startDate, last) + 1;
  for (let i = 0; i < n; i++) {
    const date = addDays(c.startDate, i);
    const dow = d(date).getUTCDay();
    const weekend = dow === 0 || dow === 6 ? opts.weekend ?? 0.75 : 1;
    const mod = opts.mod ? opts.mod(date, i, n) : 1;
    const spend = Math.round(opts.spend * weekend * noise(0.12) * (opts.spendMod ? opts.spendMod(date, i, n) : 1));
    const clicks = Math.max(0, Math.round((spend / opts.cpc) * noise(0.1)));
    const impressions = Math.round((clicks / opts.ctr) * noise(0.1));
    const leadsF = clicks * opts.cvr * mod * noise(0.35);
    const leads = Math.max(0, Math.round(leadsF));
    const revenue = Math.round(leads * opts.rpl * noise(0.4));
    out.push([spend, impressions, clicks, leads, revenue]);
  }
  return out;
}

const C = (o) => o;
const campaigns = [
  C({ id: 'c01', name: 'Google Search – Industrial Pumps', channel: 'google', objective: 'Lead generation', status: 'active', startDate: HISTORY_START, endDate: addDays(T, 98), budget: 7500000, audience: 'Plant & maintenance heads searching pump keywords, Tier-1/2 cities', owner: 'u-head', creatives: 12,
    gen: { spend: 12500, cpc: 38, ctr: 0.052, cvr: 0.031, rpl: 7600 } }),
  C({ id: 'c02', name: 'LinkedIn – Decision Makers ABM', channel: 'linkedin', objective: 'Lead generation', status: 'active', startDate: HISTORY_START, endDate: addDays(T, 98), budget: 5200000, audience: 'Ops directors & procurement heads, 200+ employee manufacturers', owner: 'u-head', creatives: 8,
    gen: { spend: 8000, cpc: 145, ctr: 0.0062, cvr: 0.058, rpl: 9800, mod: (date) => (diffDays(date, T) <= 21 ? 0.42 : 1) } }),
  C({ id: 'c03', name: 'Meta – Year-End Clearance', channel: 'meta', objective: 'Sales', status: 'active', startDate: addDays(T, -22), endDate: addDays(T, 23), budget: 450000, audience: 'SME owners, dealers & contractors, Maharashtra + Gujarat', owner: 'u-exec', creatives: 6,
    gen: { spend: 17800, cpc: 11, ctr: 0.014, cvr: 0.0021, rpl: 6000 } }),
  C({ id: 'c04', name: 'Email – Monthly Nurture', channel: 'email', objective: 'Nurture', status: 'active', startDate: HISTORY_START, endDate: addDays(T, 98), budget: 600000, audience: 'All opted-in leads and customers (8,420 contacts)', owner: 'u-exec2', creatives: 18,
    gen: { spend: 900, cpc: 2.2, ctr: 0.21, cvr: 0.0042, rpl: 11000, weekend: 0.3 } }),
  C({ id: 'c05', name: 'WhatsApp – Dealer Re-engagement', channel: 'whatsapp', objective: 'Re-engagement', status: 'active', startDate: addDays(T, -83), endDate: addDays(T, 67), budget: 240000, audience: 'Dormant dealers (no order in 90 days)', owner: 'u-exec', creatives: 4,
    gen: { spend: 1500, cpc: 1.6, ctr: 0.62, cvr: 0.0011, rpl: 14000, weekend: 0.5 } }),
  C({ id: 'c06', name: 'SEO – Always-on Content Engine', channel: 'seo', objective: 'Organic growth', status: 'active', startDate: HISTORY_START, endDate: addDays(T, 98), budget: 2100000, audience: 'Organic search visitors', owner: 'u-exec2', creatives: 64,
    gen: { spend: 3200, cpc: 3.4, ctr: 0.034, cvr: 0.0027, rpl: 8200, weekend: 0.85, mod: (_d, i, n) => 0.7 + 0.5 * (i / n) } }),
  C({ id: 'c07', name: 'Google Display – Remarketing', channel: 'google', objective: 'Remarketing', status: 'active', startDate: addDays(T, -52), endDate: addDays(T, 39), budget: 380000, audience: 'Website visitors last 60 days', owner: 'u-exec', creatives: 10,
    gen: { spend: 4000, cpc: 9, ctr: 0.0031, cvr: 0.0024, rpl: 5200 } }),
  C({ id: 'c08', name: 'Meta – Lead Gen Forms Q4', channel: 'meta', objective: 'Lead generation', status: 'paused', startDate: addDays(T, -83), endDate: addDays(T, 8), stopDate: addDays(T, -13), budget: 520000, audience: 'Manufacturing SMEs, 25–55, India', owner: 'u-exec2', creatives: 5,
    gen: { spend: 6200, cpc: 14, ctr: 0.011, cvr: 0.011, rpl: 2900 } }),
  C({ id: 'c09', name: 'LinkedIn – Plant Heads Webinar', channel: 'linkedin', objective: 'Event registrations', status: 'completed', startDate: addDays(T, -38), endDate: addDays(T, -3), budget: 280000, audience: 'Plant heads & maintenance managers', owner: 'u-head', creatives: 4,
    gen: { spend: 7600, cpc: 120, ctr: 0.007, cvr: 0.07, rpl: 6100 } }),
  C({ id: 'c10', name: 'Google Search – Republic Day Expo Push', channel: 'google', objective: 'Event footfall', status: 'scheduled', startDate: addDays(T, 13), endDate: addDays(T, 39), budget: 320000, audience: 'Expo visitors & industrial buyers, NCR', owner: 'u-exec', creatives: 6, approval: 'pending' }),
  C({ id: 'c11', name: 'Meta – Hindi Regional Awareness', channel: 'meta', objective: 'Awareness', status: 'scheduled', startDate: addDays(T, 18), endDate: addDays(T, 49), budget: 150000, audience: 'Hindi-speaking SME owners, UP, MP, Rajasthan', owner: 'u-exec2', creatives: 5 }),
  C({ id: 'c12', name: 'Google Search – Motors & Drives', channel: 'google', objective: 'Lead generation', status: 'paused', startDate: addDays(T, -113), endDate: addDays(T, 39), stopDate: addDays(T, -18), budget: 900000, audience: 'Motor & VFD buyers', owner: 'u-head', creatives: 8,
    gen: { spend: 5200, cpc: 46, ctr: 0.041, cvr: 0.022, rpl: 5100 } }),
  C({ id: 'c13', name: 'Meta – Monsoon Pump Sale 2025', channel: 'meta', objective: 'Sales', status: 'completed', startDate: addDays(HISTORY_START, 8), endDate: addDays(HISTORY_START, 69), budget: 600000, audience: 'Farmers & contractors, Maharashtra', owner: 'u-exec', creatives: 6,
    gen: { spend: 9200, cpc: 10, ctr: 0.015, cvr: 0.0046, rpl: 5600 } }),
  C({ id: 'c14', name: 'Google – Diwali Industrial Offers 2025', channel: 'google', objective: 'Sales', status: 'completed', startDate: addDays(T, -448), endDate: addDays(T, -404), budget: 700000, audience: 'Industrial buyers, pan-India', owner: 'u-head', creatives: 9,
    gen: { spend: 14500, cpc: 41, ctr: 0.047, cvr: 0.026, rpl: 7100 } }),
  C({ id: 'c15', name: 'Email – Diwali Greetings 2025', channel: 'email', objective: 'Engagement', status: 'completed', startDate: addDays(T, -440), endDate: addDays(T, -425), budget: 40000, audience: 'All customers', owner: 'u-exec2', creatives: 2,
    gen: { spend: 2400, cpc: 2, ctr: 0.24, cvr: 0.003, rpl: 9000 } }),
  C({ id: 'c16', name: 'Meta – Delhi Trade Fair 2026', channel: 'meta', objective: 'Event footfall', status: 'completed', startDate: addDays(T, -325), endDate: addDays(T, -298), budget: 350000, audience: 'NCR industrial buyers', owner: 'u-exec', creatives: 5,
    gen: { spend: 11800, cpc: 12, ctr: 0.013, cvr: 0.0052, rpl: 4800 } }),
  C({ id: 'c17', name: 'Google – FY27 Kickoff Search', channel: 'google', objective: 'Lead generation', status: 'completed', startDate: addDays(T, -266), endDate: addDays(T, -206), budget: 650000, audience: 'Procurement teams starting FY budgets', owner: 'u-head', creatives: 8,
    gen: { spend: 10200, cpc: 40, ctr: 0.049, cvr: 0.028, rpl: 6900 } }),
  C({ id: 'c18', name: 'Meta – Monsoon Pump Sale 2026', channel: 'meta', objective: 'Sales', status: 'completed', startDate: addDays(T, -191), endDate: addDays(T, -130), budget: 680000, audience: 'Farmers & contractors, MH + KA', owner: 'u-exec', creatives: 7,
    gen: { spend: 10600, cpc: 10, ctr: 0.016, cvr: 0.005, rpl: 5900 } }),
  C({ id: 'c19', name: 'LinkedIn – Thought Leadership Q2', channel: 'linkedin', objective: 'Awareness', status: 'completed', startDate: addDays(T, -175), endDate: addDays(T, -84), budget: 540000, audience: 'CXOs in manufacturing', owner: 'u-head', creatives: 12,
    gen: { spend: 5600, cpc: 130, ctr: 0.0068, cvr: 0.05, rpl: 8800 } }),
  C({ id: 'c20', name: 'Google – Diwali Industrial Offers 2026', channel: 'google', objective: 'Sales', status: 'completed', startDate: addDays(T, -83), endDate: addDays(T, -43), budget: 820000, audience: 'Industrial buyers, pan-India', owner: 'u-head', creatives: 10,
    gen: { spend: 18200, cpc: 42, ctr: 0.05, cvr: 0.029, rpl: 7400 } }),
  C({ id: 'c21', name: 'WhatsApp – Diwali Dealer Greetings 2026', channel: 'whatsapp', objective: 'Engagement', status: 'completed', startDate: addDays(T, -69), endDate: addDays(T, -48), budget: 60000, audience: 'All active dealers', owner: 'u-exec', creatives: 3,
    gen: { spend: 2600, cpc: 1.5, ctr: 0.66, cvr: 0.0014, rpl: 12500 } }),
];
for (const c of campaigns) {
  c.daily = c.gen ? daily(c, c.gen) : [];
  if (c.gen) {
    c.kpi = { cpc: c.gen.cpc };
  }
  delete c.gen;
  c.approval = c.approval ?? 'approved';
}

// ---------- leads (CRM) ----------
const prefixes = ['Shree Ganesh', 'Sapphire', 'Pinnacle', 'Navkar', 'Suryoday', 'Vasundhara', 'Konark', 'Deccan', 'Malabar', 'Sabarmati', 'Aravali', 'Nilgiri', 'Godavari', 'Chambal', 'Tapti', 'Shivalik', 'Kalinga', 'Rohini', 'Ujjwal', 'Prabhat', 'Amrut', 'Kesar', 'Vindhya', 'Mahanadi', 'Sahyog', 'Akshay', 'Satpura', 'Nandi', 'Indrayani', 'Krishna Valley', 'Gomti', 'Banas', 'Sharda', 'Hiranya', 'Vaigai', 'Palash', 'Tungabhadra', 'Kosi', 'Revati', 'Damodar', 'Saraswati', 'Kaveri Delta', 'Mandakini', 'Pench', 'Purna', 'Bhima', 'Ketaki', 'Ganga Sagar', 'Sindhu'];
const suffixes = [['Agro Processors', 'Food & Agro'], ['Textile Mills', 'Textiles'], ['Pharma Labs', 'Pharma'], ['Steel Fabricators', 'Metals'], ['Packaging Solutions', 'Packaging'], ['Chemicals', 'Chemicals'], ['Infra Projects', 'Infrastructure'], ['Food Industries', 'Food & Agro'], ['Auto Components', 'Automotive'], ['Paper Mills', 'Paper'], ['Cement Works', 'Infrastructure'], ['Dairy Co-operative', 'Food & Agro'], ['Water Utilities', 'Utilities'], ['Polymers', 'Chemicals']];
const firstNames = ['Rahul', 'Sneha', 'Amit', 'Kavita', 'Rajesh', 'Pooja', 'Sandeep', 'Anjali', 'Manoj', 'Deepa', 'Suresh', 'Ritu', 'Nitin', 'Meera', 'Harish', 'Swati', 'Gaurav', 'Lakshmi', 'Vivek', 'Farah', 'Imran', 'Gurpreet', 'Joseph', 'Ananya', 'Karthik', 'Shalini', 'Tarun', 'Bhavna', 'Ashok', 'Divya'];
const lastNames = ['Sharma', 'Patil', 'Iyer', 'Reddy', 'Gupta', 'Shah', 'Menon', 'Chatterjee', 'Singh', 'Pillai', 'Agarwal', 'Bhat', 'Khan', 'Fernandes', 'Mishra', 'Naidu', 'Kapoor', 'Saxena', 'Hegde', 'Thakur'];
const titles = ['Plant Head', 'Head of Procurement', 'Maintenance Manager', 'Operations Director', 'Purchase Manager', 'GM – Projects', 'Managing Director', 'VP Engineering'];
const cities = ['Pune', 'Ahmedabad', 'Chennai', 'Coimbatore', 'Indore', 'Nagpur', 'Ludhiana', 'Vadodara', 'Hyderabad', 'Bengaluru', 'Nashik', 'Rajkot', 'Jaipur', 'Lucknow', 'Kolkata', 'Surat'];
const sizes = ['SME (50–200)', 'Mid-market (200–1000)', 'Enterprise (1000+)'];
const products = ['Centrifugal pumps', 'Submersible pumps', 'IE3 motors', 'VFD drives', 'Pump automation kit', 'AMC contract', 'Dosing systems'];
const leadCampaigns = [['c01', 'google', 14], ['c02', 'linkedin', 7], ['c03', 'meta', 5], ['c04', 'email', 4], ['c05', 'whatsapp', 3], ['c06', 'seo', 6], ['c07', 'google', 3], ['c08', 'meta', 3], ['c09', 'linkedin', 3]];
const stagePlan = [['new', 10], ['contacted', 10], ['qualified', 9], ['proposal', 7], ['won', 7], ['lost', 5]];
const stageList = stagePlan.flatMap(([st, n]) => Array(n).fill(st));
const srcList = leadCampaigns.flatMap(([id, ch, n]) => Array(n).fill([id, ch]));
// shuffle sources
for (let i = srcList.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [srcList[i], srcList[j]] = [srcList[j], srcList[i]]; }
const leads = [];
const overdueIdx = new Set([2, 13, 21, 27, 33]); // open-stage leads that are overdue (indexes of open leads)
let openCounter = 0;
const lostReasons = ['Chose cheaper local vendor', 'Budget frozen till next FY', 'No response after proposal', 'Went with existing supplier', 'Project cancelled'];
for (let i = 0; i < 48; i++) {
  const stage = stageList[i];
  const [campaignId, channel] = srcList[i];
  const [suffix, industry] = suffixes[i % suffixes.length];
  const company = `${prefixes[i]} ${suffix} Pvt Ltd`;
  const fn = firstNames[i % firstNames.length];
  const ln = lastNames[(i * 7) % lastNames.length];
  const size = sizes[i % 3];
  const base = size.startsWith('SME') ? between(180000, 900000) : size.startsWith('Mid') ? between(700000, 2600000) : between(1800000, 4800000);
  const value = Math.round(base / 5000) * 5000;
  const created = addDays(T, -int(3, 75));
  const open = !['won', 'lost'].includes(stage);
  let nextFollowUp = null;
  if (open) {
    nextFollowUp = overdueIdx.has(openCounter) ? addDays(T, -int(2, 9)) : addDays(T, int(1, 12));
    openCounter++;
  }
  const scoreBase = { new: 45, contacted: 55, qualified: 70, proposal: 80, won: 92, lost: 30 }[stage];
  const owner = owners[i % 3];
  const product = products[i % products.length];
  const email = `${fn.toLowerCase()}.${ln.toLowerCase()}@example.com`;
  const timeline = [
    { date: at(created, 10, 15), type: 'created', text: `Lead captured from ${campaigns.find((c) => c.id === campaignId).name}` },
  ];
  if (stage !== 'new') timeline.push({ date: at(addDays(created, 2), 12, 30), type: 'call', text: `Discovery call with ${fn} – interested in ${product.toLowerCase()}` });
  if (['qualified', 'proposal', 'won', 'lost'].includes(stage)) timeline.push({ date: at(addDays(created, 6), 16, 0), type: 'meeting', text: 'Site visit done; requirement and budget confirmed' });
  if (['proposal', 'won', 'lost'].includes(stage)) timeline.push({ date: at(addDays(created, 11), 11, 45), type: 'email', text: `Proposal sent – ₹${(value / 100000).toFixed(1)}L` });
  if (stage === 'won') timeline.push({ date: at(addDays(created, 18), 15, 20), type: 'won', text: 'PO received 🎉' });
  if (stage === 'lost') timeline.push({ date: at(addDays(created, 17), 15, 20), type: 'lost', text: `Marked lost – ${lostReasons[i % lostReasons.length]}` });
  leads.push({
    id: `L${String(1001 + i)}`,
    company, contact: `${fn} ${ln}`, title: titles[i % titles.length], email,
    phone: `+91 55500 ${String(10000 + i * 137).slice(0, 5)}`,
    city: cities[i % cities.length], industry, size, product,
    campaignId, channel, value, owner, stage,
    score: Math.min(99, Math.max(12, Math.round(scoreBase + between(-10, 10)))),
    createdAt: created, nextFollowUp,
    lostReason: stage === 'lost' ? lostReasons[i % lostReasons.length] : null,
    timeline,
    notes: [{ date: at(addDays(created, 1), 9, 40), author: owner, text: pick([`Uses a competitor's pumps today; pain point is frequent breakdowns.`, `Expanding plant capacity next quarter.`, `Asked for IE3 efficiency data and payback calculation.`, `Decision committee of 3 – MD signs above ₹10L.`, `Prefers WhatsApp for quick updates.`]) }],
    tasks: open ? [{ id: `T${1001 + i}`, title: pick(['Share case study', 'Call to confirm site visit', 'Send revised quote', 'Book demo at plant', 'Follow up on proposal']), due: nextFollowUp, done: false }] : [],
    handedOff: false,
  });
}

// ---------- content (Content Studio + Social) ----------
const platforms = ['linkedin', 'instagram', 'facebook', 'x', 'youtube'];
const postTopics = [
  ['How IE3 motors cut your power bill by 18%', 'Energy-efficiency explainer'],
  ['Customer story: 40% less downtime at a Pune dairy plant', 'Case study'],
  ['5 signs your pump needs servicing before summer', 'Tips'],
  ['Inside our Coimbatore test bay', 'Behind the scenes'],
  ['Meet the team behind our 24×7 service desk', 'Culture'],
  ['VFD basics in 60 seconds', 'Short video'],
  ['Why smart pump automation pays back in 11 months', 'ROI explainer'],
  ['Our new solar-ready submersible range', 'Product launch'],
  ['Year-end clearance: up to 22% off on select pumps', 'Offer'],
  ['Visit us at the Republic Day Industrial Expo', 'Event'],
  ['Water-saving tips for process industries', 'Sustainability'],
  ['Q&A with our Head of Engineering', 'Interview'],
];
const content = [];
let cid = 1;
// published posts – last ~90 days, ~5/week
for (let day = -90; day <= -1; day++) {
  const date = addDays(T, day);
  const dow = d(date).getUTCDay();
  if (dow === 0 || (dow === 6 && rnd() < 0.7) || rnd() < 0.25) continue;
  const platform = pick(['linkedin', 'linkedin', 'instagram', 'facebook', 'x', 'youtube']);
  const [title, kind] = pick(postTopics);
  const reach = Math.round({ linkedin: 5200, instagram: 7800, facebook: 6100, x: 3100, youtube: 4300 }[platform] * noise(0.5));
  const er = { linkedin: 0.052, instagram: 0.067, facebook: 0.038, x: 0.025, youtube: 0.058 }[platform] * noise(0.35);
  const eng = Math.round(reach * er);
  content.push({
    id: `CT${String(cid++).padStart(3, '0')}`, title, kind, platform, language: rnd() < 0.15 ? 'hi' : 'en',
    body: `${title}. Talk to our engineers for a free assessment.`, hashtags: ['#AutrixDemo', '#Manufacturing', '#MakeInIndia'],
    imagePrompt: `Clean industrial photo, ${kind.toLowerCase()}, brand indigo and teal accents`,
    status: 'published', author: pick(['u-exec', 'u-exec2']), createdAt: addDays(date, -4),
    scheduledAt: at(date, pick([9, 11, 13, 17, 18]), 30), publishedAt: at(date, 10, 0),
    metrics: { impressions: Math.round(reach * 1.6), reach, likes: Math.round(eng * 0.72), comments: Math.round(eng * 0.12), shares: Math.round(eng * 0.16) },
  });
}
const pipelineContent = [
  // scheduled (approved & on calendar)
  { title: 'Year-end clearance – last 10 days', platform: 'instagram', status: 'scheduled', day: 0, hh: 18, author: 'u-exec' },
  { title: 'Customer story: Nashik textile mill saves ₹9.6L/yr', platform: 'linkedin', status: 'scheduled', day: 2, hh: 10, author: 'u-exec2' },
  { title: 'New Year wishes from Team Autrix Demo', platform: 'facebook', status: 'scheduled', day: 8, hh: 9, author: 'u-exec' },
  { title: 'VFD basics in 60 seconds (Part 2)', platform: 'youtube', status: 'scheduled', day: 4, hh: 17, author: 'u-exec2' },
  { title: 'Republic Day Expo – meet us at Hall 4', platform: 'linkedin', status: 'scheduled', day: 6, hh: 11, author: 'u-exec' },
  { title: 'Pump maintenance checklist (thread)', platform: 'x', status: 'scheduled', day: 3, hh: 13, author: 'u-exec' },
  { title: 'Behind the scenes: winter service drive', platform: 'instagram', status: 'scheduled', day: 5, hh: 19, author: 'u-exec2' },
  // approved, not yet scheduled
  { title: 'Solar-ready submersible range – launch teaser', platform: 'linkedin', status: 'approved', author: 'u-exec2' },
  { title: 'Plant heads webinar – recording highlights', platform: 'youtube', status: 'approved', author: 'u-exec' },
  // in review – 2 pending approvals
  { title: 'Hindi explainer: IE3 मोटर से बिजली बचत', platform: 'facebook', status: 'review', author: 'u-exec', language: 'hi', approvalId: 'AP-1042' },
  { title: 'Case study: 40% less downtime at a Pune dairy', platform: 'linkedin', status: 'review', author: 'u-exec2', approvalId: 'AP-1043' },
  // drafts
  { title: 'Water-saving tips for process industries', platform: 'linkedin', status: 'draft', author: 'u-exec' },
  { title: 'Q&A with our Head of Engineering', platform: 'youtube', status: 'draft', author: 'u-exec2' },
  { title: 'Why automation pays back in 11 months', platform: 'instagram', status: 'draft', author: 'u-exec' },
];
for (const p of pipelineContent) {
  content.push({
    id: `CT${String(cid++).padStart(3, '0')}`, title: p.title, kind: 'Post', platform: p.platform, language: p.language ?? 'en',
    body: p.language === 'hi'
      ? 'IE3 मोटर अपनाइए और बिजली के बिल में 18% तक की बचत कीजिए। मुफ़्त ऊर्जा ऑडिट के लिए आज ही संपर्क करें।'
      : `${p.title}. Our engineers have helped 600+ plants across India run cooler, cheaper and longer. Book a free assessment today.`,
    hashtags: ['#AutrixDemo', '#Manufacturing', p.platform === 'linkedin' ? '#B2B' : '#MakeInIndia'],
    imagePrompt: 'Bright photo of an industrial pump on a clean factory floor, indigo and teal brand accents',
    status: p.status, author: p.author, createdAt: addDays(T, -int(1, 6)),
    scheduledAt: p.day !== undefined ? at(addDays(T, p.day), p.hh, 0) : null, publishedAt: null, metrics: null, approvalId: p.approvalId ?? null,
  });
}

const commentTexts = [
  ['Very useful, please share the IE3 calculation sheet.', 'positive'], ['Service team was quick to respond last week, thanks!', 'positive'],
  ['Do you have dealers in Indore?', 'neutral'], ['What is the warranty on the solar range?', 'neutral'],
  ['Still waiting for my service request since 4 days.', 'negative'], ['Price is on the higher side compared to local brands.', 'negative'],
  ['Great video, clear explanation 👍', 'positive'], ['Is the clearance offer valid for dealers?', 'neutral'],
  ['Installed your pumps last year, zero breakdowns so far.', 'positive'], ['Website enquiry form is not working on mobile.', 'negative'],
  ['Can you share Hindi brochure?', 'neutral'], ['Excellent support at the Delhi fair.', 'positive'],
];
const published = content.filter((c) => c.status === 'published').slice(-24);
const comments = commentTexts.map(([text, sentiment], i) => ({
  id: `CM${100 + i}`, contentId: published[i * 2 % published.length].id, platform: published[i * 2 % published.length].platform,
  author: `${pick(firstNames)} ${pick(lastNames)}`, text, sentiment, date: at(addDays(T, -Math.floor(i / 2) - 1), 9 + (i % 8), 10), replied: false,
}));

// ---------- approvals ----------
const approvals = [
  { id: 'AP-1042', type: 'content', refId: content.find((c) => c.approvalId === 'AP-1042').id, title: 'Hindi explainer: IE3 मोटर से बिजली बचत', amount: null, requester: 'u-exec', requestedAt: at(addDays(T, -1), 16, 20), dueAt: at(addDays(T, 0), 18, 0), status: 'pending', decidedBy: null, comment: null },
  { id: 'AP-1043', type: 'content', refId: content.find((c) => c.approvalId === 'AP-1043').id, title: 'Case study: 40% less downtime at a Pune dairy', amount: null, requester: 'u-exec2', requestedAt: at(T, 9, 5), dueAt: at(addDays(T, 1), 12, 0), status: 'pending', decidedBy: null, comment: null },
  { id: 'AP-1044', type: 'campaign-budget', refId: 'c10', title: 'Google Search – Republic Day Expo Push', amount: 320000, requester: 'u-exec', requestedAt: at(addDays(T, -2), 11, 40), dueAt: at(addDays(T, 0), 13, 0), status: 'pending', decidedBy: null, comment: null },
  { id: 'AP-1031', type: 'campaign-budget', refId: 'c03', title: 'Meta – Year-End Clearance', amount: 450000, requester: 'u-exec', requestedAt: at(addDays(T, -26), 10, 0), dueAt: at(addDays(T, -25), 10, 0), status: 'approved', decidedBy: 'u-founder', comment: 'Go ahead – watch CPL closely.' },
  { id: 'AP-1027', type: 'content', refId: content[content.length - 20].id, title: 'Year-end clearance – last 10 days', amount: null, requester: 'u-exec', requestedAt: at(addDays(T, -5), 12, 0), dueAt: at(addDays(T, -4), 12, 0), status: 'approved', decidedBy: 'u-head', comment: 'Looks good.' },
];

// ---------- SEO ----------
const seoDaily = [];
for (let i = 0; i <= diffDays(HISTORY_START, addDays(T, -1)); i++) {
  const date = addDays(HISTORY_START, i);
  const growth = 1 + i / 600;
  const dow = d(date).getUTCDay();
  const wk = dow === 0 || dow === 6 ? 0.7 : 1;
  const impressions = Math.round(5200 * growth * wk * noise(0.12));
  const ctr = 0.031 + i / 60000;
  const clicks = Math.round(impressions * ctr * noise(0.1));
  const position = +(15.8 - i / 70 + (rnd() - 0.5) * 0.8).toFixed(1);
  seoDaily.push([impressions, clicks, position]);
}
const kwList = [
  ['industrial pumps manufacturer', 4600, 62], ['submersible pump price', 12100, 71], ['ie3 motor price list', 3600, 48], ['centrifugal pump supplier pune', 880, 35],
  ['vfd drive for pump', 1900, 52], ['pump automation system', 1300, 44], ['energy efficient motors india', 2400, 57], ['solar submersible pump', 9900, 68],
  ['pump amc service', 720, 28], ['dosing pump manufacturer', 1600, 46], ['borewell pump 1hp price', 14800, 74], ['water pump for factory', 1000, 39],
  ['industrial motor dealer', 1300, 41], ['pump repair near me', 6600, 55], ['monoblock pump', 8100, 66], ['ie3 vs ie2 motor', 590, 22],
  ['pump efficiency calculator', 480, 19], ['booster pump for building', 2900, 49], ['sewage pump supplier', 1000, 37], ['fire fighting pump set', 1600, 58],
  ['3 phase motor price', 5400, 63], ['पंप की कीमत', 2400, 31], ['agriculture pump subsidy', 4400, 52], ['heat pump industrial', 320, 45], ['vertical turbine pump', 880, 50],
];
const keywords = kwList.map(([kw, volume, difficulty], i) => {
  const position = +(between(1.5, 28)).toFixed(1);
  const change = i === 0 ? -4.2 : i === 1 ? 3.1 : +((rnd() - 0.45) * 6).toFixed(1);
  const hist = []; let p = position + change;
  for (let w = 11; w >= 0; w--) { hist.unshift(+(p).toFixed(1)); p = Math.max(1, p + (rnd() - 0.4) * 1.6); }
  hist[11] = position;
  const ctr = +(Math.max(0.4, 32 / Math.pow(position, 0.9) * noise(0.2))).toFixed(1);
  return { id: `K${i + 1}`, keyword: kw, position, change: +(-change).toFixed(1), volume, difficulty, ctr, url: `/products/${kw.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`, tracked: i < 8, history: hist };
});
keywords[0].change = -4.2; // ranking drop story (moved down 4.2 positions)
keywords[0].position = 9.6; keywords[0].history = [4.8, 5.1, 5.0, 5.3, 5.2, 5.4, 5.1, 5.4, 6.8, 7.9, 8.8, 9.6];
const pages = [
  ['/products/submersible-pumps', 48200, 2100], ['/blog/ie3-vs-ie2-motors', 39100, 1760], ['/products/ie3-motors', 31500, 1210], ['/solutions/pump-automation', 22400, 880],
  ['/blog/pump-maintenance-checklist', 20100, 940], ['/products/solar-pumps', 18800, 610], ['/contact', 9600, 420], ['/hi/products/pumps', 7200, 260], ['/case-studies/pune-dairy', 6100, 290], ['/service/amc', 5400, 230],
].map(([url, impressions, clicks]) => ({ url, impressions, clicks, ctr: +((clicks / impressions) * 100).toFixed(1), position: +between(3, 14).toFixed(1), metaDescription: !['/hi/products/pumps', '/case-studies/pune-dairy', '/service/amc'].includes(url) }));
const techChecks = [
  { id: 'tc1', label: 'HTTPS on all pages', status: 'pass', detail: '214/214 pages served over HTTPS' },
  { id: 'tc2', label: 'Mobile friendly', status: 'pass', detail: 'All templates pass mobile usability' },
  { id: 'tc3', label: 'Core Web Vitals – LCP', status: 'warn', detail: 'LCP 3.1 s on product pages (target < 2.5 s)' },
  { id: 'tc4', label: 'Meta descriptions', status: 'fail', detail: '3 pages missing meta descriptions' },
  { id: 'tc5', label: 'Broken links', status: 'warn', detail: '7 internal links return 404' },
  { id: 'tc6', label: 'XML sitemap', status: 'pass', detail: 'Submitted, 214 URLs indexed' },
  { id: 'tc7', label: 'Structured data', status: 'warn', detail: 'Product schema missing price on 12 pages' },
  { id: 'tc8', label: 'Hreflang for Hindi pages', status: 'fail', detail: 'Hindi pages lack hreflang tags' },
];

// ---------- partners ----------
const partners = [
  { id: 'P1', name: 'Kshitij Electricals', type: 'Distributor', region: 'West', status: 'Active', since: addDays(T, -900), sharedAccounts: 38, mutualCustomers: 14, influencedPipeline: 6850000, color: '#4f46e5' },
  { id: 'P2', name: 'Orbit Systems Integrators', type: 'System Integrator', region: 'South', status: 'Active', since: addDays(T, -600), sharedAccounts: 26, mutualCustomers: 9, influencedPipeline: 9200000, color: '#0d9488' },
  { id: 'P3', name: 'Haritha Energy Consultants', type: 'Consultant', region: 'South', status: 'Active', since: addDays(T, -420), sharedAccounts: 17, mutualCustomers: 6, influencedPipeline: 3100000, color: '#16a34a' },
  { id: 'P4', name: 'Nexa IIoT Labs', type: 'Technology', region: 'Pan-India', status: 'Active', since: addDays(T, -300), sharedAccounts: 21, mutualCustomers: 7, influencedPipeline: 5400000, color: '#c026d3' },
  { id: 'P5', name: 'Gangotri Traders', type: 'Distributor', region: 'North', status: 'Onboarding', since: addDays(T, -45), sharedAccounts: 9, mutualCustomers: 3, influencedPipeline: 1200000, color: '#ea580c' },
  { id: 'P6', name: 'Bayside Facility Services', type: 'Service Partner', region: 'East', status: 'Active', since: addDays(T, -510), sharedAccounts: 12, mutualCustomers: 5, influencedPipeline: 2300000, color: '#0284c7' },
];
const acctNames = ['Rajhans Textiles', 'Mayur Dairy Foods', 'Sunrise Pharma Labs', 'Vijay Steel Rolling', 'Coastal Seafood Exports', 'Neelkanth Cement', 'Om Sai Packaging', 'Greenfield Agro', 'Bharat Paper & Board', 'Zenith Auto Parts', 'Prakash Chemicals', 'Metro Water Works', 'Shubh Polymers', 'Annapurna Foods', 'Unity Infra'];
const mutualCustomers = acctNames.map((company, i) => ({
  id: `MC${i + 1}`, company, partners: [partners[i % 6].id, ...(i % 4 === 0 ? [partners[(i + 2) % 6].id] : [])], industry: suffixes[(i * 3) % suffixes.length][1], size: sizes[i % 3],
  ourProducts: [products[i % products.length]], theirProducts: [pick(['Panels & switchgear', 'SCADA integration', 'Energy audit', 'IIoT sensors', 'Facility AMC'])], upsellScore: int(55, 95),
}));
const hotProspects = [
  ['Kalpataru Breweries', 'P2', 'Orbit is automating their new bottling line – pumps not yet sourced', 92, 'Food & Agro', sizes[2]],
  ['Sagar Ship Breakers', 'P6', 'Bayside services their facility; 14 pumps older than 10 years', 87, 'Metals', sizes[1]],
  ['Devbhoomi Pharma', 'P3', 'Energy audit flagged 22% motor losses – IE3 retrofit fit', 85, 'Pharma', sizes[1]],
  ['Rann Salt Works', 'P1', 'Kshitij supplies their panels; expanding brine pumping', 81, 'Chemicals', sizes[0]],
  ['Pavan Wind Components', 'P4', 'Nexa sensors installed; asked for predictive maintenance bundle', 78, 'Automotive', sizes[1]],
  ['Himgiri Mineral Water', 'P5', 'New plant in Haridwar, tender expected next month', 74, 'Food & Agro', sizes[0]],
  ['Tamra Copper Wires', 'P2', 'Cooling water system upgrade in FY27 capex plan', 71, 'Metals', sizes[2]],
  ['Swarna Rice Mills', 'P3', 'Consultant recommends VFDs for 6 dryers', 68, 'Food & Agro', sizes[0]],
].map(([company, partnerId, reason, score, industry, size], i) => ({ id: `HP${i + 1}`, company, partnerId, reason, score, industry, size, introRequested: false }));
const accountMap = [...hotProspects.slice(0, 6), ...mutualCustomers.slice(0, 8).map((m) => ({ company: m.company, partnerId: m.partners[0] }))].map((a, i) => ({
  id: `AM${i + 1}`, partnerId: a.partnerId, account: a.company, owner: owners[i % 3], status: ['Intro requested', 'Joint call booked', 'Mapping', 'Proposal', 'Won', 'Mapping'][i % 6],
}));

// ---------- automations ----------
const automations = [
  { id: 'A1', name: 'New lead welcome (WhatsApp + Email)', channel: 'both', trigger: 'New lead created', filter: 'Source is any paid campaign', status: 'on', audience: 1840, sent: 1812, delivered: 1779, opened: 1402, replied: 388, lastRun: at(addDays(T, 0), 9, 12), workflowId: 'wf-welcome' },
  { id: 'A2', name: 'Cold lead re-engagement', channel: 'email', trigger: 'No activity for 30 days', filter: 'Stage is New or Contacted', status: 'on', audience: 960, sent: 944, delivered: 921, opened: 386, replied: 57, lastRun: at(addDays(T, -1), 7, 0), workflowId: 'wf-cold' },
  { id: 'A3', name: 'Dealer re-order reminder', channel: 'whatsapp', trigger: 'Every Monday 10:00', filter: 'Dealers with no order in 45 days', status: 'on', audience: 310, sent: 1240, delivered: 1226, opened: 1102, replied: 214, lastRun: at(addDays(T, -2), 10, 0) },
  { id: 'A4', name: 'Webinar registration confirmation', channel: 'email', trigger: 'Form submitted: Webinar', filter: 'All', status: 'off', audience: 420, sent: 418, delivered: 415, opened: 361, replied: 12, lastRun: at(addDays(T, -6), 18, 30) },
  { id: 'A5', name: 'Proposal follow-up nudge', channel: 'both', trigger: 'Stage changed to Proposal', filter: 'Deal value above ₹5L', status: 'on', audience: 140, sent: 136, delivered: 134, opened: 118, replied: 41, lastRun: at(addDays(T, 0), 8, 45), failing: true },
  { id: 'A6', name: 'AMC renewal reminder', channel: 'whatsapp', trigger: '30 days before AMC expiry', filter: 'Customers with active AMC', status: 'on', audience: 520, sent: 488, delivered: 481, opened: 455, replied: 172, lastRun: at(addDays(T, -1), 11, 0) },
];
const runs = [];
for (let i = 0; i < 24; i++) {
  const a = automations[i % automations.length];
  const failed = a.failing && i < 6;
  runs.push({ id: `R${5000 - i}`, automationId: a.id, at: at(addDays(T, -Math.floor(i / 3)), 8 + (i % 10), (i * 7) % 60), recipients: int(8, 140), status: failed ? 'failed' : i % 9 === 4 ? 'partial' : 'success', detail: failed ? 'WhatsApp template "proposal_nudge_v2" was paused by Meta – 0 delivered' : i % 9 === 4 ? '3 emails bounced (invalid address)' : 'All messages delivered' });
}
const templates = [
  { id: 'TP1', channel: 'whatsapp', name: 'welcome_new_lead', language: 'en', status: 'Approved by Meta', category: 'Utility', body: 'Hi {{first_name}} 👋 Thanks for your interest in Autrix Demo Industries! Our engineer {{owner_name}} will call you within 24 hours. Reply 1 for a callback now.' },
  { id: 'TP2', channel: 'whatsapp', name: 'dealer_reorder', language: 'en', status: 'Approved by Meta', category: 'Marketing', body: 'Namaste {{first_name}}! Stock up before the season – your last order was {{days}} days ago. Reply ORDER to get today\'s dealer price list.' },
  { id: 'TP3', channel: 'whatsapp', name: 'amc_renewal_hi', language: 'hi', status: 'Approved by Meta', category: 'Utility', body: 'नमस्ते {{first_name}} जी, आपका AMC {{expiry_date}} को समाप्त हो रहा है। नवीनीकरण के लिए 1 दबाएँ।' },
  { id: 'TP4', channel: 'whatsapp', name: 'proposal_nudge_v2', language: 'en', status: 'Paused by Meta', category: 'Marketing', body: 'Hi {{first_name}}, just checking if you had a chance to review our proposal for {{company}}?' },
  { id: 'TP5', channel: 'email', name: 'Welcome – new enquiry', language: 'en', status: 'Active', category: 'Onboarding', subject: 'Thanks for contacting Autrix Demo Industries', body: 'Dear {{first_name}},\n\nThank you for your enquiry about {{product}}. {{owner_name}} from our team will reach out within one business day.\n\nMeanwhile, here is our 2-minute guide to choosing the right pump.\n\nWarm regards,\nTeam Autrix Demo' },
  { id: 'TP6', channel: 'email', name: 'We miss you – re-engagement', language: 'en', status: 'Active', category: 'Nurture', subject: '{{first_name}}, still planning your pump upgrade?', body: 'Hi {{first_name}},\n\nPlants like yours saved up to 18% on power after moving to IE3 motors. Want a free energy assessment?\n\nBook a 15-minute call: [Book now]\n\nTeam Autrix Demo' },
  { id: 'TP7', channel: 'email', name: 'Monthly nurture – December', language: 'en', status: 'Active', category: 'Newsletter', subject: 'Year-end savings + 3 maintenance tips', body: 'Hi {{first_name}},\n\nThis month: year-end clearance (up to 22% off), a Pune dairy case study and a winter maintenance checklist.\n\nTeam Autrix Demo' },
  { id: 'TP8', channel: 'email', name: 'Proposal follow-up', language: 'en', status: 'Active', category: 'Sales', subject: 'Your proposal from Autrix Demo Industries', body: 'Hi {{first_name}},\n\nSharing a quick summary of the proposal for {{company}}. Happy to walk your team through the payback calculation.\n\nRegards,\n{{owner_name}}' },
];
const workflows = [
  { id: 'wf-welcome', name: 'New lead welcome', description: 'Welcome every new paid lead on WhatsApp, follow up by email and alert the owner.', isTemplate: true,
    nodes: [
      { id: 'n1', type: 'trigger', x: 60, y: 160, config: { label: 'New lead created', event: 'lead.created' } },
      { id: 'n2', type: 'filter', x: 300, y: 160, config: { label: 'Source is paid campaign', field: 'source', op: 'is', value: 'Paid campaign' } },
      { id: 'n3', type: 'whatsapp', x: 540, y: 160, config: { label: 'Send welcome WhatsApp', template: 'welcome_new_lead' } },
      { id: 'n4', type: 'wait', x: 780, y: 160, config: { label: 'Wait 1 day', amount: 1, unit: 'days' } },
      { id: 'n5', type: 'branch', x: 1020, y: 160, config: { label: 'Replied on WhatsApp?', condition: 'whatsapp.replied' } },
      { id: 'n6', type: 'crm', x: 1260, y: 60, config: { label: 'Move to Contacted', stage: 'contacted' } },
      { id: 'n7', type: 'email', x: 1260, y: 270, config: { label: 'Send welcome email', template: 'Welcome – new enquiry' } },
      { id: 'n8', type: 'notify', x: 1500, y: 160, config: { label: 'Notify lead owner', to: 'Lead owner' } },
    ],
    edges: [{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }, { from: 'n3', to: 'n4' }, { from: 'n4', to: 'n5' }, { from: 'n5', to: 'n6', branch: 'yes' }, { from: 'n5', to: 'n7', branch: 'no' }, { from: 'n6', to: 'n8' }, { from: 'n7', to: 'n8' }] },
  { id: 'wf-cold', name: 'Cold lead re-engagement', description: 'Re-engage leads with no activity for 30 days and create a task when they bite.', isTemplate: true,
    nodes: [
      { id: 'n1', type: 'trigger', x: 60, y: 160, config: { label: 'No activity for 30 days', event: 'lead.inactive' } },
      { id: 'n2', type: 'filter', x: 300, y: 160, config: { label: 'Stage is New or Contacted', field: 'stage', op: 'in', value: 'New, Contacted' } },
      { id: 'n3', type: 'email', x: 540, y: 160, config: { label: 'Send "We miss you" email', template: 'We miss you – re-engagement' } },
      { id: 'n4', type: 'wait', x: 780, y: 160, config: { label: 'Wait 3 days', amount: 3, unit: 'days' } },
      { id: 'n5', type: 'branch', x: 1020, y: 160, config: { label: 'Opened email?', condition: 'email.opened' } },
      { id: 'n6', type: 'task', x: 1260, y: 60, config: { label: 'Create call task', assignee: 'Lead owner', due: '1 day' } },
      { id: 'n7', type: 'whatsapp', x: 1260, y: 270, config: { label: 'Send WhatsApp nudge', template: 'dealer_reorder' } },
    ],
    edges: [{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }, { from: 'n3', to: 'n4' }, { from: 'n4', to: 'n5' }, { from: 'n5', to: 'n6', branch: 'yes' }, { from: 'n5', to: 'n7', branch: 'no' }] },
];

// ---------- competitors ----------
const competitors = [
  { id: 'K1', name: 'Vardhan Flowtech', color: '#ef4444', shareOfVoice: 24, sentiment: { positive: 48, neutral: 34, negative: 18 }, postsPerWeek: 9, activeAds: 31, priceChanges: 3, hindiContent: false, rating: 4.1, tracked: true, keywords: ['industrial pumps manufacturer', 'submersible pump price', 'monoblock pump', 'solar submersible pump', 'pump repair near me'] },
  { id: 'K2', name: 'Kaveri Pumpworks', color: '#f59e0b', shareOfVoice: 19, sentiment: { positive: 55, neutral: 30, negative: 15 }, postsPerWeek: 6, activeAds: 18, priceChanges: 1, hindiContent: true, rating: 4.3, tracked: true, keywords: ['submersible pump price', 'borewell pump 1hp price', 'agriculture pump subsidy', 'पंप की कीमत'] },
  { id: 'K3', name: 'Sahyadri Motion Systems', color: '#8b5cf6', shareOfVoice: 14, sentiment: { positive: 41, neutral: 38, negative: 21 }, postsPerWeek: 4, activeAds: 9, priceChanges: 2, hindiContent: false, rating: 3.9, tracked: true, keywords: ['ie3 motor price list', 'vfd drive for pump', 'energy efficient motors india', '3 phase motor price'] },
  { id: 'K4', name: 'Indravati Engineering', color: '#10b981', shareOfVoice: 9, sentiment: { positive: 52, neutral: 35, negative: 13 }, postsPerWeek: 3, activeAds: 5, priceChanges: 0, hindiContent: true, rating: 4.2, tracked: true, keywords: ['fire fighting pump set', 'booster pump for building', 'sewage pump supplier'] },
  { id: 'K5', name: 'Narmada Fluidline', color: '#06b6d4', shareOfVoice: 8, sentiment: { positive: 37, neutral: 36, negative: 27 }, postsPerWeek: 5, activeAds: 12, priceChanges: 4, hindiContent: false, rating: 3.6, tracked: true, keywords: ['dosing pump manufacturer', 'industrial pumps manufacturer', 'vertical turbine pump'] },
];
const us = { name: 'Autrix Demo Industries', shareOfVoice: 26, sentiment: { positive: 58, neutral: 31, negative: 11 }, keywords: keywords.map((k) => k.keyword).filter((k) => !['pump repair near me', 'agriculture pump subsidy', '3 phase motor price', 'vertical turbine pump'].includes(k)) }; // we don't rank top-20 for these
const months = [];
for (let m = 5; m >= 0; m--) { const dt = new Date(d(T)); dt.setUTCDate(1); dt.setUTCMonth(dt.getUTCMonth() - m); months.push(iso(dt)); }
const competitorActivity = competitors.map((c) => ({ competitorId: c.id, months: months.map((mo, i) => ({ month: mo, posts: Math.round(c.postsPerWeek * 4.3 * noise(0.25)), ads: Math.round(c.activeAds * noise(0.3) * (c.id === 'K1' && i === 5 ? 1.6 : 1)), priceChanges: i === 5 ? c.priceChanges : int(0, 2) })) }));
const competitorEvents = [
  { date: addDays(T, -2), competitorId: 'K1', type: 'ads', text: 'Launched 12 new Google ads on "submersible pump price"' },
  { date: addDays(T, -4), competitorId: 'K5', type: 'price', text: 'Cut dosing pump prices by ~8% on website' },
  { date: addDays(T, -6), competitorId: 'K2', type: 'post', text: 'Hindi video series on agriculture subsidies (3 episodes)' },
  { date: addDays(T, -9), competitorId: 'K3', type: 'post', text: 'Published IE3 vs IE4 comparison whitepaper' },
  { date: addDays(T, -12), competitorId: 'K1', type: 'price', text: 'Year-end offer: free installation above ₹2L' },
  { date: addDays(T, -15), competitorId: 'K4', type: 'ads', text: 'Started LinkedIn ads targeting builders in Mumbai' },
  { date: addDays(T, -19), competitorId: 'K5', type: 'post', text: 'Customer complaint thread trending on X (service delays)' },
];
const opportunities = [
  { id: 'O1', title: 'Vardhan Flowtech has no Hindi content', detail: 'Hindi pump searches grew 34% this quarter; our Hindi pages rank top-5 for "पंप की कीमत". Own the Hindi-speaking SME segment before they react.', impact: 'High', competitorId: 'K1', campaign: { name: 'Meta – Hindi SME Pump Savings', channel: 'meta', objective: 'Lead generation', audience: 'Hindi-speaking SME owners, UP, MP, Rajasthan, Bihar', budget: 180000 } },
  { id: 'O2', title: 'Narmada Fluidline sentiment is falling (27% negative)', detail: 'Service-delay complaints trending. Run a "24×7 service guarantee" campaign at their customers.', impact: 'High', competitorId: 'K5', campaign: { name: 'Google Search – 24×7 Service Guarantee', channel: 'google', objective: 'Lead generation', audience: 'Searches for competitor service & repair terms', budget: 120000 } },
  { id: 'O3', title: 'Nobody targets "pump efficiency calculator"', detail: 'Low difficulty (19), rising volume. A free calculator page + LinkedIn promo can capture high-intent engineers.', impact: 'Medium', competitorId: null, campaign: { name: 'LinkedIn – Pump Efficiency Calculator', channel: 'linkedin', objective: 'Lead generation', audience: 'Maintenance & energy managers', budget: 90000 } },
  { id: 'O4', title: 'Sahyadri is quiet on YouTube', detail: 'Our "VFD basics" video got 3× the average engagement. Expand the short-video series.', impact: 'Medium', competitorId: 'K3', campaign: { name: 'YouTube – VFD Basics Series', channel: 'meta', objective: 'Awareness', audience: 'Engineers & technicians, 22–45', budget: 75000 } },
];

// ---------- analytics ----------
const journeys = [
  { path: ['linkedin', 'google', 'email'], weight: 18 }, { path: ['google', 'email'], weight: 16 }, { path: ['google'], weight: 14 },
  { path: ['seo', 'google', 'whatsapp'], weight: 11 }, { path: ['meta', 'google', 'email'], weight: 9 }, { path: ['linkedin', 'email'], weight: 8 },
  { path: ['seo', 'email'], weight: 7 }, { path: ['meta', 'whatsapp'], weight: 6 }, { path: ['email', 'whatsapp'], weight: 5 }, { path: ['seo'], weight: 4 }, { path: ['linkedin', 'seo', 'google', 'email'], weight: 2 },
];
const funnelRatios = { qualified: 0.34, proposal: 0.41, won: 0.37 };

// ---------- notifications ----------
const notifications = [
  { id: 'N1', type: 'approval', title: '3 approvals waiting', body: 'Republic Day Expo budget (₹3.2L) and 2 content pieces need a decision.', at: at(T, 9, 0), read: false, link: '/approvals', roles: ['founder', 'head'] },
  { id: 'N2', type: 'overspend', title: 'Overspend risk: Meta – Year-End Clearance', body: '81% of budget spent with only 48% of the flight elapsed – on track to run out ~3 weeks early.', at: at(T, 8, 30), read: false, link: '/marketing/campaigns/c03', roles: ['founder', 'head', 'executive'] },
  { id: 'N3', type: 'overdue', title: '5 follow-ups are overdue', body: 'Leads waiting for a call back – oldest is 9 days overdue.', at: at(T, 8, 0), read: false, link: '/marketing/leads?filter=overdue', roles: ['founder', 'head', 'executive'] },
  { id: 'N4', type: 'automation', title: 'Automation failed: Proposal follow-up nudge', body: 'WhatsApp template paused by Meta – 0 messages delivered in the last run.', at: at(T, 7, 45), read: false, link: '/marketing/automation', roles: ['founder', 'head', 'executive'] },
  { id: 'N5', type: 'ranking', title: 'Ranking drop: "industrial pumps manufacturer"', body: 'Moved from #5.4 to #9.6 in 4 weeks. Vardhan Flowtech now ranks above us.', at: at(addDays(T, -1), 18, 10), read: false, link: '/marketing/seo', roles: ['founder', 'head', 'executive'] },
  { id: 'N6', type: 'assignment', title: 'New lead assigned to you', body: `${leads[0].company} (${leads[0].contact}) from Google Search.`, at: at(addDays(T, -1), 15, 20), read: true, link: `/marketing/leads?lead=${leads[0].id}`, roles: ['founder', 'head', 'executive'] },
  { id: 'N7', type: 'insight', title: 'LinkedIn leads down 58% in 3 weeks', body: 'CTR is stable; landing-page conversion fell after the form change on 2 Dec.', at: at(addDays(T, -2), 10, 0), read: true, link: '/marketing/ai-brain?q=linkedin', roles: ['founder', 'head', 'executive'] },
];

mkdirSync(OUT, { recursive: true });
write('meta', { company: 'Autrix Demo Industries', anchorDate: ANCHOR, historyStart: HISTORY_START, funnelRatios, version: 1 });
write('users', users);
write('campaigns', campaigns);
write('leads', leads);
write('content', content);
write('comments', comments);
write('approvals', approvals);
write('seo', { daily: seoDaily, dailyStart: HISTORY_START, keywords, pages, techChecks });
write('partners', { partners, mutualCustomers, hotProspects, accountMap });
write('automations', { automations, runs, templates, workflows });
write('competitors', { competitors, us, activity: competitorActivity, events: competitorEvents, opportunities });
write('analytics', { journeys });
write('notifications', notifications);
console.log('Seed written to', OUT, { campaigns: campaigns.length, leads: leads.length, content: content.length });
