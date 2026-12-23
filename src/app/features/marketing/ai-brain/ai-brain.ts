import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { AiAnswer, PROMPTS, ScriptedPrompt, answer, matchPrompt, runAction } from '../../../core/ai-engine';
import { MarketingApi } from '../../../core/marketing-api';
import { PresenterService } from '../../../core/presenter.service';
import { SessionService } from '../../../core/session.service';
import { ToastService } from '../../../core/toast.service';
import { AppChart } from '../../../shared/chart';
import { streamText } from '../../../shared/dialogs';
import { PageHeader } from '../../../shared/ui';

interface Turn {
  id: number;
  question: string;
  answer: AiAnswer | null;
  shown: string[];
  done: boolean;
  fallback: boolean;
  actionState: 'idle' | 'confirm' | 'done';
  result?: { message: string; link: string };
}

const BUDGET_ACTIONS = ['move-budget', 'pause-c03', 'resume-c12', 'create-festive'];

@Component({
  selector: 'app-ai-brain',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatExpansionModule, MatIconModule, MatTooltipModule, PageHeader, AppChart],
  templateUrl: './ai-brain.html',
  styleUrl: './ai-brain.scss',
})
export class AiBrain {
  private readonly api = inject(MarketingApi);
  protected readonly session = inject(SessionService);
  private readonly presenter = inject(PresenterService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly prompts = PROMPTS;
  protected readonly turns = signal<Turn[]>([]);
  protected readonly thinking = signal(false);
  protected readonly busy = signal(false);
  protected readonly safeMode = this.presenter.safeMode;
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private cancel: (() => void) | null = null;
  private seq = 0;
  text = '';

  constructor() {
    const q = inject(ActivatedRoute).snapshot.queryParamMap.get('q');
    if (q) {
      const p = PROMPTS.find((x) => x.id === q) ?? matchPrompt(q).prompt;
      setTimeout(() => this.ask(p.text), 300);
    }
    inject(DestroyRef).onDestroy(() => this.cancel?.());
  }

  pick(p: ScriptedPrompt) {
    this.ask(p.text);
  }

  submit() {
    const q = this.text.trim();
    if (!q || this.busy()) return;
    this.text = '';
    this.ask(q);
  }

  private ask(question: string) {
    if (this.busy()) return;
    this.busy.set(true);
    const { prompt, exact } = matchPrompt(question);
    const turn: Turn = { id: ++this.seq, question, answer: null, shown: [], done: false, fallback: !exact, actionState: 'idle' };
    this.turns.update((t) => [...t, turn]);
    this.thinking.set(true);
    this.scroll();
    setTimeout(() => {
      const a = answer(prompt.id, this.api.state());
      this.thinking.set(false);
      this.patch(turn.id, { answer: a });
      this.cancel = streamText(a.paragraphs, (parts) => { this.patch(turn.id, { shown: parts }); }, () => {
        this.patch(turn.id, { done: true });
        this.busy.set(false);
        this.scroll();
      }, 20);
    }, 900);
  }

  private patch(id: number, p: Partial<Turn>) {
    this.turns.update((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
  }

  canRun(t: Turn) {
    const id = t.answer?.action?.id ?? '';
    return !BUDGET_ACTIONS.includes(id) || this.session.canSeeBudget();
  }

  preview(t: Turn) {
    this.patch(t.id, { actionState: 'confirm' });
    this.scroll();
  }
  cancelAction(t: Turn) {
    this.patch(t.id, { actionState: 'idle' });
  }
  confirm(t: Turn) {
    const r = runAction(t.answer!.action!.id, this.api, this.session.userId());
    this.patch(t.id, { actionState: 'done', result: r });
    this.toast.show(r.message, { link: r.link });
  }

  go(link: string) {
    const [path, query] = link.split('?');
    const params = Object.fromEntries(new URLSearchParams(query ?? ''));
    this.router.navigate([path], { queryParams: params });
  }

  clear() {
    this.cancel?.();
    this.busy.set(false);
    this.thinking.set(false);
    this.turns.set([]);
  }

  private scroll() {
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      const last = el?.querySelector('.turn:last-child');
      last?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }
}
