import { Injectable, computed, signal } from '@angular/core';

export interface TourStep { route: string; target: string; title: string; text: string }

export const TOUR_STEPS: TourStep[] = [
  { route: '/marketing/command-centre', target: 'ai-readout', title: '1 · The AI tells this week’s story', text: 'Every morning the AI turns the numbers into three plain-English bullets — what changed, why, and what to do. “See sources” shows exactly which records it used.' },
  { route: '/marketing/command-centre', target: 'kpis', title: '2 · One view of marketing performance', text: 'Spend, leads, cost per lead, pipeline, ROAS and engagement — all calculated from the same campaign data, with the trend vs last period. Every tile clicks through to its detail.' },
  { route: '/marketing/ai-brain', target: 'ai-prompts', title: '3 · Ask your marketing data anything', text: 'Pick a question (or type your own). The AI answers with charts, a comparison table, the sources it used — and an action you can approve in one click.' },
  { route: '/marketing/content', target: 'content-generate', title: '4 · Create on-brand content in seconds', text: 'Fill a short brief, choose English or Hindi, and get three ready-to-post variants with hashtags and an image idea. Then submit it for approval.' },
  { route: '/marketing/leads', target: 'kanban', title: '5 · Never lose a lead', text: 'Drag leads through the pipeline. Overdue follow-ups are flagged in red, and qualified leads go to Sales with one click — fully traceable.' },
  { route: '/marketing/campaigns', target: 'campaign-create', title: '6 · Launch campaigns with guard-rails', text: 'A five-step wizard builds the campaign. Anything above ₹2L automatically goes to the Founder for approval before it can spend.' },
  { route: '/marketing/workflows', target: 'workflow-canvas', title: '7 · Automate follow-ups visually', text: 'Drag WhatsApp, email, wait and CRM steps onto the canvas — or just describe the workflow in a sentence and let the AI draw it.' },
  { route: '/marketing/competitors', target: 'opportunities', title: '8 · Turn competitor gaps into campaigns', text: 'The AI watches competitors and spots openings — like a rival with no Hindi content. One click pre-fills a campaign to go after it.' },
];

@Injectable({ providedIn: 'root' })
export class TourService {
  readonly steps = TOUR_STEPS;
  readonly active = signal(false);
  readonly index = signal(0);
  readonly current = computed(() => this.steps[this.index()]);
  readonly isFirst = computed(() => this.index() === 0);
  readonly isLast = computed(() => this.index() === this.steps.length - 1);

  start() { this.index.set(0); this.active.set(true); }
  next() { if (this.isLast()) this.stop(); else this.index.update((i) => i + 1); }
  back() { if (!this.isFirst()) this.index.update((i) => i - 1); }
  stop() { this.active.set(false); }
}
