import { Signal } from '@angular/core';
import {
  Approval, AppNotification, Automation, Campaign, CampaignStatus, ContentItem, ContentStatus, DemoState, DemoTask,
  ISODate, ISODateTime, Lead, LeadStage, NewCampaignInput, Workflow,
} from './models';

/**
 * The contract every screen depends on. The demo ships `MockApiService`
 * (in-memory + localStorage); a real build would provide an HTTP implementation
 * talking to the .NET backend with the same method names and DTOs.
 */
export abstract class MarketingApi {
  abstract readonly state: Signal<DemoState>;
  abstract readonly today: Signal<ISODate>;
  abstract readonly slowNetwork: Signal<boolean>;

  /** Simulated network latency for screen loads (200–500 ms, or slower in slow-network mode). */
  abstract latency(): Promise<void>;
  abstract setSlowNetwork(on: boolean): void;
  abstract reset(): Promise<void>;

  // notifications
  abstract notify(n: Omit<AppNotification, 'id' | 'at' | 'read'> & Partial<Pick<AppNotification, 'at'>>): void;
  abstract markRead(id: string): void;
  abstract markAllRead(): void;

  // approvals
  abstract decide(approvalId: string, decision: 'approved' | 'rejected', comment: string): Approval;

  // content
  abstract createContent(item: Partial<ContentItem> & Pick<ContentItem, 'title' | 'body' | 'platform'>): ContentItem;
  abstract updateContent(id: string, patch: Partial<ContentItem>): void;
  abstract submitForApproval(contentId: string): Approval;
  abstract moveContent(id: string, to: ContentStatus): { ok: boolean; message: string };
  abstract scheduleContent(id: string, at: ISODateTime): void;
  abstract replyComment(id: string, text: string): void;

  // leads
  abstract moveLead(id: string, stage: LeadStage): void;
  abstract addLeadNote(id: string, text: string): void;
  abstract addLeadTask(id: string, title: string, due: ISODate): void;
  abstract toggleLeadTask(id: string, taskId: string): void;
  abstract handOffToSales(id: string, note: string): void;
  abstract simulateNewLead(): Lead;

  // campaigns
  abstract createCampaign(input: NewCampaignInput): { campaign: Campaign; approval: Approval | null };
  abstract setCampaignStatus(id: string, status: CampaignStatus): void;
  abstract duplicateCampaign(id: string): Campaign;
  abstract moveBudget(fromId: string, toId: string, amount: number): void;

  // seo / partners / competitors
  abstract toggleTrackKeyword(id: string): void;
  abstract addKeyword(keyword: string): void;
  abstract fixTechCheck(id: string): void;
  abstract requestIntro(prospectId: string): DemoTask;
  abstract addCompetitor(name: string): void;
  abstract removeCompetitor(id: string): void;
  abstract markOpportunity(id: string): void;
  abstract createTask(task: Omit<DemoTask, 'id' | 'done'>): DemoTask;

  // automation & workflows
  abstract toggleAutomation(id: string): void;
  abstract updateAutomation(id: string, patch: Partial<Automation>): void;
  abstract logTestSend(automationId: string, recipient: string): void;
  abstract saveWorkflow(wf: Workflow): Workflow;
  abstract activateWorkflow(wf: Workflow): Automation;
}
