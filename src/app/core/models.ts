// Typed domain models. These mirror the DTOs a real .NET backend would return,
// so MockApiService can later be swapped for an HTTP implementation.

export type Role = 'founder' | 'head' | 'executive';
export type ChannelId = 'google' | 'meta' | 'linkedin' | 'email' | 'whatsapp' | 'seo';
export type Platform = 'linkedin' | 'instagram' | 'facebook' | 'x' | 'youtube';
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // YYYY-MM-DDTHH:mm:ss+05:30

export interface User {
  id: string;
  name: string;
  title: string;
  role: Role | 'sales';
  email: string;
  initials: string;
  color: string;
}

export interface Meta {
  company: string;
  anchorDate: ISODate;
  historyStart: ISODate;
  funnelRatios: { qualified: number; proposal: number; won: number };
  version: number;
}

/** [spend, impressions, clicks, leads, revenue] for one day, starting at startDate. */
export type DailyTuple = [number, number, number, number, number];

export type CampaignStatus = 'active' | 'paused' | 'scheduled' | 'completed';
export type ApprovalState = 'approved' | 'pending' | 'rejected';

export interface Campaign {
  id: string;
  name: string;
  channel: ChannelId;
  objective: string;
  status: CampaignStatus;
  startDate: ISODate;
  endDate: ISODate;
  stopDate?: ISODate;
  budget: number;
  audience: string;
  owner: string;
  creatives: number;
  approval: ApprovalState;
  daily: DailyTuple[];
  kpi?: { cpc: number };
  headline?: string;
  createdBy?: string;
}

export type LeadStage = 'new' | 'contacted' | 'qualified' | 'proposal' | 'won' | 'lost';

export interface TimelineEvent {
  date: ISODateTime;
  type: 'created' | 'call' | 'meeting' | 'email' | 'won' | 'lost' | 'stage' | 'note' | 'handoff' | 'whatsapp';
  text: string;
}
export interface LeadNote { date: ISODateTime; author: string; text: string }
export interface LeadTask { id: string; title: string; due: ISODate | null; done: boolean }

export interface Lead {
  id: string;
  company: string;
  contact: string;
  title: string;
  email: string;
  phone: string;
  city: string;
  industry: string;
  size: string;
  product: string;
  campaignId: string;
  channel: ChannelId;
  value: number;
  owner: string;
  stage: LeadStage;
  score: number;
  createdAt: ISODate;
  nextFollowUp: ISODate | null;
  lostReason: string | null;
  timeline: TimelineEvent[];
  notes: LeadNote[];
  tasks: LeadTask[];
  handedOff: boolean;
}

export type ContentStatus = 'draft' | 'review' | 'approved' | 'scheduled' | 'published';

export interface ContentMetrics { impressions: number; reach: number; likes: number; comments: number; shares: number }

export interface ContentItem {
  id: string;
  title: string;
  kind: string;
  platform: Platform;
  language: 'en' | 'hi';
  body: string;
  hashtags: string[];
  imagePrompt: string;
  status: ContentStatus;
  author: string;
  createdAt: ISODate;
  scheduledAt: ISODateTime | null;
  publishedAt: ISODateTime | null;
  metrics: ContentMetrics | null;
  approvalId?: string | null;
  rejectionNote?: string | null;
}

export type Sentiment = 'positive' | 'neutral' | 'negative';
export interface SocialComment {
  id: string;
  contentId: string;
  platform: Platform;
  author: string;
  text: string;
  sentiment: Sentiment;
  date: ISODateTime;
  replied: boolean;
  reply?: string;
}

export type ApprovalType = 'content' | 'campaign-budget';
export interface Approval {
  id: string;
  type: ApprovalType;
  refId: string;
  title: string;
  amount: number | null;
  requester: string;
  requestedAt: ISODateTime;
  dueAt: ISODateTime;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy: string | null;
  comment: string | null;
  decidedAt?: ISODateTime;
}

export interface Keyword {
  id: string;
  keyword: string;
  position: number;
  change: number; // positive = improved (moved up)
  volume: number;
  difficulty: number;
  ctr: number;
  url: string;
  tracked: boolean;
  history: number[]; // 12 weekly positions, oldest first
}
export interface SeoPage { url: string; impressions: number; clicks: number; ctr: number; position: number; metaDescription: boolean }
export interface TechCheck { id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string; fixed?: boolean }
export interface SeoData {
  daily: [number, number, number][]; // impressions, clicks, avg position
  dailyStart: ISODate;
  keywords: Keyword[];
  pages: SeoPage[];
  techChecks: TechCheck[];
}

export interface Partner {
  id: string; name: string; type: string; region: string; status: string; since: ISODate;
  sharedAccounts: number; mutualCustomers: number; influencedPipeline: number; color: string;
}
export interface MutualCustomer {
  id: string; company: string; partners: string[]; industry: string; size: string;
  ourProducts: string[]; theirProducts: string[]; upsellScore: number;
}
export interface HotProspect {
  id: string; company: string; partnerId: string; reason: string; score: number; industry: string; size: string; introRequested: boolean;
}
export interface AccountMapRow { id: string; partnerId: string; account: string; owner: string; status: string }
export interface PartnerData { partners: Partner[]; mutualCustomers: MutualCustomer[]; hotProspects: HotProspect[]; accountMap: AccountMapRow[] }

export type NodeType = 'trigger' | 'filter' | 'branch' | 'wait' | 'whatsapp' | 'email' | 'crm' | 'task' | 'notify';
export interface WorkflowNode { id: string; type: NodeType; x: number; y: number; config: Record<string, string | number> }
export interface WorkflowEdge { from: string; to: string; branch?: 'yes' | 'no' }
export interface Workflow {
  id: string; name: string; description: string; isTemplate: boolean;
  nodes: WorkflowNode[]; edges: WorkflowEdge[]; updatedAt?: ISODateTime;
}

export interface Automation {
  id: string; name: string; channel: 'whatsapp' | 'email' | 'both'; trigger: string; filter: string;
  status: 'on' | 'off'; audience: number; sent: number; delivered: number; opened: number; replied: number;
  lastRun: ISODateTime; workflowId?: string; failing?: boolean; waitDays?: number; templateId?: string;
}
export interface AutomationRun {
  id: string; automationId: string; at: ISODateTime; recipients: number;
  status: 'success' | 'partial' | 'failed' | 'test'; detail: string;
}
export interface MessageTemplate {
  id: string; channel: 'whatsapp' | 'email'; name: string; language: 'en' | 'hi'; status: string; category: string; subject?: string; body: string;
}
export interface AutomationData { automations: Automation[]; runs: AutomationRun[]; templates: MessageTemplate[]; workflows: Workflow[] }

export interface Competitor {
  id: string; name: string; color: string; shareOfVoice: number;
  sentiment: { positive: number; neutral: number; negative: number };
  postsPerWeek: number; activeAds: number; priceChanges: number; hindiContent: boolean; rating: number; tracked: boolean; keywords: string[];
}
export interface CompetitorActivity { competitorId: string; months: { month: ISODate; posts: number; ads: number; priceChanges: number }[] }
export interface CompetitorEvent { date: ISODate; competitorId: string; type: 'ads' | 'price' | 'post'; text: string }
export interface CampaignSeed { name: string; channel: ChannelId; objective: string; audience: string; budget: number }
export interface Opportunity { id: string; title: string; detail: string; impact: 'High' | 'Medium' | 'Low'; competitorId: string | null; campaign: CampaignSeed; actioned?: boolean }
export interface CompetitorData {
  competitors: Competitor[];
  us: { name: string; shareOfVoice: number; sentiment: { positive: number; neutral: number; negative: number }; keywords: string[] };
  activity: CompetitorActivity[];
  events: CompetitorEvent[];
  opportunities: Opportunity[];
}

export interface Journey { path: ChannelId[]; weight: number }
export interface AnalyticsData { journeys: Journey[] }

export type NotificationType = 'assignment' | 'overdue' | 'approval' | 'overspend' | 'automation' | 'ranking' | 'insight' | 'lead' | 'handoff' | 'task' | 'decision';
export interface AppNotification {
  id: string; type: NotificationType; title: string; body: string; at: ISODateTime; read: boolean; link: string; roles: Role[];
}

export interface SalesHandoff { leadId: string; at: ISODateTime; by: string; note: string }
export interface DemoTask { id: string; title: string; detail: string; owner: string; due: ISODate; source: string; done: boolean }

export interface DemoState {
  anchorDate: ISODate;
  meta: Meta;
  users: User[];
  campaigns: Campaign[];
  leads: Lead[];
  content: ContentItem[];
  comments: SocialComment[];
  approvals: Approval[];
  seo: SeoData;
  partners: PartnerData;
  automation: AutomationData;
  competitors: CompetitorData;
  analytics: AnalyticsData;
  notifications: AppNotification[];
  salesQueue: SalesHandoff[];
  tasks: DemoTask[];
}

export type SeedBundle = Omit<DemoState, 'anchorDate' | 'salesQueue' | 'tasks'>;

export interface Totals {
  spend: number; impressions: number; clicks: number; leads: number; revenue: number;
  ctr: number; cpc: number; cpl: number; roas: number;
}
export type Health = 'green' | 'amber' | 'red';

export interface NewCampaignInput {
  name: string; channel: ChannelId; objective: string; audience: string; budget: number;
  startDate: ISODate; endDate: ISODate; headline: string; creatives: number;
}
